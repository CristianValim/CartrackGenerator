/* ============================================================
   CARTRACK — CORE / TEMA CLARO E ESCURO

   Por defeito segue a preferência do Chrome/sistema
   (prefers-color-scheme) e acompanha as suas mudanças.
   O botão do cabeçalho (#themeToggle) troca entre claro e
   escuro; a escolha fica em localStorage ("ct-theme"). Se a
   escolha voltar a coincidir com a do sistema, é apagada e o
   painel volta a seguir o sistema.

   O tema fica em <html data-theme="light|dark">; as cores do
   modo escuro estão em assets/css/theme-dark.css.

   Exceção à regra "nada arranca sozinho": o tema é aplicado
   logo no carregamento (no <head>), para a página não aparecer
   clara antes de passar a escura. O botão só é ligado no init(),
   chamado pelo app.js.

   Global exposto: CTTheme
   ============================================================ */

(function (root) {
    "use strict";

    const KEY = "ct-theme";
    const media = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;

    /** Escolha guardada ("dark" | "light") ou null (segue o sistema). */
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
        if (icon) icon.textContent = dark ? "☀" : "☾";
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
        } catch (_) { /* sem localStorage: muda só nesta sessão */
            document.documentElement.dataset.theme = next;
            updateButton(next);
            return;
        }

        apply();
    }

    function init() {
        document.getElementById("themeToggle")?.addEventListener("click", toggle);

        // O sistema/Chrome mudou de tema (só conta se não houver escolha guardada).
        media?.addEventListener?.("change", apply);

        // Escolha feita noutra página da extensão.
        root.addEventListener("storage", event => {
            if (event.key === KEY) apply();
        });

        apply();
    }

    // Aplicar já, antes de a página ser desenhada.
    apply();

    root.CTTheme = { init, toggle, current };

})(globalThis);
