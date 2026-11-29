// Screenshots of /settings: fully configured (Test buttons run) and mostly empty.
import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";

let port = 3501;

async function server(env) {
  port += 1;
  const base = `http://127.0.0.1:${port}`;
  const child = spawn("npx", ["next", "start", "-p", String(port)], {
    detached: true,
    env: { ...process.env, NODE_OPTIONS: "--import ./test/google-mock.mjs", NEXT_TELEMETRY_DISABLED: "1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${base}/api/google/debug`)).ok) return { child, base };
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not start");
}

const cookiesOf = (res) =>
  (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => {
    const p = c.split(";")[0];
    const i = p.indexOf("=");
    return { name: p.slice(0, i).trim(), value: p.slice(i + 1) };
  });

async function signIn(base) {
  const login = await fetch(`${base}/api/google/login`, { redirect: "manual" });
  const state = new URL(login.headers.get("location")).searchParams.get("state");
  const ch = cookiesOf(login).map((c) => `${c.name}=${c.value}`).join("; ");
  const cb = await fetch(`${base}/api/google/callback?code=x&state=${encodeURIComponent(state)}`, { redirect: "manual", headers: { cookie: ch } });
  return [...cookiesOf(login), ...cookiesOf(cb)];
}

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-dev-shm-usage"] });

async function shot(base, jar, file, opts) {
  const page = await browser.newPage();
  await page.setViewport({ width: opts.width, height: opts.height });
  await page.setCookie(
    ...jar.map((c) => ({ name: c.name, value: c.value, domain: "127.0.0.1", path: "/" })),
    { name: "lang", value: opts.lang, domain: "127.0.0.1", path: "/" },
  );
  await page.goto(`${base}/settings`, { waitUntil: "networkidle0", timeout: 60000 });
  if (opts.runTests) {
    const buttons = await page.$$("button");
    for (const b of buttons) {
      const label = (await b.evaluate((el) => (el.textContent || "").trim()));
      if (label === "اختبار" || label === "Test") {
        await b.click();
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    await new Promise((r) => setTimeout(r, 900));
    await page.evaluate(() => window.scrollTo(0, 0));
    await new Promise((r) => setTimeout(r, 300));
  }
  await page.screenshot({ path: file, fullPage: opts.fullPage !== false });
  console.log("wrote", file);
  await page.close();
}

const FULL_ENV = {
  GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-secret",
  GOOGLE_OWNER_EMAIL: "ahmed.samir.farid@gmail.com",
  SESSION_SECRET: "test-session-secret",
  YOUTUBE_API_KEY: "AIzaTESTKEYVALUE",
  YOUTUBE_CHANNEL_ID: "UCmock",
  YOUTUBE_COMPETITOR_IDS: "UC1,UC2,UC3",
  SHEET_PUB_ID: "2PACX-test",
};

{
  const { child, base } = await server(FULL_ENV);
  const jar = await signIn(base);
  await shot(base, jar, "/downloads/settings-full-ar.png", { width: 1440, height: 2300, lang: "ar", fullPage: false, runTests: true });
  await shot(base, jar, "/downloads/settings-full-en.png", { width: 1440, height: 2300, lang: "en", fullPage: false, runTests: true });
  await shot(base, jar, "/downloads/settings-full-ar-mobile.png", { width: 390, height: 844, lang: "ar", fullPage: false, runTests: true });
  try { process.kill(-child.pid, "SIGKILL"); } catch {}
  await new Promise((r) => setTimeout(r, 400));
}

{
  const { child, base } = await server({ GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", GOOGLE_OWNER_EMAIL: "", YOUTUBE_API_KEY: "", YOUTUBE_CHANNEL_ID: "" });
  await shot(base, [], "/downloads/settings-missing-ar.png", { width: 1440, height: 2300, lang: "ar", fullPage: false });
  try { process.kill(-child.pid, "SIGKILL"); } catch {}
}

await browser.close();
