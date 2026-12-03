/* ============================================================
   CARTRACK — PROPOSTAS / CONTROLADOR DO MÓDULO

   Liga as ações da vista "Propostas":
   - importação do CRM (manual e automática ao mudar de lead);
   - serviços prontos e linhas personalizadas;
   - pré-visualização, geração do Word e limpeza (com confirmação);
   - "Criar contrato a partir desta proposta" (evento para o
     módulo de contratos).

   Depende de: CTProposalForm, CTProposalServices, CTDoc, CT,
               CTCrm, CTSettings, CTUtils, CTDialog, CTEvents,
               CTNavigation
   Global exposto: CTProposals
   ============================================================ */

(function (root) {
    "use strict";

    const { $, downloadBlob, safeFileName } = root.CTUtils;
    const CT = root.CT;
    const Form = root.CTProposalForm;
    const Services = root.CTProposalServices;

    // Último lead importado (evita reimportar o mesmo lead).
    let lastLeadId = null;
    let autoImportTimer = null;

    /* ------------------------------------------------------------
       IMPORTAÇÃO DO CRM
       ------------------------------------------------------------ */

    async function importFromCrm({ silent = false, retries = 0 } = {}) {
        const { id, data } = await root.CTCrm.readActiveLead({ retries });

        if (!id) {
            if (!silent) Form.setStatus("Abre uma ficha de lead no CRM e tenta de novo.", "warning");
            return false;
        }

        if (!data) {
            if (!silent) Form.setStatus("Não encontrei os dados na página (espera que carregue e tenta de novo).", "warning");
            return false;
        }

        Form.applyCrmData(data);

        lastLeadId = id;
        await root.CTStorage.set({ [root.CTStorage.KEYS.PROPOSAL_LEAD_ID]: id });
        await Form.save();

        const missing = [
            ["nif", "NIF"],
            ["contact", "contacto"],
            ["vehicleCount", "nº de viaturas"]
        ]
            .filter(([key]) => !data[key])
            .map(([, label]) => label);

        Form.setStatus(
            "Importado do CRM." +
            (missing.length ? " Em falta no CRM: " + missing.join(", ") + "." : ""),
            missing.length ? "warning" : "success"
        );

        return true;
    }

    /** Importa automaticamente quando é aberta uma ficha de lead diferente. */
    function autoImport() {
        clearTimeout(autoImportTimer);

        autoImportTimer = setTimeout(async () => {
            try {
                const id = await root.CTCrm.activeLeadId();

                if (id && id !== lastLeadId) {
                    await importFromCrm({ silent: true, retries: 10 });
                }
            } catch (error) {
                console.error("Erro na importação automática:", error);
            }
        }, 400);
    }

    /* ------------------------------------------------------------
       SERVIÇOS
       ------------------------------------------------------------ */

    async function onPresetSelected() {
        const select = $("servicePreset");

        const result = Services.addPreset(select.value);

        select.value = "";

        if (!result.added) {
            if (result.message) Form.setStatus(result.message, "warning");
            return;
        }

        await Form.save();

        if (result.message) Form.setStatus(result.message, "info");
    }

    /* ------------------------------------------------------------
       PRÉ-VISUALIZAÇÃO E GERAÇÃO
       ------------------------------------------------------------ */

    async function openPreview() {
        await Form.save();

        const url = chrome.runtime.getURL("preview.html");

        try {
            // getContexts encontra páginas da própria extensão sem a permissão "tabs"
            // (chrome.tabs.query({ url }) devolvia sempre vazio e abria um separador novo).
            const [open] = await chrome.runtime.getContexts({
                contextTypes: ["TAB"],
                documentUrls: [url]
            });

            if (open && open.tabId >= 0) {
                await chrome.tabs.update(open.tabId, { active: true });
                await chrome.windows.update(open.windowId, { focused: true });
                return;
            }
        } catch (error) {
            console.warn("Não foi possível verificar a pré-visualização:", error);
        }

        chrome.tabs.create({ url });
    }

    async function generateDocument() {
        const button = $("generate");

        try {
            const state = Form.currentState();
            state.userProfile = await root.CTSettings.getProfile();

            // Todos os problemas de uma vez: campos em falta e erros dos serviços.
            const missing = CT.requiredMissingFields(state);
            const errors = [
                ...(missing.length ? [`Preenche: ${missing.map(([, label]) => label).join(", ")}.`] : []),
                ...CT.validate(state)
            ];

            const invalidFields = missing.map(([id]) => id);
            if (state.date && !CT.isValidDate(state.date)) invalidFields.push("date");

            const firstField = Form.markFields(invalidFields);
            const invalidLines = state.services
                .map((svc, index) => (String(svc.description || "").trim() ? -1 : index))
                .filter(index => index >= 0);
            const firstLine = Services.markInvalid(invalidLines);

            if (errors.length) {
                Form.setStatus(
                    errors.length === 1
                        ? errors[0]
                        : "Não é possível gerar a proposta:\n" + errors.map(error => `• ${error}`).join("\n"),
                    "error"
                );

                // Leva o utilizador ao primeiro campo com erro.
                const target = firstField || firstLine;
                if (target) {
                    target.scrollIntoView({ behavior: "smooth", block: "center" });
                    target.focus({ preventScroll: true });
                }
                return;
            }

            button.disabled = true;
            button.textContent = "A preparar documento…";

            const blob = await root.CTDoc.renderBlob(state);

            // Particular (Vision particular / TVDE sem nome de empresa): só o primeiro e o último nome.
            const isPerson = root.CT.coverMode(state) === "person" && !root.CT.isCompanyName(state.company);
            const client = isPerson ? root.CTUtils.firstLastName(state.company) : state.company;

            downloadBlob(blob, "Proposta Cartrack - " + safeFileName(client) + ".docx");

            await Form.save();

            Form.setStatus("Documento Word preenchido e descarregado.", "success");

        } catch (error) {
            Form.setStatus("Erro ao gerar: " + error.message, "error");
            console.error("Erro na geração do documento:", error);

        } finally {
            button.disabled = false;
            button.textContent = "Gerar documento Word preenchido";
        }
    }

    async function clearProposal() {
        const confirmed = await root.CTDialog.confirm({
            title: "Limpar a proposta?",
            message: "Os dados do cliente e as linhas de serviço desta proposta vão ser apagados. Esta ação não pode ser anulada.",
            confirmLabel: "Limpar proposta"
        });

        if (!confirmed) return;

        lastLeadId = null;
        await Form.clear();
        Form.markFields([]);
        Form.setStatus("Proposta limpa.", "info");
    }

    /* ------------------------------------------------------------
       PROPOSTA -> CONTRATO
       Envia os dados da proposta ao módulo de contratos (evento;
       propostas não depende de contratos) e abre a vista Contratos.
       ------------------------------------------------------------ */

    async function createContract() {
        const button = $("proposalToContract");
        if (button) button.disabled = true;

        try {
            await Form.save();

            const [result] = await root.CTEvents.emit(root.CTEvents.NAMES.PROPOSAL_TO_CONTRACT, {
                proposal: Form.currentState()
            });

            if (!result) {
                Form.setStatus("O módulo de contratos não respondeu.", "error");
                return;
            }

            if (result.cancelled) return;

            if (!result.ok) {
                Form.setStatus(result.message || "Não foi possível criar o contrato.", "error");
                return;
            }

            root.CTNavigation.go("contracts");

        } catch (error) {
            console.error("[Cartrack] Erro ao passar a proposta para o contrato:", error);
            Form.setStatus("Erro ao criar o contrato: " + error.message, "error");

        } finally {
            if (button) button.disabled = false;
        }
    }

    /* ------------------------------------------------------------
       INICIALIZAÇÃO
       ------------------------------------------------------------ */

    function init() {
        Form.init();

        $("addRow").addEventListener("click", () => Services.addEmptyRow());
        $("servicePreset").addEventListener("change", onPresetSelected);
        $("importCrm").addEventListener("click", () => importFromCrm({ retries: 3 }));
        $("preview").addEventListener("click", openPreview);
        $("generate").addEventListener("click", generateDocument);
        $("clear").addEventListener("click", clearProposal);
        $("proposalToContract")?.addEventListener("click", createContract);

        root.CTCrm.onTabChange(autoImport);
    }

    /** Recupera a proposta guardada. */
    async function restore() {
        lastLeadId = await Form.restore();
    }

    root.CTProposals = {
        init,
        restore,
        /** Importa do CRM se estiver aberto um lead diferente do último. */
        checkCrmLead: autoImport
    };

})(globalThis);
