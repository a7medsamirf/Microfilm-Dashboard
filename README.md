# Microfilm dashboard
Next.js 16 + Tailwind 4 + Chart.js. Arabic (RTL) default, English toggle.

Every number is live from YouTube, and every page says which source answered:
- **YouTube Analytics** for the channel picked in the header: numbers, audience, videos, and the daily days.
- **The trending search** (`search.list` on the niche keywords) for «مواضيع النهارده» and the ideas page.
- **The channels you add yourself** for the competitors table.
- **The automatic daily log** (`data/store` file, or Upstash/KV when it is configured).

There is no Google Sheet and no saved copy of any answer: when a source cannot answer, the
page says so instead of showing an old list.

The targets the dashboard measures against are his own goals, in one place: `lib/goals.ts`.

Env (all optional): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OWNER_EMAIL`,
`SESSION_SECRET`, `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID` / `YOUTUBE_CHANNEL_HANDLE`,
`HOME_CACHE_MINUTES`, and `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or
`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) for the shared store.

Run: `npm install && npm run build && npm start`
The Arabic deploy walkthrough is in `README-DEPLOY-AR.md`.
