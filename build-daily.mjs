// Builds today's 5-film quiz from TMDB and writes it to data/.
// Run by GitHub Actions every night. Needs the TMDB_TOKEN secret
// (your TMDB "API Read Access Token").
//
// Safe to run more than once a day: if today's quiz already exists it is reused,
// so the films never change halfway through a day.

import fs from "node:fs/promises";
import path from "node:path";

// ---- Settings you can tweak ------------------------------------------------
const LAUNCH_DATE = "2026-12-19";   // Daily #1. Change to the day you go live.
const FILMS_PER_DAY = 5;
const POOL_PAGES = 15;              // 20 films a page → the 300 most-voted films
const MIN_VOTES = 2000;             // only well-known films
const ORIGINAL_LANGUAGE = "en";     // "" to allow any language
const MAX_CAST = 40;                // how deep into the cast list to go
const MIN_CAST = 10;                // skip films with thinner cast lists
const ARCHIVE_DAYS_LISTED = 60;     // past quizzes offered as replays
// ---------------------------------------------------------------------------

const API = "https://api.themoviedb.org/3";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DATA = path.join(ROOT, "data");
const ARCHIVE = path.join(DATA, "archive");

export const ukDate = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);

export const dayNumber = (date) =>
  Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(LAUNCH_DATE + "T00:00:00Z")) / 864e5) + 1;

async function tmdb(p, params = {}) {
  const url = new URL(API + p);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.TMDB_TOKEN}`, accept: "application/json" },
    });
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) { await new Promise((s) => setTimeout(s, 1500 * (attempt + 1))); continue; }
    throw new Error(`TMDB ${r.status} on ${p}: ${await r.text()}`);
  }
  throw new Error(`TMDB kept failing on ${p}`);
}

// Seeded random so the same date always gives the same shuffle
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Rarity score: mostly billing order, partly how famous the actor is overall.
// Top-billed stars ≈ 10 points, deep cast ≈ 100, in steps of 5.
export function scoreCast(cast) {
  const n = cast.length;
  const popRank = new Map([...cast].sort((a, b) => b.popularity - a.popularity).map((c, i) => [c.id, i]));
  return cast.map((c, i) => {
    const billing = n > 1 ? i / (n - 1) : 0;
    const unfamous = n > 1 ? popRank.get(c.id) / (n - 1) : 0;
    const obscurity = 0.7 * billing + 0.3 * unfamous;
    return { n: c.name, p: 10 + Math.round(obscurity * 18) * 5 };
  });
}

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; }
}
const writeJSON = (file, obj) => fs.writeFile(file, JSON.stringify(obj, null, 1) + "\n");

async function candidatePool() {
  const ids = [];
  for (let page = 1; page <= POOL_PAGES; page++) {
    const params = { sort_by: "vote_count.desc", include_adult: "false", "vote_count.gte": MIN_VOTES, language: "en-GB", page };
    if (ORIGINAL_LANGUAGE) params.with_original_language = ORIGINAL_LANGUAGE;
    const res = await tmdb("/discover/movie", params);
    ids.push(...res.results.map((m) => m.id));
    if (page >= res.total_pages) break;
  }
  return [...new Set(ids)];
}

async function filmDetails(id) {
  const m = await tmdb(`/movie/${id}`, { append_to_response: "credits", language: "en-GB" });
  const directors = (m.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name);
  const seen = new Set();
  const cast = (m.credits?.cast || [])
    .sort((a, b) => a.order - b.order)
    .filter((c) => !/uncredited|archive footage/i.test(c.character || ""))
    .filter((c) => (seen.has(c.name) ? false : seen.add(c.name)))
    .slice(0, MAX_CAST);
  return {
    id,
    t: m.title,
    y: (m.release_date || "").slice(0, 4),
    d: directors.join(" & ") || "Unknown",
    cast: cast.length >= MIN_CAST ? scoreCast(cast) : null,
  };
}

async function namePool(films) {
  // Suggestions while typing: today's casts mixed with lots of other famous actors,
  // so the list doesn't give away who's in which film.
  const names = new Set(films.flatMap((f) => f.cast.map((c) => c.n)));
  for (let page = 1; page <= 10; page++) {
    const res = await tmdb("/person/popular", { language: "en-GB", page });
    res.results.filter((p) => p.known_for_department === "Acting").forEach((p) => names.add(p.name));
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

async function listArchive(today) {
  const files = await fs.readdir(ARCHIVE).catch(() => []);
  return files.map((f) => f.replace(".json", "")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < today)
    .sort().reverse().slice(0, ARCHIVE_DAYS_LISTED);
}

export async function main() {
  const date = process.env.QUIZ_DATE || ukDate();
  await fs.mkdir(ARCHIVE, { recursive: true });
  const archiveFile = path.join(ARCHIVE, `${date}.json`);

  let quiz = await readJSON(archiveFile, null);
  if (quiz) {
    console.log(`Quiz for ${date} already exists, reusing it.`);
  } else {
    if (!process.env.TMDB_TOKEN) throw new Error("TMDB_TOKEN is not set. Add it as a repository secret.");
    const history = await readJSON(path.join(DATA, "history.json"), { used: [] });
    const pool = await candidatePool();
    let fresh = pool.filter((id) => !history.used.includes(id));
    if (fresh.length < FILMS_PER_DAY * 3) { console.log("Used most of the pool, starting a new cycle."); history.used = []; fresh = pool; }

    const films = [];
    for (const id of shuffle(fresh, seeded(date))) {
      const f = await filmDetails(id);
      history.used.push(id);
      if (f.cast) films.push(f); else console.log(`Skipped ${f.t}: cast list too short.`);
      if (films.length === FILMS_PER_DAY) break;
    }
    if (films.length < FILMS_PER_DAY) throw new Error("Couldn't find enough films today.");

    quiz = { date, n: dayNumber(date), films, pool: await namePool(films) };
    await writeJSON(archiveFile, quiz);
    await writeJSON(path.join(DATA, "history.json"), history);
    console.log(`Built Daily #${quiz.n} for ${date}: ${films.map((f) => f.t).join(", ")}`);
  }

  await writeJSON(path.join(DATA, "today.json"), { ...quiz, archive: await listArchive(date) });
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
