// Proposals view controller: CRM import (manual, and automatic when the
// lead changes), services, preview, Word generation, reset, and
// "Criar contrato a partir desta proposta".

(function (root) {
    "use strict";

    const { $, downloadBlob, safeFileName } = root.CTUtils;
    const CT = root.CT;
    const Form = root.CTProposalForm;
    const Services = root.CTProposalServices;

    // Last imported lead, so we don't import it twice.
    let lastLeadId = null;
    let autoImportTimer = null;

    // CRM import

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

        const missing = [
            ["nif", "NIF"],
            ["contact", "contacto"],
            ["vehicleCount", "nº de viaturas"]
        ]
            .filter(([key]) => !data[key])
            .map(([, label]) => label);
        const missingNote = missing.length ? "\nEm falta no CRM: " + missing.join(", ") + "." : "";

        // The form holds another client: ask before touching anything. The
        // question only shows on the Propostas view; elsewhere it waits until
        // the view is opened.
        if (Form.isOtherClient(data)) {
            if (silent && root.CTNavigation.current() !== "proposals") return false;

            const current = Form.clientData();
            const newClient = root.CTFormat.normalizeCompanyName(data.company || "") || (data.nif ? `NIF ${data.nif}` : "este lead");
            const confirmed = await root.CTDialog.confirm({
                title: `Importar dados de ${newClient}?`,
                message: `A proposta aberta é de ${current.company || `NIF ${current.nif}`}. ` +
                    `Nome, NIF, contacto e nº de viaturas passam a ser os de ${newClient} (CRM). ` +
                    "A proposta anterior é limpa e os serviços voltam aos de base. Podes desfazer a seguir.",
                confirmLabel: "Importar",
                cancelLabel: "Manter a proposta"
            });

            // Either way, don't ask again for this lead.
            lastLeadId = id;

            if (!confirmed) {
                Form.setStatus(`Mantive a proposta de ${current.company || `NIF ${current.nif}`}. Para usar o lead aberto, carrega em "Importar dados do CRM".`, "info");
                return false;
            }

            // Saved first so "Desfazer" goes back to what was on screen (the
            // autosave of the last keystrokes may still be pending).
            await Form.save();
            // New client: the previous proposal is cleared (fields, prices and
            // services back to the template's base rows) before the CRM data.
            const undo = await root.CTStorage.withUndo(async () => {
                await Form.clear();
                Form.applyCrmData(data, { replace: true });
                await root.CTStorage.set({ [root.CTStorage.KEYS.PROPOSAL_LEAD_ID]: id });
                await Form.save();
            });

            Form.markFields([]);
            root.CTSharing?.hideNext?.("proposals");
            Form.setStatus(`Importado do CRM: ${newClient}. A proposta anterior foi limpa: adiciona os serviços que o cliente precisa.` + missingNote, "warning");

            root.CTToast.undoable(`Dados de ${newClient} importados.`, async () => {
                await undo();
                await restore();
                lastLeadId = id;
                Form.setStatus(`Proposta de ${current.company || `NIF ${current.nif}`} reposta.`, "success");
            });

            return true;
        }

        // Same client or empty form: fill only the empty fields.
        const { filled, different } = Form.applyCrmData(data);

        lastLeadId = id;
        await root.CTStorage.set({ [root.CTStorage.KEYS.PROPOSAL_LEAD_ID]: id });
        await Form.save();

        // Silent check of the same lead with nothing new: no message.
        if (silent && !filled.length && !different.length) return true;

        const lines = [
            filled.length
                ? `Importado do CRM: ${filled.join(", ")}.`
                : "Os campos que o CRM tem já estavam preenchidos: nada foi alterado.",
            ...(different.length
                ? [`Mantive o que já estava na proposta (${different.join(", ")}), diferente do CRM: confirma.`]
                : [])
        ];

        Form.setStatus(lines.join("\n") + missingNote, different.length || missing.length ? "warning" : "success");

        return true;
    }

    // Auto-import when a different lead page is opened (and when the
    // Propostas view is opened, for a question that had to wait).
    function autoImport() {
        clearTimeout(autoImportTimer);

        autoImportTimer = setTimeout(async () => {
            try {
                const id = await root.CTCrm.activeLeadId();

                if (id && id !== lastLeadId) {
                    await importFromCrm({ silent: true, retries: 10 });
                }
            } catch (error) {
                console.error("[Cartrack Proposals] Auto import failed:", error);
            }
        }, 400);
    }

    // Services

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

    // Preview and generation

    async function openPreview() {
        await Form.save();

        const url = chrome.runtime.getURL("preview.html");

        try {
            // getContexts finds our own pages without the "tabs" permission
            // (chrome.tabs.query({ url }) always came back empty and opened a new tab).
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
            console.warn("[Cartrack Proposals] Could not look up the preview tab:", error);
        }

        chrome.tabs.create({ url });
    }

    // History (Início): the proposal as saved (whole form, not the Word file),
    // so it can be opened or generated again later.
    async function recordHistory(state) {
        if (!root.CTHistory) return;

        try {
            const saved = await root.CTHistory.snapshot("proposta");

            await root.CTHistory.add({
                type: "proposta",
                template: state.template,
                templateLabel: CT.TEMPLATES[state.template]?.label || state.template,
                client: state.company || "",
                nif: state.nif || "",
                vehicles: Number.parseInt(state.vehicleCount, 10) || null,
                leadId: saved.leadId,
                state: saved.state
            });
        } catch (error) {
            console.error("[Cartrack Proposals] Could not save to the history:", error);
        }
    }

    async function generateDocument() {
        const button = $("generate");

        try {
            const state = Form.currentState();
            state.userProfile = await root.CTSettings.getProfile();

            // Report everything at once: missing fields and service errors.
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

                // Focus the first invalid field.
                const target = firstField || firstLine;
                if (target) {
                    const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                    target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
                    target.focus({ preventScroll: true });
                }
                return;
            }

            // Probable typos (NIF, prices): generate only after a confirmation.
            const warns = CT.warnings ? CT.warnings(state) : [];
            if (warns.length) {
                const confirmed = await root.CTDialog.confirm({
                    title: "Gerar a proposta com avisos?",
                    message: warns.map(warn => `• ${warn}`).join("\n"),
                    confirmLabel: "Gerar mesmo assim"
                });

                if (!confirmed) {
                    Form.setStatus(warns.length === 1
                        ? "Proposta não gerada: revê o aviso."
                        : `Proposta não gerada: revê os ${warns.length} avisos.`, "warning");
                    return;
                }
            }

            button.disabled = true;
            button.textContent = "A preparar documento…";

            const blob = await root.CTDoc.renderBlob(state);

            // Private client (Vision particular / TVDE without a company name):
            // first and last name only.
            const isPerson = root.CT.coverMode(state) === "person" && !root.CT.isCompanyName(state.company);
            const client = isPerson ? root.CTUtils.firstLastName(state.company) : state.company;

            downloadBlob(blob, (state.language === "en" ? "Cartrack Proposal - " : "Proposta Cartrack - ") + safeFileName(client) + ".docx");

            await Form.save();
            await recordHistory(state);

            Form.setStatus("Documento Word preenchido e descarregado.", "success");
            root.CTSharing?.offerNext?.("proposals");

        } catch (error) {
            Form.setStatus("Erro ao gerar: " + error.message, "error");
            console.error("[Cartrack Proposals] Document generation failed:", error);

        } finally {
            button.disabled = false;
            button.textContent = "Gerar documento Word";
        }
    }

    // No confirmation: the toast offers "Desfazer" instead.
    async function clearProposal() {
        const previousLeadId = lastLeadId;
        const undo = await root.CTStorage.withUndo(() => Form.clear());

        lastLeadId = null;
        Form.markFields([]);
        root.CTSharing?.hideNext?.("proposals");
        Form.setStatus("Proposta limpa.", "info");

        root.CTToast.undoable("Proposta limpa.", async () => {
            await undo();
            await restore();
            lastLeadId = lastLeadId || previousLeadId;
            Form.setStatus("Proposta reposta.", "success");
        });
    }

    // Proposal -> contract. Sent as an event (proposals doesn't depend on
    // contracts), then the Contracts view is opened.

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
            console.error("[Cartrack] Proposal -> contract failed:", error);
            Form.setStatus("Erro ao criar o contrato: " + error.message, "error");

        } finally {
            if (button) button.disabled = false;
        }
    }

    // Init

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
        // A question about another client waits for this view.
        root.CTNavigation.onEnter("proposals", autoImport);
    }

    async function restore() {
        lastLeadId = await Form.restore();
    }

    root.CTProposals = {
        init,
        restore,
        // "Gerar de novo" from the history (same path as the button).
        generate: generateDocument,
        // Import from the CRM if the open lead isn't the last one imported.
        checkCrmLead: autoImport
    };

})(globalThis);
