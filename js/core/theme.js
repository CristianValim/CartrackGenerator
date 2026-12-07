/*
 * Light/dark theme. Follows prefers-color-scheme by default. The header
 * toggle (#themeToggle) stores an override in localStorage ("ct-theme");
 * if the override ends up matching the system again it's dropped.
 * The theme is set as <html data-theme>, dark colours are in theme-dark.css.
 *
 * Unlike other modules this runs on load (from <head>) so the page doesn't
 * flash light before going dark. The button is wired in init().
 */

(function (root) {
    "use strict";

    const KEY = "ct-theme";
    const media = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;

    // "dark" | "light", or null to follow the system.
    function stored() {
        try {
            const value = root.localStorage.getItem(KEY);
            return value === "dark" || value === "light" ? value : null;
        } catch (_) {
            return null;
        }
    }

    const systemTheme = () => (media?.matches ? "dark" : "light");
    const current = () => stored() || systemTheme();

    function updateButton(theme) {
        const button = document.getElementById("themeToggle");
        if (!button) return;

        const dark = theme === "dark";
        const label = dark ? "Mudar para modo claro" : "Mudar para modo escuro";

        button.setAttribute("aria-pressed", String(dark));
        button.setAttribute("aria-label", label);
        button.title = label;

        const icon = button.querySelector(".theme-icon");
        // Line icons (js/core/icons.js) once loaded; text glyphs before that.
        if (icon) {
            if (root.CTIcons) icon.innerHTML = root.CTIcons.svg(dark ? "sun" : "moon");
            else icon.textContent = dark ? "☀" : "☾";
        }
    }

    function apply() {
        const theme = current();
        document.documentElement.dataset.theme = theme;
        updateButton(theme);
    }

    function toggle() {
        const next = current() === "dark" ? "light" : "dark";

        try {
            if (next === systemTheme()) root.localStorage.removeItem(KEY);
            else root.localStorage.setItem(KEY, next);
        } catch (_) { /* no localStorage: this session only */
            document.documentElement.dataset.theme = next;
            updateButton(next);
            return;
        }

        apply();
    }

    function init() {
        document.getElementById("themeToggle")?.addEventListener("click", toggle);

        // System theme changed (ignored if there's an override).
        media?.addEventListener?.("change", apply);

        // Changed from another extension page.
        root.addEventListener("storage", event => {
            if (event.key === KEY) apply();
        });

        apply();
    }

    // Apply now, before first paint.
    apply();

    root.CTTheme = { init, toggle, current };

})(globalThis);
