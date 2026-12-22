import { singaporeDayKey } from "@/lib/datetime";

export const THEME_STORAGE_KEY = "theme";
export const THEME_COOKIE_KEY = "bestminton_theme";
export const SKIN_STORAGE_KEY = "bestminton_skin";
export const SKIN_COOKIE_KEY = "bestminton_skin";

export type Theme = "light" | "dark";
export type Skin = "arena" | "christmas" | "newyear";
export type SkinPreference = Skin | "auto";

export const SKIN_OPTIONS: SkinPreference[] = ["auto", "arena", "christmas", "newyear"];

export function isTheme(value: string | undefined | null): value is Theme {
  return value === "light" || value === "dark";
}

export function isSkin(value: string | undefined | null): value is Skin {
  return value === "arena" || value === "christmas" || value === "newyear";
}

export function isSkinPreference(value: string | undefined | null): value is SkinPreference {
  return value === "auto" || isSkin(value);
}

/**
 * Seasonal default in Asia/Singapore:
 * Christmas Dec 1–26, New Year Dec 27–Jan 7, otherwise the arena look.
 */
export function seasonalSkin(date: Date | string = new Date()): Skin {
  const key = singaporeDayKey(date);
  const month = Number(key.slice(5, 7));
  const day = Number(key.slice(8, 10));
  if (month === 12 && day <= 26) return "christmas";
  if ((month === 12 && day >= 27) || (month === 1 && day <= 7)) return "newyear";
  return "arena";
}

export function resolveSkin(
  preference: string | undefined | null,
  date: Date | string = new Date()
): Skin {
  if (isSkin(preference)) return preference;
  return seasonalSkin(date);
}

/** Persist light/dark for both client (localStorage) and SSR (cookie). */
export function persistTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    document.cookie = `${THEME_COOKIE_KEY}=${theme};path=/;max-age=31536000;SameSite=Lax`;
  } catch {
    // ignore quota / private mode
  }
}

export function persistSkinPreference(preference: SkinPreference) {
  try {
    localStorage.setItem(SKIN_STORAGE_KEY, preference);
    document.cookie = `${SKIN_COOKIE_KEY}=${preference};path=/;max-age=31536000;SameSite=Lax`;
  } catch {
    // ignore quota / private mode
  }
}

export function applyThemeClass(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function applySkin(skin: Skin) {
  document.documentElement.setAttribute("data-skin", skin);
}

export function readSkinPreference(): SkinPreference {
  try {
    const stored = localStorage.getItem(SKIN_STORAGE_KEY);
    if (isSkinPreference(stored)) return stored;
  } catch {
    // ignore
  }
  return "auto";
}

/** Blocking boot script: apply stored light/dark + skin before paint. */
export function themeBootScript(): string {
  return `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var c=${JSON.stringify(THEME_COOKIE_KEY)};var t=localStorage.getItem(k);var dark=t==='dark'||(t===null&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',dark);document.cookie=c+'='+(dark?'dark':'light')+';path=/;max-age=31536000;SameSite=Lax';var sk=${JSON.stringify(SKIN_STORAGE_KEY)};var sc=${JSON.stringify(SKIN_COOKIE_KEY)};var pref=localStorage.getItem(sk);if(pref!=='arena'&&pref!=='christmas'&&pref!=='newyear'&&pref!=='auto')pref='auto';var skin=pref;if(pref==='auto'){var key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());var m=+key.slice(5,7),d=+key.slice(8,10);skin=(m===12&&d<=26)?'christmas':((m===12&&d>=27)||(m===1&&d<=7))?'newyear':'arena';}document.documentElement.setAttribute('data-skin',skin);document.cookie=sc+'='+pref+';path=/;max-age=31536000;SameSite=Lax';}catch(e){}})()`;
}
