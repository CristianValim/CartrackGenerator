/*
 * Contract client fields (company, manager, contacts, address, IBAN), always
 * uppercased, plus saving/restoring chrome.storage.local -> contractData.
 * contractData also holds template, vehicles (contract-vehicles.js),
 * conditions (contract-conditions.js), privateConditions
 * (contract-private-conditions.js) and emergencyContacts (contract-emergency.js).
 * Filled from the company certificate, IBAN proof and the CRM.
 */

(function (root) {
    "use strict";

    const { $, transformInputValue } = root.CTUtils;
    const {
        toUpperText, toUpperLive, normalizeCompanyName, formatPhone,
        toPostalCodeLive, formatPostalCode
    } = root.CTFormat;

    // Phone fields use "123 456 789".
    const PHONE_FIELDS = ["contractPhone"];

    const normalizeField = (id, value) => {
        if (id === "contractPostalCode") return formatPostalCode(value);
        return PHONE_FIELDS.includes(id) ? formatPhone(toUpperText(value)) : toUpperText(value);
    };

    // Reformats the postal code keeping the caret after the same digit (the
    // hyphen shifts the positions).
    function maskPostalCode(input) {
        const next = toPostalCodeLive(input.value);
        if (input.value === next) return;

        const digits = input.value.slice(0, input.selectionStart).replace(/\D/g, "").length;
        const caret = Math.min(digits > 4 ? digits + 1 : digits, next.length);

        input.value = next;
        input.setSelectionRange(caret, caret);
    }

    const { KEYS } = root.CTStorage;
    const Vehicles = root.CTContractVehicles;
    const Conditions = root.CTContractConditions;
    const Emergency = root.CTContractEmergency;
    const PrivateConditions = root.CTContractPrivateConditions;
    const Services = root.CTContractServices;

    // "fleet", "carwatch" or "mota"
    const getTemplate = () => {
        const value = $("contractTemplate")?.value;
        return Services.isTemplate(value) ? value : Services.DEFAULT_TEMPLATE;
    };

    // Client type (Empresa / Frota). That template is also used for private
    // clients, e.g. a Vision install for a person.
    // contractData.clientType: "auto" | "empresa" | "particular". In auto:
    //   1. by NIF (1, 2, 3, 45 = person; 5–9 = company);
    //   2. no NIF: by name (Lda, S.A., Unipessoal… = company);
    //   3. otherwise private only when the contract service is Vision.

    const CLIENT_TYPES = ["auto", "empresa", "particular"];

    const getClientType = () => {
        const value = $("contractClientType")?.value;
        return CLIENT_TYPES.includes(value) ? value : "auto";
    };

    // Why auto mode picked what it did (shown under the selector).
    function autoClientMode() {
        const nif = $("contractNif")?.value || "";
        const byNif = Services.isPersonalNif(nif);
        if (byNif !== null) return { person: byNif, reason: byNif ? "NIF de pessoa singular" : "NIF de empresa" };

        const name = String($("contractCompany")?.value || "").trim();
        if (name && root.CT?.isCompanyName?.(name)) return { person: false, reason: "nome de empresa" };

        const vision = Services.isVisionService(Conditions.get().defaultService);
        return vision
            ? { person: true, reason: "serviço Vision sem NIF de empresa" }
            : { person: false, reason: "sem NIF: por defeito, empresa", hint: "Sem NIF ainda: assume Empresa. Muda para Particular se for pessoa singular." };
    }

    // Is the client a person? (name = person's name, personal NIF, no manager,
    // the person is the TITULAR). Always true for the private templates.
    function isPerson(template = getTemplate()) {
        if (Services.getTemplate(template).private) return true;

        const type = getClientType();
        if (type !== "auto") return type === "particular";
        return autoClientMode().person;
    }

    // Input ids double as contractData keys.
    const CONTRACT_FIELDS = [
        "contractCompany",
        "contractNif",
        "contractContact",
        "contractPhone",
        "contractEmail",
        "contractStreet",
        "contractPostalCode",
        "contractLocality",
        "contractIban"
    ];

    // Certificate field -> contract input.
    const CERTIFICATE_TARGETS = {
        company: "contractCompany",
        nif: "contractNif",
        manager: "contractContact",
        street: "contractStreet",
        postalCode: "contractPostalCode",
        locality: "contractLocality"
    };

    // state: "info" | "success" | "warning" | "error"
    const setStatus = (message, state = "info") => root.CTUtils.showStatus($("contractStatus"), message, state);

    // Save and restore

    async function save() {
        const contractData = await root.CTStorage.getValue(KEYS.CONTRACT_DATA, {});

        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);

            if (!element) return;

            contractData[id] = normalizeField(id, element.value);

            // Leave the focused field alone, or the caret and trailing spaces would jump.
            if (document.activeElement !== element) element.value = contractData[id];
        });

        contractData.template = getTemplate();
        contractData.clientType = getClientType();
        // Resolved mode, read by sharing (recipient name, requested documents).
        contractData.clientMode = isPerson() ? "person" : "company";
        contractData.vehicles = Vehicles.serialize();
        contractData.conditions = Conditions.serialize();
        contractData.privateConditions = PrivateConditions.serialize();
        contractData.emergencyContacts = Emergency.serialize();

        await root.CTStorage.set({ [KEYS.CONTRACT_DATA]: contractData });
    }

    // Background save; errors only go to the console.
    function saveInBackground() {
        save().catch(error => console.error("[Cartrack] Failed to save the contract:", error));
    }

    async function restore() {
        const contractData = await root.CTStorage.getValue(KEYS.CONTRACT_DATA);

        if (!contractData) {
            Emergency.load([]);
            Conditions.load(null);
            PrivateConditions.load(null);
            Vehicles.load([]);
            return;
        }

        // Template first, the vehicle cards depend on it.
        const select = $("contractTemplate");
        if (select && Services.isTemplate(contractData.template)) select.value = contractData.template;

        // Contracts saved before 2.16.0 have no client type: auto.
        const clientType = $("contractClientType");
        if (clientType) clientType.value = CLIENT_TYPES.includes(contractData.clientType) ? contractData.clientType : "auto";

        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);

            if (element && contractData[id] !== undefined) {
                element.value = normalizeField(id, contractData[id]);
            }
        });

        Emergency.load(contractData.emergencyContacts);

        // Conditions first, the cards show the default service.
        Conditions.load(contractData.conditions);
        PrivateConditions.load(contractData.privateConditions);
        Vehicles.load(contractData.vehicles);

        // Prices of services picked on the cards (only known once they're loaded).
        Conditions.refreshPrices();
    }

    // Clears the form and the saved contract.
    async function clear() {
        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);
            if (element) element.value = "";
        });

        const clientType = $("contractClientType");
        if (clientType) clientType.value = "auto";

        Conditions.reset();
        PrivateConditions.reset();
        Emergency.clearAll();
        Vehicles.clearAll();

        await root.CTStorage.remove([KEYS.CONTRACT_DATA, KEYS.CONTRACT_LEAD_ID]);

        // The selected template is kept.
        await root.CTStorage.set({ [KEYS.CONTRACT_DATA]: { template: getTemplate() } });
    }

    // Current client field values, normalised (input id -> value).
    function getData() {
        return Object.fromEntries(CONTRACT_FIELDS.map(id => [id, normalizeField(id, $(id)?.value)]));
    }

    // Autofill

    // Fills fields from the certificate. Returns { applied, missingInputs }.
    async function applyCertificate(candidates) {
        let applied = 0;
        const missingInputs = [];

        Object.entries(CERTIFICATE_TARGETS).forEach(([key, id]) => {
            const candidate = candidates[key];
            if (!candidate?.value) return;

            const target = $(id);

            if (!target) {
                missingInputs.push(id);
                console.warn(`[Cartrack Contracts] Input not found: ${id}`);
                return;
            }

            target.value = root.CTCertificateParser.cleanText(candidate.value).toLocaleUpperCase("pt-PT");
            applied++;
        });

        await save();

        return { applied, missingInputs };
    }

    async function applyIban(iban) {
        const input = $("contractIban");
        if (!iban || !input) return false;

        input.value = toUpperText(iban);
        await save();

        return true;
    }

    // CRM data only fills empty fields; whatever is already there (typed or read
    // from a document) wins.
    // Returns { filled: [labels], different: [labels where the CRM differs] }.
    async function applyCrm(data) {
        const FIELDS = [
            ["contractCompany", toUpperText(normalizeCompanyName(data.company || "")), "nome"],
            ["contractNif", toUpperText(data.nif || ""), "NIF"],
            ["contractPhone", formatPhone(data.phone || ""), "telemóvel"],
            ["contractEmail", toUpperText(data.email || ""), "email"]
        ];
        const comparable = value => String(value || "").replace(/\s+/g, "").toUpperCase();
        const filled = [];
        const different = [];

        FIELDS.forEach(([id, value, label]) => {
            const field = $(id);
            if (!field || !value) return;

            if (!field.value.trim()) {
                field.value = value;
                filled.push(label);
            } else if (comparable(field.value) !== comparable(value)) {
                different.push(label);
            }
        });

        await save();
        return { filled, different };
    }

    // Events

    function init() {
        // Uppercase as you type, autosave.
        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);
            if (!element) return;

            element.addEventListener("input", () => {
                if (id === "contractPostalCode") maskPostalCode(element);
                else transformInputValue(element, toUpperLive);
                saveInBackground();
            });

            // On blur: "912345678" -> "912 345 678".
            if (PHONE_FIELDS.includes(id)) {
                element.addEventListener("change", () => {
                    element.value = formatPhone(element.value);
                    saveInBackground();
                });
            }
        });
    }

    root.CTContractForm = {
        init,
        save,
        saveInBackground,
        restore,
        clear,
        getData,
        applyCertificate,
        applyIban,
        applyCrm,
        getClientType,
        autoClientMode,
        isPerson,
        setStatus,
        getTemplate
    };

})(globalThis);
