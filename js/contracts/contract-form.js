/* ============================================================
   CARTRACK — CONTRATOS / DADOS DO CLIENTE E PERSISTÊNCIA

   - Campos do cliente (empresa, gerente, contactos, morada, IBAN),
     sempre normalizados para MAIÚSCULAS.
   - Gravação/recuperação em chrome.storage.local -> contractData
     (inclui contractData.template, o modelo escolhido,
     contractData.vehicles, de contract-vehicles.js,
     contractData.conditions, de contract-conditions.js,
     contractData.privateConditions, de contract-private-conditions.js,
     e contractData.emergencyContacts, de contract-emergency.js).
   - Preenchimento a partir da Certidão Permanente, do IBAN e do CRM.

   Depende de: CTUtils, CTFormat, CTStorage, CTContractVehicles,
               CTContractConditions, CTContractPrivateConditions,
               CTContractEmergency, CTContractServices,
               CTCertificateParser (cleanText)
   Global exposto: CTContractForm
   ============================================================ */

(function (root) {
    "use strict";

    const { $, transformInputValue } = root.CTUtils;
    const { toUpperText, toUpperLive, normalizeCompanyName, formatPhone } = root.CTFormat;

    // Campos de telefone: formato "123 456 789".
    const PHONE_FIELDS = ["contractPhone"];

    const normalizeField = (id, value) =>
        PHONE_FIELDS.includes(id) ? formatPhone(toUpperText(value)) : toUpperText(value);
    const { KEYS } = root.CTStorage;
    const Vehicles = root.CTContractVehicles;
    const Conditions = root.CTContractConditions;
    const Emergency = root.CTContractEmergency;
    const PrivateConditions = root.CTContractPrivateConditions;
    const Services = root.CTContractServices;

    /** Modelo escolhido ("fleet", "carwatch" ou "mota"). */
    const getTemplate = () => {
        const value = $("contractTemplate")?.value;
        return Services.isTemplate(value) ? value : Services.DEFAULT_TEMPLATE;
    };

    /* ------------------------------------------------------------
       TIPO DE CLIENTE (Empresa / Frota)
       O contrato Empresa / Frota também serve particulares (ex.:
       instalação Vision). contractData.clientType:
       "auto" | "empresa" | "particular". Em "auto" decide-se:
       1. pelo NIF (1, 2, 3, 45 = pessoa singular; 5–9 = empresa);
       2. sem NIF, pelo nome (Lda, S.A., Unipessoal… = empresa);
       3. de resto, particular só com um serviço Vision no contrato.
       ------------------------------------------------------------ */

    const CLIENT_TYPES = ["auto", "empresa", "particular"];

    const getClientType = () => {
        const value = $("contractClientType")?.value;
        return CLIENT_TYPES.includes(value) ? value : "auto";
    };

    /** Porquê do modo automático (para a nota por baixo do seletor). */
    function autoClientMode() {
        const nif = $("contractNif")?.value || "";
        const byNif = Services.isPersonalNif(nif);
        if (byNif !== null) return { person: byNif, reason: byNif ? "NIF de pessoa singular" : "NIF de empresa" };

        const name = String($("contractCompany")?.value || "").trim();
        if (name && root.CT?.isCompanyName?.(name)) return { person: false, reason: "nome de empresa" };

        const vision = Services.isVisionService(Conditions.get().defaultService);
        return vision
            ? { person: true, reason: "serviço Vision sem NIF de empresa" }
            : { person: false, reason: "sem NIF: por defeito, empresa" };
    }

    /**
     * O cliente é uma pessoa (nome = nome da pessoa, NIF pessoal, sem gerente:
     * a própria pessoa é o TITULAR)? Sempre nos modelos de particulares.
     */
    function isPerson(template = getTemplate()) {
        if (Services.getTemplate(template).private) return true;

        const type = getClientType();
        if (type !== "auto") return type === "particular";
        return autoClientMode().person;
    }

    // IDs dos inputs = chaves em contractData.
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

    // Campo da Certidão Permanente -> input do contrato.
    const CERTIFICATE_TARGETS = {
        company: "contractCompany",
        nif: "contractNif",
        manager: "contractContact",
        street: "contractStreet",
        postalCode: "contractPostalCode",
        locality: "contractLocality"
    };

    /** state: "info" | "success" | "warning" | "error". */
    const setStatus = (message, state = "info") => root.CTUtils.showStatus($("contractStatus"), message, state);

    /* ------------------------------------------------------------
       GRAVAÇÃO E RECUPERAÇÃO
       ------------------------------------------------------------ */

    async function save() {
        const contractData = await root.CTStorage.getValue(KEYS.CONTRACT_DATA, {});

        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);

            if (!element) return;

            contractData[id] = normalizeField(id, element.value);

            // Não mexe no campo que está a ser editado (manteria o cursor
            // e os espaços finais enquanto se escreve).
            if (document.activeElement !== element) element.value = contractData[id];
        });

        contractData.template = getTemplate();
        contractData.clientType = getClientType();
        // Modo resolvido (lido pela partilha: nome do destinatário, documentos pedidos).
        contractData.clientMode = isPerson() ? "person" : "company";
        contractData.vehicles = Vehicles.serialize();
        contractData.conditions = Conditions.serialize();
        contractData.privateConditions = PrivateConditions.serialize();
        contractData.emergencyContacts = Emergency.serialize();

        await root.CTStorage.set({ [KEYS.CONTRACT_DATA]: contractData });
    }

    /** Gravação em segundo plano (erros só na consola). */
    function saveInBackground() {
        save().catch(error => console.error("[Cartrack] Erro ao guardar o contrato:", error));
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

        // O modelo primeiro: os cartões das viaturas dependem dele.
        const select = $("contractTemplate");
        if (select && Services.isTemplate(contractData.template)) select.value = contractData.template;

        // Contratos anteriores à 2.16.0 não têm o tipo de cliente: automático.
        const clientType = $("contractClientType");
        if (clientType) clientType.value = CLIENT_TYPES.includes(contractData.clientType) ? contractData.clientType : "auto";

        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);

            if (element && contractData[id] !== undefined) {
                element.value = normalizeField(id, contractData[id]);
            }
        });

        Emergency.load(contractData.emergencyContacts);

        // As condições primeiro: os cartões mostram o serviço por defeito.
        Conditions.load(contractData.conditions);
        PrivateConditions.load(contractData.privateConditions);
        Vehicles.load(contractData.vehicles);

        // Preços dos serviços escolhidos nas viaturas (só conhecidos depois de as carregar).
        Conditions.refreshPrices();
    }

    /** Limpa o formulário e os dados guardados do contrato. */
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

        // O modelo escolhido mantém-se.
        await root.CTStorage.set({ [KEYS.CONTRACT_DATA]: { template: getTemplate() } });
    }

    /** Valores atuais dos campos do cliente, já normalizados (id do input -> valor). */
    function getData() {
        return Object.fromEntries(CONTRACT_FIELDS.map(id => [id, normalizeField(id, $(id)?.value)]));
    }

    /* ------------------------------------------------------------
       PREENCHIMENTO AUTOMÁTICO
       ------------------------------------------------------------ */

    /** Preenche os campos com os dados da Certidão. Devolve { applied, missingInputs }. */
    async function applyCertificate(candidates) {
        let applied = 0;
        const missingInputs = [];

        Object.entries(CERTIFICATE_TARGETS).forEach(([key, id]) => {
            const candidate = candidates[key];
            if (!candidate?.value) return;

            const target = $(id);

            if (!target) {
                missingInputs.push(id);
                console.warn(`[Cartrack Contratos] Input não encontrado: ${id}`);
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

    /**
     * Dados do CRM: empresa, NIF, telefone e e-mail.
     * O gerente não é substituído (vem da Certidão Permanente).
     */
    /**
     * Dados do CRM: só preenche os campos vazios. O que já está no contrato
     * (escrito à mão ou lido dos documentos) nunca é substituído.
     * Devolve { filled: [rótulos], different: [rótulos com valor diferente no CRM] }.
     */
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

    /* ------------------------------------------------------------
       EVENTOS
       ------------------------------------------------------------ */

    function init() {
        // Maiúsculas enquanto se escreve e gravação automática.
        CONTRACT_FIELDS.forEach(id => {
            const element = $(id);
            if (!element) return;

            element.addEventListener("input", () => {
                transformInputValue(element, toUpperLive);
                saveInBackground();
            });

            // Ao sair do campo de telefone: "912345678" -> "912 345 678".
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
