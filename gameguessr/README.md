# GameGuessr

A browser game in the spirit of AniGuessr, for video games:

- **Guess the game.** Name the game from a screenshot. You get six guesses; every miss shows another screenshot, and hints unlock along the way.
- **Character quiz.** Four character portraits. Name each one and the game they're from.

Both have a daily puzzle (the same for everyone, with streaks and a shareable result) and an endless practice mode with three difficulties. Game data and images come from [IGDB](https://www.igdb.com), using your Twitch app credentials.

## How it fits together

```
scripts/build-dataset.mjs ── Twitch token + IGDB API ──▶ public/data/*.json
                                                              │
React app (Vite) ◀──────────── loads the JSON ────────────────┘
   └── pictures load straight from images.igdb.com
```

IGDB doesn't accept requests from browsers, and your Client Secret must stay private, so the game never talks to IGDB itself. A script fetches everything ahead of time. What's left is a static site: HTML, JavaScript and four JSON files. It runs on a Raspberry Pi, any static host, or your own PC.

## Run it on your PC

You need [Node.js](https://nodejs.org) 22 or 24.

```powershell
npm install
Copy-Item .env.example .env   # then fill in TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET
npm run dataset               # about a minute
npm run dev                   # open http://localhost:5173
```

Until `npm run dataset` has run, the game shows a short setup screen instead.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run dataset` | Fetches games, screenshots and characters from IGDB into `public/data` |
| `npm run build` | Production build in `dist/`, data included |
| `npm run refresh` | Fetches data into `public/data` and `dist/data`, updating a built site in place |
| `npm run preview` | Serves `dist/` locally |
| `npm test` | Unit tests for search, name matching, scoring and daily picks |
| `npm run lint` | Lint |

## Rules and how answers are checked

**Guess the game**

- Pick the game from the suggestions. Search covers names, alternative names and abbreviations ("BotW", "GTA 5"), ignores accents, and treats "VII" and "7" the same.
- Remakes and remasters count as the original.
- Yellow means the right series (a shared IGDB collection or franchise) but the wrong game.
- Hints: release year after 2 guesses, genre after 3, platforms after 4, developer after 5.

**Character quiz**

- A name counts if it's the full name or an alias, or one distinctive word of it ("Geralt", "Shepard"), with small typos allowed. Titles like "Princess" or "Commander" don't count on their own.
- A game counts if the character appears in it (or in a remake of it). That's 1 point; a game from the same series gets ½. A round is worth 8 points.

**Daily and practice**

- The daily puzzles change at local midnight and use the Normal pool. Progress, stats and streaks are saved in the browser.
- Practice draws random rounds. Easy uses the 150 most rated games and the 100 most recognisable characters, Normal 400 and 300, and Hard everything in the dataset.

## Make it yours

- **`src/config.ts`**: the name, number of guesses, hint order, difficulty sizes and the date of daily puzzle #1.
- **Dataset size**: `npm run dataset -- --search 4000 --pool 1000 --characters 1500`.
- **`scripts/blocklist.json`**: remove anything that spoils the answer or doesn't fit, such as a screenshot that shows the title. A screenshot's id is in its address (right-click it, copy the image address: `…/t_720p/<id>.jpg`). Game and character ids are in `pool.json` and `characters.json`. Run `npm run dataset` again afterwards.
- **Look**: colours and fonts are at the top of `src/styles.css`.
- **Name**: change `APP_NAME` in `src/config.ts` and the `<title>` in `index.html`.

## Hosting

- **Raspberry Pi**: follow [docs/raspberry-pi.md](docs/raspberry-pi.md). It covers serving the static files with Caddy on localhost, reaching it through Tailscale Funnel or Cloudflare Tunnel instead of opening router ports, a weekly data refresh with systemd, and a security checklist.
- **Static hosts** (Netlify, Cloudflare Pages, GitHub Pages): run `npm run dataset` and `npm run build` on your PC and upload `dist/`. Never upload `.env`.

## Good to know

- **Licence**: the IGDB API is free for non-commercial use under the Twitch Developer Service Agreement. Making money from the game would need a commercial partnership with IGDB.
- **Rate limit**: IGDB allows 4 requests per second. The script stays under it, and a full run needs well under a hundred requests.
- **Cheating**: the answers are in the JSON files the browser downloads. That's fine for a casual game; leaderboards would need a server that checks answers.
- **Pictures**: screenshots and character art belong to their publishers. The footer credits IGDB as the source.
- **Character data**: IGDB has fewer characters than games, and many lack pictures. The script keeps characters with a picture who appear in one of the top games, ranked by how many well-known games they're in. If an obscure character turns up on Easy, add it to the blocklist.
- **Privacy and security**: fonts are bundled instead of loaded from Google, and the build adds a strict Content-Security-Policy that only allows the site itself and IGDB's image server.

## Project layout

```
scripts/build-dataset.mjs   IGDB → JSON (no dependencies, Node 20+)
scripts/blocklist.json      games, screenshots and characters to leave out
src/config.ts               game settings
src/data/                   dataset types and loading
src/lib/                    search, name matching, seeded randomness, dates, storage
src/game/                   answer checking, daily picks, stats, share text
src/components/             autocomplete, pixel mosaic, small UI pieces
src/pages/                  home, guess the game, character quiz, setup screen
deploy/                     Caddy config and systemd timer for the Pi
docs/raspberry-pi.md        hosting guide
```
