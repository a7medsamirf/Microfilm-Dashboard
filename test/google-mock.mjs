// Test-only fetch interceptor. Stands in for Google's OAuth + API endpoints so the whole
// sign-in flow can run without a real Google account. Never shipped to production.
const realFetch = globalThis.fetch;

const b64url = (o) => Buffer.from(JSON.stringify(o), "utf8").toString("base64url");
const jwt = (payload) => `${b64url({ alg: "RS256", typ: "JWT" })}.${b64url(payload)}.sig`;

const state = {
  email: process.env.MOCK_EMAIL || "ahmed.samir.farid@gmail.com",
  verified: process.env.MOCK_VERIFIED !== "0",
  sendIdToken: process.env.MOCK_ID_TOKEN !== "0",
  emailInIdToken: process.env.MOCK_ID_TOKEN_EMAIL !== "0",
  userinfoEmail: process.env.MOCK_USERINFO_EMAIL || process.env.MOCK_EMAIL || "ahmed.samir.farid@gmail.com",
  userinfoStatus: Number(process.env.MOCK_USERINFO_STATUS || 200),
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

  if (url.startsWith("https://oauth2.googleapis.com/token")) {
    const body = {};
    if (typeof init?.body === "string") for (const [k, v] of new URLSearchParams(init.body)) body[k] = v;
    if (body.grant_type === "refresh_token") return json({ access_token: "mock-access", expires_in: 3600, token_type: "Bearer" });
    const claims = {
      iss: "https://accounts.google.com",
      aud: body.client_id || "test",
      sub: "1234567890",
      email: state.email,
      email_verified: state.verified,
      name: "Ahmed Samir",
    };
    if (!state.emailInIdToken) delete claims.email;
    const out = { access_token: "mock-access", expires_in: 3600, refresh_token: "mock-refresh", token_type: "Bearer", scope: "openid email" };
    if (state.sendIdToken) out.id_token = jwt(claims);
    return json(out);
  }

  if (url.startsWith("https://openidconnect.googleapis.com/v1/userinfo")) {
    return json({ sub: "1234567890", email: state.userinfoEmail, email_verified: state.verified }, state.userinfoStatus);
  }

  if (url.startsWith("https://youtubeanalytics.googleapis.com/v2/reports")) {
    const q = new URL(url).searchParams;
    const dims = (q.get("dimensions") || "").split(",").filter(Boolean);
    const metrics = (q.get("metrics") || "").split(",").filter(Boolean);
    const headers = [...dims, ...metrics].map((name) => ({ name }));
    let rows = [];
    if (dims.length === 1 && dims[0] === "day") {
      const end = new Date(Date.parse(q.get("endDate") + "T00:00:00Z"));
      for (let i = 6; i >= 0; i--) {
        const d = new Date(end.getTime() - i * 86400000).toISOString().slice(0, 10);
        rows.push([d, 100 + i, 60 * (2 + i), 3, 1]);
      }
    } else if (!dims.length && metrics[0] === "averageViewDuration") {
      rows = [[180]];
    }
    return json({ kind: "youtubeAnalytics#resultTable", columnHeaders: headers, rows });
  }

  if (url.startsWith("https://www.googleapis.com/youtube/v3/i18nLanguages")) {
    return json({ kind: "youtube#i18nLanguageListResponse", items: [{ id: "ar" }] });
  }
  if (url.startsWith("https://youtubereporting.googleapis.com/v1/jobs")) return json({ jobs: [] });
  if (url.startsWith("https://www.googleapis.com/youtube/v3/channels")) {
    return json({ items: [{ id: "UCmock", snippet: { title: "MicroFilm" }, statistics: { subscriberCount: "742" } }] });
  }
  if (url.startsWith("https://www.googleapis.com/youtube/v3/videos")) return json({ items: [] });

  return realFetch(input, init);
};
