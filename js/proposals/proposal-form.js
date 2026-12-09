// Proposal form: template picker (each template keeps its own service list
// in servicesByTpl), showing/hiding fields per template and client type,
// current state, autosave, restore and reset.

(function (root) {
    "use strict";

    const { $, today, showStatus } = root.CTUtils;
    const { normalizeCompanyName } = root.CTFormat;
    const CT = root.CT;
    const Services = root.CTProposalServices;
    const { FIELDS, KEYS } = root.CTStore;

    let currentTpl = "standard";
    let servicesByTpl = {};
    let saveTimer = null;

    // The date follows today unless the user typed one (saved as dateManual),
    // so a proposal reopened days later doesn't go out with an old date.
    let dateManual = false;

    // state: "info" | "success" | "warning" | "error"
    const setStatus = (message, state = "info") => showStatus($("status"), message, state);

    // Template and form layout

    function fillTemplateSelect() {
        const select = $("template");
        if (!select) return;

        select.replaceChildren();

        CT.TEMPLATE_ORDER.forEach(key => {
            if (key === "---") {
                const separator = new Option("──────────", "");
                separator.disabled = true;
                select.appendChild(separator);
                return;
            }

            const template = CT.TEMPLATES[key];
            if (template) select.appendChild(new Option(template.label, key));
        });
    }

    function fillPresets() {
        const template = CT.TEMPLATES[currentTpl];
        if (!template) return;

        const menu = CT.PRESET_MENU[template.tvde ? "tvde" : template.kind === "vision" ? "vision" : "fleet"] || [];

        // Services already in the table leave the menu and come back when
        // their row is removed (fillPresets runs after every render).
        const available = menu.filter(([key]) => !Services.presetAdded(key));

        const select = $("servicePreset");
        select.replaceChildren(new Option(
            available.length || !menu.length ? "Seleciona um serviço…" : "Todos os serviços já estão adicionados",
            ""
        ));
        available.forEach(([key, label]) => select.appendChild(new Option(label, key)));
        select.disabled = !available.length;

        $("presetLabel").hidden = !menu.length;
    }

    function applyLabels() {
        const template = CT.TEMPLATES[currentTpl];
        if (!template) return;

        $("countLabel").firstChild.textContent = template.labels.count;
    }

    // Shows/hides fields for the template and client type.
    function applyFormMode() {
        const template = CT.TEMPLATES[currentTpl];
        if (!template) return;

        const state = currentState();
        const mode = CT.coverMode(state);
        const vision = template.kind === "vision";

        $("offerInstallLabel").hidden = !vision;
        $("clientTypeLabel").hidden = !(vision && !template.tvde);
        $("clientTypeHint").hidden = $("clientTypeLabel").hidden;

        if (!$("clientTypeHint").hidden) {
            const auto = $("clientType").value === "auto";

            $("clientTypeHint").textContent = auto
                ? (
                    state.company
                        ? "Detetado pelo nome: " + (mode === "company" ? "empresa" : "particular") + "."
                        : "Será detetado a partir do nome."
                )
                : "";

            $("clientTypeHint").hidden = !auto;
        }

        const person = mode === "person";

        $("companyLabel").firstChild.textContent = person ? "Nome" : "Nome da empresa";
        $("company").placeholder = person ? "Nome" : "Nome da empresa";

        $("nifLabel").hidden = person;
        $("contactLabel").hidden = person;
        $("contactLabel").firstChild.textContent = mode === "company" ? "A/c (contacto)" : "Contacto";

        fillPresets();
    }

    // Greeting is always automatic (Sr./Sra. from the contact name).
    function resetGreeting() {
        $("greeting").value = "auto";
    }

    function activateTemplate(key) {
        currentTpl = key;
        Services.set(servicesByTpl[key] || CT.TEMPLATES[key].defaults(), key);
        $("template").value = key;
    }

    function switchTemplate(next) {
        if (!CT.TEMPLATES[next]) return;

        servicesByTpl[currentTpl] = Services.get();
        activateTemplate(next);

        applyLabels();
        Services.render();
        applyFormMode();
    }

    // Current state

    function currentState() {
        return {
            template: currentTpl,

            company: normalizeCompanyName($("company").value),
            nif: $("nif").value.trim(),
            contact: $("contact").value.trim(),

            date: $("date").value.trim(),
            vehicleCount: $("vehicleCount").value.trim(),

            greeting: $("greeting").value,
            clientType: $("clientType").value,
            term: $("term").value,
            language: $("languageEn").checked ? "en" : "pt",
            offerInstall: $("offerInstall").checked,

            services: CT.cleanSvcs(Services.get())
        };
    }

    // Save and restore

    async function save() {
        servicesByTpl[currentTpl] = Services.get();

        const data = {};

        FIELDS.forEach(field => {
            const element = $(field);
            if (element) data[field] = element.value;
        });

        data.servicesByTpl = servicesByTpl;
        data.template = currentTpl;
        data.term = $("term").value;
        data.greeting = $("greeting").value;
        data.clientType = $("clientType").value;
        data.dateManual = dateManual;
        data.language = $("languageEn").checked ? "en" : "pt";
        data.offerInstall = $("offerInstall").checked;

        await root.CTStorage.set(data);

        // Don't cover an error or warning the user hasn't read yet.
        const state = $("status")?.dataset.state;
        if (state !== "error" && state !== "warning") setStatus("Os dados são guardados automaticamente neste Chrome.");
    }

    function scheduleSave() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 250);
    }

    // Returns the saved leadId, or null.
    async function restore() {
        const saved = await root.CTStorage.get(KEYS);

        FIELDS.forEach(field => {
            const element = $(field);
            if (element) element.value = saved[field] || "";
        });

        dateManual = Boolean(saved.dateManual) && Boolean($("date").value);
        if (!dateManual) {
            $("date").value = today();
            // Saved too, so the preview page shows the same date.
            if (saved.date && saved.date !== $("date").value) scheduleSave();
        }

        $("term").value = saved.term || "36";
        $("greeting").value = saved.greeting || "auto";
        $("languageEn").checked = saved.language === "en";
        $("offerInstall").checked = saved.offerInstall === true;

        // v1.2 compatibility: single service list.
        servicesByTpl = saved.servicesByTpl || (
            Array.isArray(saved.services) ? { standard: saved.services } : {}
        );

        // Old company templates (CN5, Tacógrafos, Máquinas, up to v2.10) move to the
        // single company template with the same services. The old lists stay saved;
        // the previous Standard list is kept as "standard-antes-v2.11".
        const legacy = CT.LEGACY_TEMPLATES?.[saved.template] ? saved.template : null;
        if (legacy && Array.isArray(servicesByTpl[legacy])) {
            if (servicesByTpl.standard && !servicesByTpl["standard-antes-v2.11"]) {
                servicesByTpl["standard-antes-v2.11"] = servicesByTpl.standard;
            }
            servicesByTpl.standard = servicesByTpl[legacy].map(svc => ({ ...svc, bullets: [...(svc.bullets || [])] }));
        }

        // Trackfuel from the old panel (v2.10/v2.11) becomes company table rows.
        const trackfuelMigrated = Boolean(saved.trackfuel?.enabled) && CT.migrateTrackfuel(
            servicesByTpl.standard || (servicesByTpl.standard = CT.TEMPLATES.standard.defaults()),
            saved.trackfuel
        );

        activateTemplate(CT.resolveTemplate(saved.template));

        $("clientType").value = saved.clientType || "auto";

        applyLabels();
        Services.render();
        resetGreeting();
        applyFormMode();

        if (saved.trackfuel) {
            if (trackfuelMigrated) await save();
            await root.CTStorage.remove(["trackfuel"]);
        }

        return saved.leadId || null;
    }

    async function clear() {
        FIELDS.forEach(field => {
            const element = $(field);
            if (element) element.value = "";
        });

        servicesByTpl = {};
        Services.set(CT.TEMPLATES[currentTpl].defaults(), currentTpl);

        $("term").value = "36";
        $("greeting").value = "auto";
        $("languageEn").checked = false;
        $("offerInstall").checked = false;
        $("clientType").value = "auto";
        $("date").value = today();
        dateManual = false;

        Services.render();
        resetGreeting();
        applyFormMode();

        await root.CTStorage.remove([
            ...FIELDS,
            "services",
            "servicesByTpl",
            "term",
            "greeting",
            "clientType",
            "language",
            "offerInstall",
            "trackfuel",
            "leadId"
        ]);

        setStatus("Proposta limpa.");
    }

    const CRM_FIELDS = [
        ["company", "nome"],
        ["nif", "NIF"],
        ["contact", "contacto"],
        ["vehicleCount", "nº de viaturas"]
    ];

    const crmValue = (key, data) =>
        String((key === "company" ? normalizeCompanyName(data[key] || "") : data[key]) ?? "").trim();

    const comparable = value => root.CTUtils.stripAccents(value).toLowerCase().replace(/[^a-z0-9]/g, "");

    // Client fields as they are in the form.
    const clientData = () => Object.fromEntries(CRM_FIELDS.map(([key]) => [key, $(key).value.trim()]));

    // Does the form already hold a different client than this CRM lead?
    function isOtherClient(data) {
        const current = clientData();
        const differs = key => current[key] && crmValue(key, data) && comparable(current[key]) !== comparable(crmValue(key, data));
        return differs("company") || differs("nif");
    }

    /**
     * CRM -> client fields. Same client (or empty form): fills only the empty
     * fields, like the contract does; what was typed wins. replace: true (a
     * different client, after confirming) writes all four, empty ones
     * included, so nothing of the previous client is left.
     * Returns { filled: [labels], different: [labels where the CRM differs] }.
     */
    function applyCrmData(data, { replace = false } = {}) {
        const filled = [];
        const different = [];

        CRM_FIELDS.forEach(([key, label]) => {
            const input = $(key);
            const value = crmValue(key, data);

            if (replace) {
                input.value = value;
                if (value) filled.push(label);
            } else if (!input.value.trim()) {
                if (!value) return;
                input.value = value;
                filled.push(label);
            } else if (value && comparable(input.value) !== comparable(value)) {
                different.push(label);
            }
        });

        resetGreeting();
        applyFormMode();

        return { filled, different };
    }

    // Marks invalid fields (red outline, aria-invalid, message under the
    // field) and clears the rest. Returns the first visible marked field.
    function markFields(ids) {
        FIELDS.forEach(id => {
            const field = $(id);
            if (!field) return;

            const invalid = ids.includes(id);
            const message = !invalid ? ""
                : id === "date" && field.value.trim() ? "Data inválida: usa dd/mm/aaaa."
                : "Preenche este campo.";

            if (root.CTFieldError) root.CTFieldError.set(field, message);
            else field.setAttribute("aria-invalid", String(invalid));
        });

        return ids
            .map(id => $(id))
            .find(element => element && !element.closest("[hidden]")) || null;
    }

    // Field events

    function bindEvents() {
        FIELDS.forEach(field => $(field)?.addEventListener("input", () => {
            // Fixed, so drop the error mark.
            $(field).removeAttribute("aria-invalid");
            scheduleSave();
        }));

        // "30112026" -> "30/11/2026" while typing.
        $("date").addEventListener("input", event => {
        dateManual = true;
            if (event.inputType?.startsWith("delete")) return;
            const masked = CT.maskDate($("date").value);
            if (masked !== $("date").value) $("date").value = masked;
        });

        $("contact").addEventListener("input", resetGreeting);
        $("company").addEventListener("input", applyFormMode);

        $("clientType").addEventListener("change", () => {
            applyFormMode();
            scheduleSave();
        });

        $("term").addEventListener("change", scheduleSave);

        $("languageEn").addEventListener("change", scheduleSave);
        $("offerInstall").addEventListener("change", scheduleSave);

        $("template").addEventListener("change", () => {
            switchTemplate($("template").value);
            scheduleSave();
        });
    }

    function init() {
        Services.configure({ onChange: scheduleSave, onRender: fillPresets });
        fillTemplateSelect();
        bindEvents();
    }

    root.CTProposalForm = {
        init,
        restore,
        save,
        scheduleSave,
        clear,
        currentState,
        applyCrmData,
        isOtherClient,
        clientData,
        setStatus,
        markFields
    };

})(globalThis);
