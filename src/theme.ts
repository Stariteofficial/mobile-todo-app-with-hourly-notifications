export type Theme = "system" | "light" | "dark";

export function getTheme(): Theme {
  return (localStorage.getItem("theme") as Theme) || "system";
}

export function applyTheme() {
  const t = getTheme();
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#15161a" : "#f6f6f9");
}

export function setTheme(t: Theme) {
  localStorage.setItem("theme", t);
  applyTheme();
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
