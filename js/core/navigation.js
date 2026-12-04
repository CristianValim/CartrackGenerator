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
                button.setAttribute("aria-selected", String(active));
            }
        });

        (enterHooks[view] || []).forEach(callback => callback());
    }

    function onEnter(view, callback) {
        (enterHooks[view] = enterHooks[view] || []).push(callback);
    }

    function init() {
        Object.entries(VIEWS).forEach(([view, { tab }]) => {
            $(tab)?.addEventListener("click", () => go(view));
        });
    }

    root.CTNavigation = { init, go, onEnter };

})(globalThis);
