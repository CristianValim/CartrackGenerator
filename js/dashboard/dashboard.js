// Home view: shortcut buttons and the history of generated documents
// (js/history/history.js). The markup lives in sidepanel.html (#dashboardPanel).

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    // shortcut button id -> view
    const QUICK_ACTIONS = {
        startProposal: "proposals",
        startContract: "contracts"
    };

    function init() {
        Object.entries(QUICK_ACTIONS).forEach(([buttonId, view]) => {
            $(buttonId)?.addEventListener("click", () => root.CTNavigation.go(view));
        });

        // Last proposals and contracts (replaces the old module status block).
        root.CTHistory?.init();
    }

    root.CTDashboard = { init };

})(globalThis);
