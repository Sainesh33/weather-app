# SKYCRED Weather

> Check the sky's credit score before you step out.

SKYCRED is a single-page, CRED-styled weather lookup. Type any city — or tap one of ten popular cities — and get the current conditions on a dark "credit card" with a plain-language mood verdict. It is a static site on Vercel with no backend, no framework, no build tooling and no storage.

## Features

- **One-card answer** — city, region/country, local time in the city's timezone, condition icon, rounded temperature, feels-like and condition text.
- **Weather mood pill** — eight rules turn raw temperature, humidity and wind into an emoji, a label and one line of advice on what to wear.
- **Stat tiles** — humidity %, wind in kph (unrounded) and raw UV index.
- **Any city worldwide** — one search box, Enter to search; blank searches do nothing.
- **10 popular-city chips** — Mumbai, Delhi, Bengaluru, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad, New York, London.
- **Developer view** — the raw WeatherAPI response below the card as Formatted JSON (2-space indent) or Raw JSON (minified), each scrollable (max 320 px) with a one-click Copy button ("Copied!" for 1.2 s).
- **Clear states** — gold spinner while loading, API error messages shown verbatim, friendly network error message, no retry button.

## Project structure

```
.
├── public/                 # The static site (deployed output directory)
│   ├── index.html          # Page shell, card and JSON viewer markup
│   ├── styles.css          # CRED-inspired dark, gold & purple styling
│   ├── core.js             # Pure helpers: mood rules, formatters, URL builder
│   ├── app.js              # DOM wiring, state handling, WeatherAPI fetch
│   ├── favicon.svg
│   └── config.js           # GENERATED at build time — gitignored
├── scripts/
│   └── build-config.js     # Writes public/config.js from WEATHERAPI_KEY
├── tests/
│   └── core.test.js        # node:test unit tests for core.js
├── vercel.json             # Build command, output directory, security headers
├── package.json
├── .env.example            # Template for local secrets
└── .gitignore              # Ignores .env, public/config.js, .vercel, etc.
```

## How the API key is handled

The browser calls WeatherAPI.com's `current.json` endpoint directly, so the key has to reach the browser. To keep it out of GitHub:

1. Locally, secrets live in `.env` (gitignored). On Vercel, `WEATHERAPI_KEY` is stored as an encrypted project environment variable.
2. The build command `node scripts/build-config.js` reads `WEATHERAPI_KEY` from the environment (falling back to `.env` locally) and writes `public/config.js`, which attaches the key to `window.SKYCRED_CONFIG`.
3. `public/config.js` is generated inside the output directory at build time and is also gitignored, so neither the key nor any token is committed.

`index.html` loads `config.js` before `core.js` and `app.js`.

## Run locally

Requires Node.js 18+.

```bash
# 1. Add your keys
cp .env.example .env
# edit .env and set WEATHERAPI_KEY=... (the GitHub/Vercel tokens are only needed for deploying)

# 2. Generate public/config.js from .env
npm run build

# 3. Serve the public/ folder
python3 -m http.server 4173 --directory public
# open http://localhost:4173
```

Run the tests:

```bash
npm test
```

## Deploy to Vercel

The project is configured by `vercel.json`:

- **Build command:** `node scripts/build-config.js`
- **Output directory:** `public`
- **Required env var:** `WEATHERAPI_KEY` (Production, Preview and Development)

```bash
# With the Vercel CLI, from the repo root:
vercel env add WEATHERAPI_KEY production   # paste the WeatherAPI key
vercel --prod
```

Or push to GitHub and import the repo at [vercel.com/new](https://vercel.com/new); Vercel picks up `vercel.json` automatically. `.env` is never uploaded, so only `WEATHERAPI_KEY` is needed in the Vercel dashboard.

## API

Single request per search, chip tap or page load (nothing is cached):

```
GET https://api.weatherapi.com/v1/current.json?key=<API_KEY>&q=<city>
```

- `q` is trimmed and URL-encoded (e.g. `New%20York`).
- `aqi` and `lang` are not sent.
- On page load the app fetches **Mumbai** and marks its chip active.

## Weather mood rules

Evaluated top to bottom with the unrounded `temp_c`; first match wins.

| # | Condition | Mood | Advice |
|---|---|---|---|
| 1 | temp ≥ 36°C | 🔥 Scorching Mode | Blazing hot — hydrate and stay indoors. |
| 2 | temp ≤ 8°C | 🥶 Freeze Frame | Bone-chilling cold — bundle up tight. |
| 3 | 20–28°C, humidity < 60%, wind < 15 kph | 😎 Blissful & Breezy | Textbook perfect weather — go outside. |
| 4 | humidity ≥ 80% | 💦 Sticky Situation | Heavy, humid air — expect some sweat. |
| 5 | wind ≥ 30 kph | 🌪️ Wild & Windy | Strong gusts — hold onto your hat. |
| 6 | temp > 28°C | ☀️ Warm & Sunny | Pleasant warmth, light layers work. |
| 7 | temp < 20°C | 🧥 Cool & Crisp | A light jacket will serve you well. |
| 8 | anything else | 🙂 Mild Mood | Nothing extreme — a balanced day ahead. |

## States

Every new fetch first hides the card and JSON.

| State | Trigger | What the user sees |
|---|---|---|
| Loading | Any search, chip tap or page load | Gold spinner + "Fetching weather for {city}…" |
| Success | HTTP 2xx with no `error` object | Card animates in, JSON tabs appear, status hidden |
| API error | HTTP error or `data.error` present | Red text with the API's own message (e.g. "No matching location found.") |
| Network error | `fetch` throws (offline, CORS, DNS) | Red "Network error — could not reach the weather service." |

Empty searches do nothing and show no error. A typed search clears any active chip. Stale in-flight requests are aborted so fast searches never render out of order.

## Non-goals (v1)

Forecasts, alerts, radar/maps, accounts, saved cities, notifications, geolocation, Fahrenheit or unit switching, air quality. No analytics.

---

Powered by [WeatherAPI.com](https://www.weatherapi.com/) · Not a real credit score, just vibes.
