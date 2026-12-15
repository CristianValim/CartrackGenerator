/*
 * History of generated documents (Início).
 *
 * Each time a Word proposal or a PDF contract is generated, an entry is saved
 * in chrome.storage.local -> history (new key in 2.17.0; no other key changes):
 *   { id, type: "proposta" | "contrato", template, templateLabel, editable,
 *     client, nif, vehicles, leadId, createdAt (ISO), state }
 * state is the whole form at that moment, in the same shape the form saves it
 * (proposal keys from CTStore.KEYS / contractData). The generated file is not
 * kept. Newest first, at most MAX_ENTRIES.
 *
 * On Início: search by client or NIF, and per entry "Abrir" (puts the form
 * back and goes to its view, asking first if unsaved data would be replaced),
 * "Gerar de novo" (opens it and runs the same "Gerar" as the button) and
 * "Apagar" (asks first).
 */

(function (root) {
    "use strict";

    const { $, stripAccents } = root.CTUtils;
    const KEY = root.CTStorage.KEYS.HISTORY;
    const MAX_ENTRIES = 100;
    const PAGE = 8;

    const TYPE_LABELS = { proposta: "Proposta", contrato: "Contrato" };

    // Proposal keys kept in an entry (the form as saved, minus the lead and
    // the old v1.2 / v2.11 keys).
    const proposalKeys = () => root.CTStore.KEYS.filter(key => !["leadId", "trackfuel", "services"].includes(key));

    // Storage

    async function list() {
        const value = await root.CTStorage.getValue(KEY, []);
        return Array.isArray(value) ? value.filter(entry => entry && entry.id && entry.type) : [];
    }

    // Writes one after the other (two quick generations can't lose an entry).
    let queue = Promise.resolve();
    const serial = work => (queue = queue.then(work, work));

    // Key order doesn't matter when comparing two form states.
    function canonical(value) {
        if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
        if (value && typeof value === "object") {
            return `{${Object.keys(value).sort()
                .filter(key => value[key] !== undefined)
                .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
        }
        return JSON.stringify(value ?? null);
    }

    const sameState = (a, b) => canonical(a) === canonical(b);

    // The current form of a type as saved: { state, leadId }.
    async function snapshot(type) {
        const { KEYS } = root.CTStorage;

        if (type === "proposta") {
            await root.CTProposalForm?.save();
            const saved = await root.CTStorage.get([...proposalKeys(), KEYS.PROPOSAL_LEAD_ID]);
            const state = {};
            proposalKeys().forEach(key => { if (saved[key] !== undefined) state[key] = saved[key]; });
            return { state, leadId: saved[KEYS.PROPOSAL_LEAD_ID] || null };
        }

        await root.CTContractForm?.save();
        const saved = await root.CTStorage.get([KEYS.CONTRACT_DATA, KEYS.CONTRACT_LEAD_ID]);
        return { state: { contractData: saved[KEYS.CONTRACT_DATA] || {} }, leadId: saved[KEYS.CONTRACT_LEAD_ID] || null };
    }

    // A form with nothing worth keeping (just opened or cleared).
    function isEmpty(type, state) {
        const filled = value => String(value ?? "").trim() !== "";

        if (type === "proposta") return !["company", "nif", "contact"].some(key => filled(state?.[key]));

        const data = state?.contractData || {};
        const fields = Object.entries(data).some(([key, value]) => /^contract[A-Z]/.test(key) && filled(value));
        const vehicles = (data.vehicles || []).some(vehicle =>
            ["matricula", "marca", "modelo"].some(key => filled(vehicle?.[key])));
        return !fields && !vehicles;
    }

    /**
     * Saves an entry. entry: { type, template, templateLabel, editable, client,
     * nif, vehicles, leadId, state }. Generating the same form again (same type
     * and state as the newest entry of that type) only moves that entry to the
     * top with the new date.
     */
    function add(entry) {
        return serial(async () => {
            const entries = await list();
            const createdAt = new Date().toISOString();
            const latestSame = entries.find(item => item.type === entry.type);

            let next;
            if (latestSame && latestSame.template === entry.template && sameState(latestSame.state, entry.state)) {
                next = [{ ...latestSame, ...entry, id: latestSame.id, createdAt }, ...entries.filter(item => item !== latestSame)];
            } else {
                next = [{ ...entry, id: root.CTUtils.createId("hist"), createdAt }, ...entries];
            }

            await root.CTStorage.set({ [KEY]: next.slice(0, MAX_ENTRIES) });
        });
    }

    function removeEntry(id) {
        return serial(async () => {
            const entries = await list();
            await root.CTStorage.set({ [KEY]: entries.filter(entry => entry.id !== id) });
        });
    }

    // Opening an entry

    const formatDate = iso => {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return "";
        const pad = n => String(n).padStart(2, "0");
        return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };


    /**
     * Puts the entry's form back and opens its view. If the open form has data
     * that isn't in the history yet (never generated), asks first.
     * Returns false if cancelled.
     */
    async function open(entry, { regenerate = false } = {}) {
        const current = await snapshot(entry.type);
        const entries = await list();
        const inHistory = entries.some(item => item.type === entry.type && sameState(item.state, current.state));
        const replacesUnsaved = !isEmpty(entry.type, current.state) && !sameState(current.state, entry.state) && !inHistory;

        if (replacesUnsaved) {
            const client = entry.type === "proposta"
                ? current.state.company
                : current.state.contractData?.contractCompany;

            const confirmed = await root.CTDialog.confirm({
                title: entry.type === "proposta" ? "Substituir a proposta aberta?" : "Substituir o contrato aberto?",
                message: `${entry.type === "proposta" ? "A proposta" : "O contrato"} que está no formulário` +
                    (client ? ` (${client})` : "") +
                    " ainda não foi gerad" + (entry.type === "proposta" ? "a" : "o") +
                    " e vai ser substituíd" + (entry.type === "proposta" ? "a" : "o") +
                    ` pel${entry.type === "proposta" ? "a" : "o"} de ${entry.client || "(sem nome)"}. Esta ação não pode ser anulada.`,
                confirmLabel: regenerate ? "Substituir e gerar" : "Substituir",
                danger: true
            });

            if (!confirmed) return false;
        }

        const { KEYS } = root.CTStorage;

        if (entry.type === "proposta") {
            await root.CTStorage.set({ ...entry.state });
            if (entry.leadId) await root.CTStorage.set({ [KEYS.PROPOSAL_LEAD_ID]: entry.leadId });
            else await root.CTStorage.remove([KEYS.PROPOSAL_LEAD_ID]);

            await root.CTProposals.restore();
            root.CTNavigation.go("proposals");
            root.CTProposalForm.setStatus(`Aberta do histórico: ${entry.client || "proposta"} (gerada a ${formatDate(entry.createdAt)}).`, "info");
        } else {
            // Another client's contract: the session documents and the last
            // ID read can't stay (they'd go into this client's package).
            const sameClient = (current.state.contractData?.contractCompany || "") ===
                (entry.state?.contractData?.contractCompany || "");
            if (!sameClient) root.CTContracts.dropClientSession?.();

            await root.CTStorage.set({ [KEYS.CONTRACT_DATA]: entry.state?.contractData || {} });
            if (entry.leadId) await root.CTStorage.set({ [KEYS.CONTRACT_LEAD_ID]: entry.leadId });
            else await root.CTStorage.remove([KEYS.CONTRACT_LEAD_ID]);

            await root.CTContracts.restore();
            root.CTNavigation.go("contracts");
            root.CTContractForm.setStatus(`Aberto do histórico: ${entry.client || "contrato"} (gerado a ${formatDate(entry.createdAt)}).`, "info");
        }

        return true;
    }

    async function regenerate(entry) {
        if (!(await open(entry, { regenerate: true }))) return;

        if (entry.type === "proposta") await root.CTProposals.generate();
        else await root.CTContracts.generate(entry.editable ? "editable" : "compressed");
    }

    // Puts a deleted entry back where it was ("Desfazer").
    function restoreEntry(entry, index) {
        return serial(async () => {
            const entries = (await list()).filter(item => item.id !== entry.id);
            entries.splice(Math.min(index, entries.length), 0, entry);
            await root.CTStorage.set({ [KEY]: entries.slice(0, MAX_ENTRIES) });
        });
    }

    // No confirmation: the toast offers "Desfazer" instead. The downloaded
    // file itself is never touched.
    async function confirmRemove(entry) {
        const index = (await list()).findIndex(item => item.id === entry.id);
        await removeEntry(entry.id);

        const label = TYPE_LABELS[entry.type] || "Documento";
        root.CTToast.undoable(`${label} de ${entry.client || "(sem nome)"} apagad${entry.type === "proposta" ? "a" : "o"} do histórico.`,
            () => restoreEntry(entry, Math.max(index, 0)));
    }

    // Início list

    let shown = PAGE;
    let entriesCache = [];

    const normalize = value => stripAccents(String(value || "")).toLocaleLowerCase("pt-PT");

    function matches(entry, query) {
        if (!query) return true;
        const text = normalize(query).trim();
        const digits = text.replace(/\D/g, "");
        return normalize(entry.client).includes(text) ||
            (digits.length >= 3 && String(entry.nif || "").replace(/\D/g, "").includes(digits));
    }

    function button(label, action, { className = "secondary", icon = null, aria = null } = {}) {
        const element = document.createElement("button");
        element.type = "button";
        element.className = className;
        element.dataset.action = action;
        if (icon && root.CTIcons) element.appendChild(root.CTIcons.element(icon));
        if (label) element.append(label);
        if (aria) element.setAttribute("aria-label", aria);
        if (aria) element.title = aria;
        return element;
    }

    function renderItem(entry) {
        const item = document.createElement("li");
        item.className = "history-item";
        item.dataset.id = entry.id;
        item.ctKey = entry.id;

        const main = document.createElement("div");
        main.className = "history-main";

        const type = document.createElement("span");
        type.className = "history-type";
        type.dataset.type = entry.type;
        type.textContent = TYPE_LABELS[entry.type] || entry.type;

        const client = document.createElement("strong");
        client.className = "history-client";
        client.textContent = entry.client || "(sem nome)";
        client.title = entry.client || "";

        const meta = document.createElement("small");
        meta.className = "history-meta";
        meta.textContent = [
            formatDate(entry.createdAt),
            entry.templateLabel,
            entry.nif ? `NIF ${entry.nif}` : "",
            entry.vehicles ? `${entry.vehicles} ${entry.vehicles === 1 ? "viatura" : "viaturas"}` : ""
        ].filter(Boolean).join(" · ");

        const head = document.createElement("div");
        head.className = "history-head";
        head.append(type, client);
        main.append(head, meta);

        const actions = document.createElement("div");
        actions.className = "history-actions";
        actions.append(
            button("Abrir", "open"),
            button("Gerar de novo", "regenerate"),
            button("", "delete", { className: "history-delete", icon: "trash", aria: `Apagar ${entry.client || "entrada"} do histórico` })
        );

        item.append(main, actions);
        return item;
    }

    function render() {
        const host = $("historyList");
        if (!host) return;

        const query = $("historySearch")?.value || "";
        const filtered = entriesCache.filter(entry => matches(entry, query));

        host.replaceChildren(...filtered.slice(0, shown).map(renderItem));

        const empty = $("historyEmpty");
        if (empty) {
            empty.hidden = filtered.length > 0;
            empty.textContent = entriesCache.length
                ? "Nada encontrado para essa pesquisa."
                : "Ainda não há documentos gerados. Cada proposta Word ou contrato PDF gerado aparece aqui.";
        }

        const more = $("historyMore");
        if (more) {
            more.hidden = filtered.length <= shown;
            more.textContent = `Mostrar mais (${filtered.length - shown})`;
        }
    }

    async function refresh() {
        entriesCache = await list();
        // Only saved changes move the rows; typing in the search redraws at once.
        const host = $("historyList");
        if (host && root.CTMotion) root.CTMotion.list(host, render);
        else render();
    }

    async function onAction(event) {
        const control = event.target.closest("button[data-action]");
        const item = event.target.closest(".history-item");
        if (!control || !item) return;

        const entry = entriesCache.find(candidate => candidate.id === item.dataset.id);
        if (!entry) return;

        control.disabled = true;
        try {
            if (control.dataset.action === "open") await open(entry);
            if (control.dataset.action === "regenerate") await regenerate(entry);
            if (control.dataset.action === "delete") await confirmRemove(entry);
        } catch (error) {
            console.error("[Cartrack History] Action failed:", error);
            root.CTToast?.show?.("Erro no histórico: " + error.message);
        } finally {
            control.disabled = false;
        }
    }

    function init() {
        $("historyList")?.addEventListener("click", onAction);

        $("historySearch")?.addEventListener("input", () => {
            shown = PAGE;
            render();
        });

        $("historyMore")?.addEventListener("click", () => {
            shown += PAGE;
            render();
        });

        root.CTStorage.onChanged((changes, area) => {
            if (area === "local" && changes[KEY]) refresh();
        });

        // app.js opens Início right after init, which runs refresh() once.
        root.CTNavigation.onEnter("dashboard", refresh);
    }

    root.CTHistory = { init, add, list, remove: removeEntry, open, regenerate, snapshot, MAX_ENTRIES };

})(globalThis);
