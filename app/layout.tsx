import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { PrefsProvider } from "@/components/prefs";
import { AppShell } from "@/components/app-shell";
import { headerAccount } from "@/lib/header-account";
import { PAGES_COOKIE, parseHiddenPages } from "@/lib/nav";
import type { Lang } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "ميكروفيلم · لوحة تحكم القناة",
  description:
    "أرقام قناة ميكروفيلم: المشاهدات وساعات المشاهدة والمشتركين، التقدم نحو الربح، بحث الكلمات، أفكار الفيديوهات، المنافسين، والترندات.",
  applicationName: "MicroFilm Dashboard",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4fa" },
    { media: "(prefers-color-scheme: dark)", color: "#07080c" },
  ],
};

const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )theme=(light|dark)/);if(m){if(m[1]==='dark'){document.documentElement.classList.add('dark')}}else if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark')}}catch(e){}})();`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const jar = await cookies();
  const lang: Lang = jar.get("lang")?.value === "en" ? "en" : "ar";
  const theme = jar.get("theme")?.value;
  const serverDark = theme === "dark";
  // The side menu's last state, so a collapsed menu never flashes open on load.
  const navCollapsed = jar.get("nav")?.value === "1";
  // Pages switched off in settings, so the menu never paints a row it should not have.
  const hiddenPages = parseHiddenPages(jar.get(PAGES_COOKIE)?.value);
  // The channel and Google account the header shows. Cookies only: no YouTube call.
  const account = await headerAccount();

  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={serverDark ? "dark" : undefined}
      suppressHydrationWarning
    >
      <head>
        {theme === "light" || theme === "dark" ? null : (
          <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        )}
      </head>
      <body className="min-h-dvh antialiased">
        <PrefsProvider initialLang={lang}>
          <AppShell navCollapsed={navCollapsed} account={account} hiddenPages={hiddenPages}>
            {children}
          </AppShell>
        </PrefsProvider>
      </body>
    </html>
  );
}
