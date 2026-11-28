# Microfilm dashboard
Next.js 16 + Tailwind 4 + Chart.js. Arabic (RTL) default, English toggle. Reads the Google Sheet on the server, cached 10 minutes, no redeploy needed.
Env (all optional): SHEET_ID, SHEET_PUB_ID (publish-to-web id), REFRESH_TOKEN.
Run: npm install && npm run build && npm start
Without sheet access it falls back to data/snapshot.json.
