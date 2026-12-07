// Boot script, loaded last by sidepanel.html. Other files only register
// themselves; everything is started from here.

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    function showError(message) {
        const status = $("status");
        if (status) status.textContent = message;
    }

    async function start() {
        root.CTTheme?.init();
        root.CTNavigation.init();
        root.CTDashboard.init();
        root.CTSettings.init();
        root.CTProposals.init();
        root.CTDocumentAI.init();
        root.CTContracts.init();
        root.CTSharing?.init();

        // Start on Home while saved data loads in the background.
        root.CTNavigation.go("dashboard");

        // A signature is required before the extension can be used.
        if (!(await root.CTSettings.ensureProfile())) {
            showError("Configura os teus dados (nome e telemóvel) para usar a extensão.");
            return;
        }

        await root.CTSettings.loadForm();
        await root.CTProposals.restore();
        await root.CTContracts.restore();

        // If a new CRM lead is open, import it straight away.
        root.CTProposals.checkCrmLead();
    }

    start().catch(error => {
        console.error("[Cartrack] Startup failed:", error);
        showError("Erro ao carregar a extensão: " + error.message);
    });

})(globalThis);
