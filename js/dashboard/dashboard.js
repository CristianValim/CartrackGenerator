// Home view: shortcut buttons and the module summary. The summary markup
// lives in sidepanel.html (#dashboardPanel).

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
    }

    root.CTDashboard = { init };

})(globalThis);
