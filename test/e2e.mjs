// End-to-end checks of the /studio owner gate against a mocked Google.
// Runs `next start` once per scenario (env vars differ per case).
import { spawn } from "node:child_process";

let PORT = 3211;
let failures = 0;
let checks = 0;

const parseCookies = (res) => {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get("set-cookie")].filter(Boolean);
  const jar = {};
  for (const c of raw) {
    const pair = c.split(";")[0];
    const i = pair.indexOf("=");
    if (i > 0) jar[pair.slice(0, i).trim()] = pair.slice(i + 1);
  }
  return jar;
};
const cookieHeader = (jar) => Object.entries(jar).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("; ");

function check(name, ok, extra = "") {
  checks++;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `   [${extra}]` : ""}`);
}

async function startServer(env) {
  PORT += 1; // a fresh port per scenario, so a slow shutdown can never answer for the next case
  const BASE = `http://127.0.0.1:${PORT}`;
  const child = spawn("npx", ["next", "start", "-p", String(PORT)], {
    detached: true,
    env: {
      ...process.env,
      NODE_OPTIONS: "--import ./test/google-mock.mjs",
      GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "test-secret",
      SESSION_SECRET: "test-session-secret",
      NEXT_TELEMETRY_DISABLED: "1",
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/api/google/debug`);
      if (r.ok) return { child, base: BASE, log: () => log };
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  stop(child);
  throw new Error(`server did not start:\n${log}`);
}

function stop(child) {
  try {
    process.kill(-child.pid, "SIGKILL"); // whole group: npx -> next start -> worker
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {}
  }
}

/** Walks login -> callback, returns { callbackLocation, jar, callbackResponse }. */
async function signIn(base) {
  const login = await fetch(`${base}/api/google/login`, { redirect: "manual" });
  const jar = parseCookies(login);
  const loc = login.headers.get("location") || "";
  const u = new URL(loc);
  const stateParam = u.searchParams.get("state") || "";
  const cb = await fetch(`${base}/api/google/callback?code=mock-code&state=${encodeURIComponent(stateParam)}`, {
    redirect: "manual",
    headers: { cookie: cookieHeader(jar) },
  });
  return { login, authUrl: u, jar: { ...jar, ...parseCookies(cb) }, cb, cbLoc: cb.headers.get("location") || "" };
}

async function scenario(name, env, body) {
  console.log(`\n== ${name}`);
  const { child, base, log } = await startServer(env);
  try {
    await body(base);
  } catch (e) {
    check(`${name}: threw`, false, String(e).slice(0, 300));
    console.log(log().split("\n").slice(-15).join("\n"));
  } finally {
    stop(child);
    await new Promise((r) => setTimeout(r, 300));
  }
}

const OWNER = "ahmed.samir.farid@gmail.com";

await scenario("1. owner signs in (normal values)", { GOOGLE_OWNER_EMAIL: OWNER }, async (base) => {
  const { authUrl, jar, cbLoc, jar: all } = await signIn(base);
  const scope = (authUrl.searchParams.get("scope") || "").split(" ");
  check("scopes include openid + email", scope.includes("openid") && scope.includes("email"), scope.join(" "));
  check("scopes keep both read-only API scopes",
    scope.includes("https://www.googleapis.com/auth/yt-analytics.readonly") &&
    scope.includes("https://www.googleapis.com/auth/youtube.readonly"));
  check("account picker is forced", (authUrl.searchParams.get("prompt") || "").includes("select_account"));
  check("callback accepts the owner", !cbLoc.includes("auth="), cbLoc);
  check("callback sets the session cookie", !!all.mf_studio);
  const page = await fetch(`${base}/studio`, { headers: { cookie: cookieHeader(jar) } });
  const html = await page.text();
  check("studio renders live data", page.status === 200 && html.includes("بيانات حقيقية") && !html.includes("مش هو الإيميل المسموح"));
  check("studio shows the signed-in email", html.includes(OWNER));
});

await scenario("2. messy env value (quotes, spaces, capitals)", { GOOGLE_OWNER_EMAIL: `  "Ahmed.Samir.Farid@Gmail.COM"  ` }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("quoted/padded owner value still matches", !cbLoc.includes("auth="), cbLoc);
});

await scenario("3. same mailbox, different dots", { GOOGLE_OWNER_EMAIL: OWNER, MOCK_EMAIL: "ahmedsamirfarid@gmail.com" }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("gmail dots are treated as the same account", !cbLoc.includes("auth="), cbLoc);
});

await scenario("4. no id_token -> userinfo fallback", { GOOGLE_OWNER_EMAIL: OWNER, MOCK_ID_TOKEN: "0" }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("userinfo fallback accepts the owner", !cbLoc.includes("auth="), cbLoc);
});

await scenario("5. id_token without an email claim -> userinfo fallback", { GOOGLE_OWNER_EMAIL: OWNER, MOCK_ID_TOKEN_EMAIL: "0" }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("missing email claim falls back to userinfo", !cbLoc.includes("auth="), cbLoc);
});

await scenario("6. comma-separated owner list", { GOOGLE_OWNER_EMAIL: `someone@else.com, ${OWNER}` }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("second entry in a list matches", !cbLoc.includes("auth="), cbLoc);
});

await scenario("7. wrong account is rejected with both addresses", { GOOGLE_OWNER_EMAIL: OWNER, MOCK_EMAIL: "someone.else@gmail.com" }, async (base) => {
  const { cbLoc, jar } = await signIn(base);
  check("callback redirects with auth=owner", cbLoc.includes("auth=owner"), cbLoc);
  check("no session cookie is set", !jar.mf_studio);
  const page = await fetch(`${base}/studio?auth=owner`, { headers: { cookie: cookieHeader(jar) } });
  const html = await page.text();
  check("page shows the address Google returned", html.includes("someone.else@gmail.com"));
  check("page shows the configured owner masked", html.includes("ahm***@gmail.com"));
  check("page does not print the full configured owner", !html.includes(OWNER));
});

await scenario("8. unverified email is rejected", { GOOGLE_OWNER_EMAIL: OWNER, MOCK_VERIFIED: "0" }, async (base) => {
  const { cbLoc } = await signIn(base);
  check("unverified account rejected", cbLoc.includes("auth=owner"), cbLoc);
});

await scenario("9. wrong state is rejected", { GOOGLE_OWNER_EMAIL: OWNER }, async (base) => {
  const login = await fetch(`${base}/api/google/login`, { redirect: "manual" });
  const jar = parseCookies(login);
  const cb = await fetch(`${base}/api/google/callback?code=mock-code&state=deadbeef`, { redirect: "manual", headers: { cookie: cookieHeader(jar) } });
  check("state mismatch -> auth=state", (cb.headers.get("location") || "").includes("auth=state"));
});

await scenario("10. debug route leaks nothing", { GOOGLE_OWNER_EMAIL: `first@example.com, ${OWNER}` }, async (base) => {
  const r = await fetch(`${base}/api/google/debug`);
  const body = await r.json();
  const text = JSON.stringify(body);
  check("debug reports config as ready", body.ok === true && body.config.hasOwnerEmail === true);
  check("debug masks owner addresses", body.config.ownerEmails.length === 2 && body.config.ownerEmails[0] === "fir***@example.com");
  check("debug shows the exact redirect URI", String(body.config.authCallbackUrl).endsWith("/api/google/callback"));
  check("debug contains no secret", !text.includes("test-secret") && !text.includes("test-client") && !text.includes(OWNER));
});

await scenario(
  "11. settings page shows status, masks owners and leaks no secret",
  { GOOGLE_OWNER_EMAIL: `first@example.com, ${OWNER}`, YOUTUBE_API_KEY: "AIzaTESTKEYVALUE", YOUTUBE_CHANNEL_ID: "UCmock", SESSION_SECRET: "test-session-secret" },
  async (base) => {
    const { jar } = await signIn(base);
    const page = await fetch(`${base}/settings`, { headers: { cookie: cookieHeader(jar) } });
    const html = await page.text();
    check("settings renders", page.status === 200 && html.includes("GOOGLE_CLIENT_SECRET"));
    check("settings masks owner emails", html.includes("fir***@example.com") && !html.includes("first@example.com"));
    check("settings never prints the client secret", !html.includes("test-secret"));
    check("settings never prints the API key", !html.includes("AIzaTESTKEYVALUE"));
    check("settings shows the callback URL", html.includes("/api/google/callback"));
    check("settings lists env var names for copy", html.includes("YOUTUBE_CHANNEL_ID="));
    const withCookie = { "content-type": "application/json", cookie: cookieHeader(jar) };
    const test = await fetch(`${base}/api/settings/test`, {
      method: "POST",
      headers: withCookie,
      body: JSON.stringify({ target: "analytics" }),
    });
    const analytics = await test.json();
    check("analytics test reports ok", analytics.ok === true && analytics.code === "ok", JSON.stringify(analytics));
    const yt = await (await fetch(`${base}/api/settings/test`, { method: "POST", headers: withCookie, body: JSON.stringify({ target: "youtube" }) })).json();
    check("youtube test resolves the channel", yt.ok === true && yt.channel && yt.channel.title === "MicroFilm", JSON.stringify(yt));
    const rep = await (await fetch(`${base}/api/settings/test`, { method: "POST", headers: withCookie, body: JSON.stringify({ target: "reporting" }) })).json();
    check("reporting test reports ok", rep.ok === true && rep.code === "ok", JSON.stringify(rep));
  },
);

await scenario("12. settings with nothing configured", {}, async (base) => {
  const page = await fetch(`${base}/settings`);
  const html = await page.text();
  check("settings renders without config", page.status === 200);
  check("settings shows the missing client step", html.includes("GOOGLE_CLIENT_ID"));
  const test = await (await fetch(`${base}/api/settings/test`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ target: "analytics" }) })).json();
  check("analytics test says no session", test.code === "no_session", JSON.stringify(test));
});

console.log(`\nSUMMARY ${checks - failures}/${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
