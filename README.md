# SKYCRED Weather

> Check the sky's credit score before you step out.

**Live:** https://skycred-weather-ten.vercel.app

SKYCRED is a single-page, CRED-styled weather lookup. Type any city — or tap one of ten popular cities — and get the current conditions on a dark "credit card" with a plain-language mood verdict. The frontend is static; one Vercel serverless function (`/api/weather`) proxies WeatherAPI.com so the API key never reaches the browser.

## Features

- **One-card answer** — city, region/country, local time in the city's timezone, condition icon, rounded temperature, feels-like and condition text.
- **Weather mood pill** — eight rules turn raw temperature, humidity and wind into an emoji, a label and one line of advice on what to wear.
- **Stat tiles** — humidity %, wind in kph (unrounded) and raw UV index.
- **Any city worldwide** — one search box, Enter to search; blank searches do nothing.
- **10 popular-city chips** — Mumbai, Delhi, Bengaluru, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad, New York, London. Labels stay short while the request carries a country-qualified query so every chip lands in the right country.
- **Developer view** — the raw WeatherAPI response below the card as Formatted JSON (2-space indent) or Raw JSON (minified), each scrollable (max 320 px) with a one-click Copy button ("Copied!" for 1.2 s).
- **Clear states** — gold spinner while loading, API error messages shown verbatim, friendly network error message, no retry button.
- **Private key** — the WeatherAPI key lives only in server-side environment variables; no `config.js`, no key in Network requests from the browser.

## Project structure

```
.
├── api/
│   └── weather.js          # Serverless proxy: GET /api/weather?q=<city>
├── public/                 # Static frontend (deployed output directory)
│   ├── index.html          # Page shell, card and JSON viewer markup
│   ├── styles.css          # CRED-inspired dark, gold & purple styling
│   ├── core.js             # Pure helpers: mood rules, chip queries, formatters
│   ├── app.js              # DOM wiring, state handling, fetch("/api/weather?q=...")
│   └── favicon.svg
├── tests/
│   ├── core.test.js        # Unit tests for mood rules, chip mapping, formatters
│   └── weather-api.test.js # Unit tests for the /api/weather handler
├── vercel.json             # Output directory and security headers (no build step)
├── package.json
├── .env.example            # Template for local secrets
├── .gitignore              # Ignores .env files, .vercel, node_modules, etc.
└── .vercelignore           # Keeps local secrets out of the Vercel CLI upload
```

## How the API key stays private

The browser only calls the same-origin endpoint `/api/weather?q=<city>`. The Vercel serverless function in `api/weather.js`:

1. Reads the WeatherAPI key from the `WEATHERAPI_KEY` environment variable (configured in the Vercel project; locally in `.env`). It is never bundled into HTML, CSS or JavaScript.
2. Calls `https://api.weatherapi.com/v1/current.json?key=<API_KEY>&q=<city>` server-side (`aqi` and `lang` are not sent).
3. Returns WeatherAPI's HTTP status and JSON body unchanged, so the card and both JSON tabs see the same response shape, including `{ error: { code, message } }` payloads such as "No matching location found."

Everything the browser downloads (`index.html`, `styles.css`, `core.js`, `app.js`) is free of keys. `.env` and any local env files are gitignored and excluded from the Vercel CLI upload.

## Run locally

Requires Node.js 18+ and the Vercel CLI (`npx vercel`).

Because the frontend depends on the `/api/weather` Vercel Function, run the app with `vercel dev` (a plain static file server will not serve `/api`):

```bash
cp .env.example .env      # set WEATHERAPI_KEY=... in .env
npx vercel link           # link to your Vercel project (first time only)
npx vercel dev            # http://localhost:3000
```

`vercel dev` serves `public/` and runs `api/weather.js`, loading `WEATHERAPI_KEY` from the linked Vercel project's Development environment or your local environment. If it is not picked up from `.env`, export it in your shell before running `vercel dev`.

Run the tests:

```bash
npm test
```

## Deploy to Vercel

There is no build step. `vercel.json` sets `outputDirectory: "public"` and Vercel auto-detects `api/weather.js` as a Node.js serverless function.

- **Required env var:** `WEATHERAPI_KEY` for Production, Preview and Development (encrypted in the Vercel project settings).

```bash
# With the Vercel CLI, from the repo root:
vercel env add WEATHERAPI_KEY production   # paste the WeatherAPI key
vercel --prod
```

Or push to GitHub and import the repo at [vercel.com/new](https://vercel.com/new); Vercel picks up `vercel.json` automatically and applies the project's environment variables.

## API

The browser makes one same-origin request per search, chip tap or page load (nothing is cached):

```
GET /api/weather?q=<city>
```

The serverless function calls WeatherAPI and passes the JSON back unchanged:

```
GET https://api.weatherapi.com/v1/current.json?key=<API_KEY>&q=<city>
```

- `q` is trimmed and URL-encoded (e.g. `New%20Delhi%2C%20India`).
- `aqi` and `lang` are not sent.
- The proxy only allows `GET`, requires a non-empty `q` (max 100 characters) and sends `Cache-Control: no-store`.
- On page load the app fetches **Mumbai** and marks its chip active.

### Popular-city chips

Chip labels stay unchanged; the request sends a country-qualified query so ambiguous names resolve to the intended country. A typed search sends exactly what the user typed (trimmed), so "Paris, France" or "Tokyo" work as expected.

| Chip label | Query sent (`q`) | Resolves to |
|---|---|---|
| Mumbai | `Mumbai, India` | Mumbai, Maharashtra, India |
| Delhi | `New Delhi, India` | New Delhi, Delhi, India |
| Bengaluru | `Bengaluru, India` | Bengaluru, Karnataka, India |
| Hyderabad | `Hyderabad, India` | Hyderabad, Telangana, India |
| Chennai | `Chennai, India` | Chennai, Tamil Nadu, India |
| Kolkata | `Kolkata, India` | Kolkata, West Bengal, India |
| Pune | `Pune, India` | Pune, Maharashtra, India |
| Ahmedabad | `Ahmedabad, India` | Ahmedabad, Gujarat, India |
| New York | `New York, USA` | New York, New York, United States of America |
| London | `London, UK` | London, England, United Kingdom |

Tapping a chip writes the chip label into the search box and marks that chip active. Typing a different city and searching clears the active chip. Pressing Enter on an untouched chip selection keeps that chip's country-qualified query.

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

Empty searches do nothing and show no error. Stale in-flight requests are aborted so fast searches never render out of order.

## Non-goals (v1)

Forecasts, alerts, radar/maps, accounts, saved cities, notifications, geolocation, Fahrenheit or unit switching, air quality. No analytics.

---

Powered by [WeatherAPI.com](https://www.weatherapi.com/) · Not a real credit score, just vibes.
