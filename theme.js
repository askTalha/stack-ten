// Light / dark switch. Dark unless the visitor picks light; the choice is remembered.
(() => {
  const html = document.documentElement;
  const apply = (theme) => {
    html.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]').content = theme;
    const button = document.getElementById("theme");
    if (!button) return;
    button.textContent = theme === "light" ? "\u263E" : "\u2600";
    button.setAttribute("aria-label", theme === "light" ? "Switch to dark mode" : "Switch to light mode");
  };
  let theme = "dark";
  try { theme = localStorage.getItem("theme") === "light" ? "light" : "dark"; } catch {}
  apply(theme);
  document.addEventListener("DOMContentLoaded", () => {
    apply(theme);
    document.getElementById("theme").onclick = () => {
      theme = theme === "light" ? "dark" : "light";
      try { localStorage.setItem("theme", theme); } catch {}
      apply(theme);
    };
  });
})();
