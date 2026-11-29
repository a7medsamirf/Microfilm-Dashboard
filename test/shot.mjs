// Screenshots of the /studio sign-in states, with the wrong-account case reproduced.
import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";

const PORT = 3401;
const BASE = `http://127.0.0.1:${PORT}`;
const OWNER = "ahmed.samir.farid@gmail.com";

const child = spawn("npx", ["next", "start", "-p", String(PORT)], {
  detached: true,
  env: {
    ...process.env,
    NODE_OPTIONS: "--import ./test/google-mock.mjs",
    GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "test-secret",
    SESSION_SECRET: "test-session-secret",
    NEXT_TELEMETRY_DISABLED: "1",
    GOOGLE_OWNER_EMAIL: OWNER,
    MOCK_EMAIL: "someone.else@gmail.com", // the account Google returns
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (d) => (log += d));
child.stderr.on("data", (d) => (log += d));

for (let i = 0; i < 120; i++) {
  try {
    if ((await fetch(`${BASE}/api/google/debug`)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 250));
}

const cookiesOf = (res) => {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    return { name: pair.slice(0, i).trim(), value: pair.slice(i + 1) };
  });
};

const login = await fetch(`${BASE}/api/google/login`, { redirect: "manual" });
const state = new URL(login.headers.get("location")).searchParams.get("state");
const cookieHeader = cookiesOf(login).map((c) => `${c.name}=${c.value}`).join("; ");
const cb = await fetch(`${BASE}/api/google/callback?code=mock-code&state=${encodeURIComponent(state)}`, {
  redirect: "manual",
  headers: { cookie: cookieHeader },
});
console.log("callback ->", cb.headers.get("location"));
const jar = [...cookiesOf(login), ...cookiesOf(cb)];

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});

async function shot(file, { width, height, lang, path, fullPage = true }) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const origin = new URL(BASE);
  const cs = [
    ...jar.map((c) => ({ name: c.name, value: c.value, domain: origin.hostname, path: "/" })),
    { name: "lang", value: lang, domain: origin.hostname, path: "/" },
  ];
  await page.setCookie(...cs);
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle0", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 600));
  // fullPage only on desktop: the off-canvas mobile drawer shifts a full-page RTL capture.
  await page.screenshot({ path: file, fullPage });
  console.log("wrote", file);
  await page.close();
}

await shot("/downloads/studio-owner-error-ar.png", { width: 1280, height: 900, lang: "ar", path: "/studio?auth=owner" });
await shot("/downloads/studio-owner-error-en.png", { width: 1280, height: 900, lang: "en", path: "/studio?auth=owner" });
await shot("/downloads/studio-owner-error-ar-mobile.png", { width: 390, height: 844, lang: "ar", path: "/studio?auth=owner", fullPage: false });

await browser.close();
try { process.kill(-child.pid, "SIGKILL"); } catch {}
console.log("server log tail:", log.split("\n").slice(-4).join(" | "));
