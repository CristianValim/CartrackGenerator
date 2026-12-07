// Switches between the side panel views (home, proposals, contracts,
// settings). Modules hook into a view with onEnter() so this file doesn't
// need to know about them.

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    // view -> panels + nav button
    const VIEWS = {
        dashboard: { panel: "dashboardPanel", tab: "tabDashboard" },
        proposals: { panel: "proposalsPanel", tab: "tabProposals" },
        contracts: { panel: "contractsPanel", tab: "tabContracts" },
        settings: { panel: ["profileEditor", "shareTemplatesEditor"], tab: "tabSettings" }
    };

    const enterHooks = {};

    function go(view) {
        if (!VIEWS[view]) return;

        Object.entries(VIEWS).forEach(([key, { panel, tab }]) => {
            const active = key === view;
            const button = $(tab);

            // Settings has two panels (signature + message templates).
            [].concat(panel).forEach(id => {
                const panelElement = $(id);
                if (panelElement) panelElement.hidden = !active;
            });

            if (button) {
                button.classList.toggle("active", active);
                // Plain nav buttons: aria-current (aria-selected is only valid on role="tab").
                button.removeAttribute("aria-selected");
                if (active) button.setAttribute("aria-current", "page");
                else button.removeAttribute("aria-current");
            }
        });

        (enterHooks[view] || []).forEach(callback => callback());
    }

    function onEnter(view, callback) {
        (enterHooks[view] = enterHooks[view] || []).push(callback);
    }

    const current = () => Object.keys(VIEWS).find(view => $(VIEWS[view].tab)?.classList.contains("active")) || "dashboard";

    function init() {
        const views = Object.keys(VIEWS);

        Object.entries(VIEWS).forEach(([view, { tab }]) => {
            const button = $(tab);
            if (!button) return;

            button.addEventListener("click", () => go(view));

            // Left/Right (and Home/End) move between the views.
            button.addEventListener("keydown", event => {
                const index = views.indexOf(view);
                const next = {
                    ArrowRight: views[(index + 1) % views.length],
                    ArrowLeft: views[(index - 1 + views.length) % views.length],
                    Home: views[0],
                    End: views[views.length - 1]
                }[event.key];
                if (!next) return;

                event.preventDefault();
                go(next);
                $(VIEWS[next].tab)?.focus();
            });
        });

        // Same attributes as go(), without running the view hooks on start.
        const active = current();
        Object.entries(VIEWS).forEach(([view, { tab }]) => {
            const button = $(tab);
            if (!button) return;
            button.removeAttribute("aria-selected");
            if (view === active) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });
    }

    root.CTNavigation = { init, go, onEnter, current };

})(globalThis);
