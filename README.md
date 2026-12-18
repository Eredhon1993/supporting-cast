# Supporting Cast

A free daily film cast quiz. Every night at midnight (UK time) a GitHub job picks 5 well-known films from TMDB, scores every cast member by how obscure they are, and updates the website. You never have to touch it again.

## What's in here

| File | What it does |
|---|---|
| `index.html` | The game page, including the "Share with friends" and "Share your score" buttons |
| `scripts/build-daily.mjs` | Picks the day's films from TMDB and works out the points |
| `.github/workflows/daily.yml` | Runs the script every night and publishes the site |
| `data/` | Filled in automatically: today's quiz, past days, and the films already used |

## One-off setup (about 20 minutes, all free)

### 1. Get a TMDB key
1. Create an account at themoviedb.org.
2. Go to **Settings → API**, request an API key, and choose **Developer** (non-commercial).
3. Copy the long **API Read Access Token**. You'll need that one, not the shorter "API Key".

### 2. Create the GitHub repo
1. Create a free account at github.com.
2. Click **New repository**, name it `supporting-cast`, and set it to **Public** (free GitHub Pages sites need a public repo).
3. Go to **Settings → Secrets and variables → Actions → New repository secret**. Set the name to `TMDB_TOKEN` and paste in the token.
4. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.

### 3. Upload the files
1. On the repo's main page, click **Add file → Upload files**.
2. Drag in everything from this folder, including the hidden `.github` folder. On a Mac, press Cmd+Shift+. in Finder to see it. If it won't drag, create the file on GitHub instead: click **Add file → Create new file**, name it `.github/workflows/daily.yml`, and paste in its contents.
3. Commit. This triggers the first run straight away.

### 4. Check it worked
- Open the **Actions** tab. "Daily films" should go green in a minute or two.
- Your site will be live at `https://YOUR-USERNAME.github.io/supporting-cast/`.
- To get a new set of films by hand, go to **Actions → Daily films → Run workflow**. If today's films already exist, it keeps them.

## Things you might want to change

These are all at the top of `scripts/build-daily.mjs`:
- `LAUNCH_DATE` sets which day counts as Daily #1. Set it to the day you go live.
- `POOL_PAGES` and `MIN_VOTES` control how mainstream the films are. 15 pages means the 300 most-voted films, which is roughly 60 days before any repeats. Raise it for more variety.
- `ORIGINAL_LANGUAGE` is set to `"en"` so the films are mostly English-language. Set it to `""` to allow films in any language.

### Using your own domain
Buy a domain (for example supportingcast.co.uk), then add it under **Settings → Pages → Custom domain** and follow GitHub's DNS steps.

### TMDB credit
TMDB's free terms require you to credit them. The footer already includes their notice. They also ask you to show one of their approved logos: download one from themoviedb.org/about/logos-attribution, save it as `tmdb.svg` in this folder, and it will appear in the footer automatically.

The free API is for **non-commercial** use only. If you ever add ads or charge money, you'll need a commercial agreement with TMDB first.

## How scoring works
Each film uses up to 40 credited cast members. An actor's points are:
- **70%** from their billing position. Top-billed actors are worth the least.
- **30%** from how famous they are overall on TMDB. A big star in a small part still won't score much.

Points run from 10 to 100 in steps of 5.

## Good to know
- Everyone gets the same 5 films each day, and finished games are saved in each player's browser.
- Players can replay any of the last 60 days.
- Today's answers are inside `data/today.json`, so a determined cheat could look them up. That's fine for a game with friends.
