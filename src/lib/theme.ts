import { STORAGE_KEY_PREFIX } from "@/lib/schema";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = `${STORAGE_KEY_PREFIX}theme:v1`;

export const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: "#F8FAFC",
  dark: "#0B1120",
};

export const THEME_INIT_SCRIPT =
  '(function(){var s=null;try{s=localStorage.getItem("qr-visiting-card:theme:v1")}catch(e){}var d=s==="light"||s==="dark"?s:(typeof window.matchMedia==="function"&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var r=document.documentElement;r.classList.toggle("dark",d==="dark");r.style.colorScheme=d;var a=document.querySelectorAll(\'meta[name="theme-color"]\');if(!a.length){var m=document.createElement("meta");m.setAttribute("name","theme-color");document.head.appendChild(m);a=[m]}for(var i=0;i<a.length;i++){a[i].setAttribute("content",d==="dark"?"#0B1120":"#F8FAFC")}})();';

export function parseThemePreference(
  value: string | null | undefined,
): ThemePreference {
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return "system";
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return preference;
}
