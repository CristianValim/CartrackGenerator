/* ============================================================
   CARTRACK — CONTRATOS / CATÁLOGO DO CONTRATO

   Dados de negócio dos contratos:
   - modelos de contrato (Empresa/Frota, Carwatch, Mota);
   - Frota: serviços por viatura e preço mensal base (CN5,
     CTG3 + CAN e Vision: Road Vision, Dual Vision, Dual Vision AI),
     opções do Vision (instalação, câmaras extra, sensor de porta),
     serviços adicionais (DID, Tacógrafo, Imobilização, Trackfuel, Outro),
     períodos de fidelização e tipologias de viatura;
   - Carwatch: planos Quick Base/Silver/Gold e preços;
   - Mota: opções de fidelização e tipo de instalação.

   Para acrescentar um serviço ou alterar um preço base, é aqui.

   Global exposto: CTContractServices
   ============================================================ */

(function (root) {
    "use strict";

    // can: true -> assinala a coluna CAN da viatura e escreve OFERTA em "Canbus".
    // vision: true -> serviço Vision (câmara): tem custo de instalação por viatura
    //                 (VISION.installation) e os valores vão para os Comentários do PDF.
    // visionExtras: true -> aceita câmaras extra e sensor de porta (só Dual Vision AI).
    // Preços Vision partilhados com as propostas (js/core/catalog.js).
    const CATALOG = root.CTCatalog.VISION;
    const visionService = (id, key, extra = {}) => ({
        id,
        label: CATALOG.services[key].short,
        price: CATALOG.services[key].monthly,
        can: false,
        vision: true,
        ...extra
    });

    const SERVICES = {
        cn5: { id: "cn5", label: "CN5", price: "9,00", can: false },
        ctg3can: { id: "ctg3can", label: "CTG3 + CAN", price: "11,00", can: true },
        roadvision: visionService("roadvision", "road"),
        dualvision: visionService("dualvision", "dual"),
        dualvisionai: visionService("dualvisionai", "dualai", { visionExtras: true })
    };

    const SERVICE_ORDER = ["cn5", "ctg3can", "roadvision", "dualvision", "dualvisionai"];
    const DEFAULT_SERVICE = "cn5";

    /*
     * Valores base do Vision (editáveis no painel, guardados em conditions.vision):
     * installation: instalação de cada viatura com um serviço Vision;
     * câmara extra (máx. 2 por viatura, só Dual Vision AI): mensalidade + instalação, cada;
     * sensor de porta (só Dual Vision AI): mensalidade.
     */
    const VISION = {
        installation: CATALOG.installation,
        cameraMonthly: CATALOG.extraCamera.monthly,
        cameraInstallation: CATALOG.extraCamera.installation,
        doorSensorMonthly: CATALOG.doorSensor.monthly,
        maxCameras: CATALOG.extraCamera.max
    };

    /** Estado inicial do Vision: preços base e opções por defeito do Dual Vision AI. */
    const defaultVision = () => ({
        installation: VISION.installation,
        cameraMonthly: VISION.cameraMonthly,
        cameraInstallation: VISION.cameraInstallation,
        doorSensorMonthly: VISION.doorSensorMonthly,
        cameras: "0",          // câmaras extra por viatura Dual Vision AI ("0" a "2")
        doorSensor: false,     // sensor de porta nas viaturas Dual Vision AI
        // Outros (Dual Vision AI): ex.: suporte feito sob medida para as câmaras extra.
        // Custo de instalação por câmara extra (per: "camera") ou por viatura (per: "vehicle").
        other: defaultVisionOther()
    });

    const defaultVisionOther = () => ({ enabled: false, description: "", price: "", per: "camera" });

    /** Custo de instalação do "Outros" do Dual Vision AI numa viatura com N câmaras extra. */
    function visionOtherCost(other, cameras) {
        if (!other?.enabled) return 0;
        const price = parsePrice(other.price) || 0;
        return other.per === "vehicle" ? price : price * (Number(cameras) || 0);
    }

    const isVisionService = id => Boolean(SERVICES[id]?.vision);
    const allowsVisionExtras = id => Boolean(SERVICES[id]?.visionExtras);

    /** 0 -> "Sem câmaras extra"; 1 -> "1 câmara extra"; 2 -> "2 câmaras extra". */
    const camerasLabel = n =>
        Number(n) === 0 ? "Sem câmaras extra" : `${n} câmara${Number(n) > 1 ? "s" : ""} extra`;

    /*
     * Serviços adicionais do contrato (aplicam-se a todas as viaturas).
     * billing: "mensal"     -> valor mensal por viatura
     *          "instalacao" -> custo de instalação por viatura, sem mensalidade
     *          "escolha"    -> o utilizador escolhe mensal ou instalação (Outro)
     * requiresCan: o adicional só é possível com CTG3 + CAN.
     * vehicleLabel: texto na coluna "Outros" dos periféricos de cada viatura.
     * Um valor de 0,00 é escrito no contrato como OFERTA.
     */
    const EXTRAS = {
        did: { id: "did", label: "DID — Identificação de condutor", short: "DID", billing: "mensal", price: "0,00", requiresCan: true },
        tacografo: { id: "tacografo", label: "Tacógrafo", short: "TACÓGRAFO", vehicleLabel: "TACÓGRAFO", billing: "mensal", price: "3,00", requiresCan: true },
        imobilizacao: { id: "imobilizacao", label: "Imobilização remota", short: "IMOB. REMOTA", vehicleLabel: "IMOB. REMOTA", billing: "instalacao", price: "100,00", requiresCan: false },
        // Só funciona com Driver ID: ativá-la ativa o DID (e, por isso, exige CTG3 + CAN).
        inibicao: { id: "inibicao", label: "Inibição de arranque", short: "INIB. ARRANQUE", vehicleLabel: "INIB. ARRANQUE", billing: "instalacao", price: "100,00", requiresCan: true, requires: "did", note: "Requer DID (Driver ID): é ativado automaticamente." },
        // Monitorização da abertura da tampa do depósito: mensalidade + equipamento por viatura.
        trackfuel: { id: "trackfuel", label: "Trackfuel", short: "TRACKFUEL", vehicleLabel: "TRACKFUEL", billing: "trackfuel", price: root.CTCatalog.TRACKFUEL.monthly, requiresCan: true },
        outro: { id: "outro", label: "Outro", short: "", billing: "escolha", price: "", requiresCan: true }
    };

    const EXTRA_ORDER = ["did", "tacografo", "imobilizacao", "inibicao", "trackfuel", "outro"];

    // Trackfuel: peças por viatura (preços em js/core/catalog.js, iguais aos das propostas).
    const TRACKFUEL_MAX = {
        caps: root.CTCatalog.TRACKFUEL.maxPerVehicle,
        adapters: root.CTCatalog.TRACKFUEL.maxPerVehicle
    };

    /**
     * Equipamento Trackfuel por viatura: { parts: [{ name, qty, unit }], total }.
     * Tampa, recetor e botão obrigatórios; sirene opcional; adaptador só nos Scania.
     */
    function trackfuelEquipment(extra) {
        const { items } = root.CTCatalog.TRACKFUEL;
        const count = (value, min, max) => Math.min(max, Math.max(min, Number.parseInt(value, 10) || 0));

        const parts = [
            { name: items.cap.name, qty: count(extra?.caps, 1, TRACKFUEL_MAX.caps), unit: items.cap.unit },
            { name: items.receiver.name, qty: 1, unit: items.receiver.unit },
            { name: items.button.name, qty: 1, unit: items.button.unit },
            { name: "Sirene de segurança", qty: extra?.siren ? 1 : 0, unit: items.siren.unit },
            { name: items.adapter.name, qty: count(extra?.adapters, 0, TRACKFUEL_MAX.adapters), unit: items.adapter.unit }
        ].filter(part => part.qty > 0);

        const total = parts.reduce((sum, part) => sum + part.qty * parsePrice(part.unit), 0);
        return { parts, total: Math.round(total * 100) / 100 };
    }

    /** Estado inicial dos adicionais (todos desligados, preços base). */
    const defaultExtras = () => ({
        did: { enabled: false, price: EXTRAS.did.price },
        tacografo: { enabled: false, price: EXTRAS.tacografo.price },
        imobilizacao: { enabled: false, price: EXTRAS.imobilizacao.price },
        inibicao: { enabled: false, price: EXTRAS.inibicao.price },
        trackfuel: { enabled: false, price: EXTRAS.trackfuel.price, caps: "1", siren: false, adapters: "0" },
        outro: { enabled: false, name: "", price: "", billing: "mensal" }
    });

    /** Adicionais ativos que exigem CTG3 + CAN (para avisos e bloqueios). */
    const canRequiredBy = extras =>
        EXTRA_ORDER.filter(id => EXTRAS[id].requiresCan && extras?.[id]?.enabled);

    /** Primeiro serviço com CAN (para onde se muda automaticamente). */
    const canService = () => SERVICE_ORDER.find(id => SERVICES[id].can);

    const TERMS = ["24", "36"];
    const DEFAULT_TERM = "36";

    // Tipologias (a chave é usada no registo do PDF para escolher a caixa).
    const VEHICLE_TYPES = [
        { id: "ligeiro-merc", group: "Ligeiro", label: "Mercadorias" },
        { id: "ligeiro-pass", group: "Ligeiro", label: "Passageiros" },
        { id: "pesado-merc", group: "Pesado", label: "Mercadorias" },
        { id: "pesado-pass", group: "Pesado", label: "Passageiros" },
        { id: "outros", group: "Outros", label: "Outros" }
    ];

    const getService = id => SERVICES[id] || SERVICES[DEFAULT_SERVICE];
    const isService = id => Boolean(SERVICES[id]);
    const isVehicleType = id => VEHICLE_TYPES.some(type => type.id === id);

    /** "11" / "11.5" / "11,50 €" -> 11.5 (ou NaN). */
    function parsePrice(value) {
        const text = String(value ?? "").replace(/[€\s]/g, "");
        if (!text) return NaN;

        // 1.234,56 -> 1234.56 ; 11,5 -> 11.5 ; 11.5 -> 11.5
        const normalized = text.includes(",")
            ? text.replace(/\./g, "").replace(",", ".")
            : text;

        return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
    }

    /** 11.5 -> "11,50" (ou "" se inválido). */
    function formatPrice(value) {
        const number = typeof value === "number" ? value : parsePrice(value);
        if (!Number.isFinite(number)) return "";

        let [int, dec] = number.toFixed(2).split(".");
        int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

        return `${int},${dec}`;
    }

    /**
     * NIF de pessoa singular? 1, 2, 3 e 45 = pessoa singular; 5, 6, 7, 8 e 9 =
     * empresa / outras entidades. Sem NIF completo: null (não se sabe).
     */
    function isPersonalNif(value) {
        const digits = String(value || "").replace(/\D/g, "");
        if (digits.length !== 9) return null;
        return /^[123]/.test(digits) || digits.startsWith("45");
    }

    /** Preços base de todos os serviços. */
    const basePrices = () =>
        Object.fromEntries(SERVICE_ORDER.map(id => [id, SERVICES[id].price]));

    /* ------------------------------------------------------------
       MODELOS DE CONTRATO
       private: contrato de particular (cliente = pessoa, sem gerente;
                o titular é o 1.º contacto de emergência).
       vehicleNoun: nome de cada cartão ("Viatura 1", "Mota 1").
       hasColor / hasTypology: campos mostrados no cartão da viatura.
       ------------------------------------------------------------ */

    const TEMPLATES = {
        fleet: { id: "fleet", label: "Empresa / Frota", private: false, vehicleNoun: "Viatura", hasColor: true, hasTypology: true },
        carwatch: { id: "carwatch", label: "Particular — Carro (Carwatch)", private: true, vehicleNoun: "Viatura", hasColor: true, hasTypology: false },
        mota: { id: "mota", label: "Particular — Mota", private: true, vehicleNoun: "Mota", hasColor: false, hasTypology: false }
    };

    const DEFAULT_TEMPLATE = "fleet";
    const getTemplate = id => TEMPLATES[id] || TEMPLATES[DEFAULT_TEMPLATE];
    const isTemplate = id => Boolean(TEMPLATES[id]);

    /* ------------------------------------------------------------
       CARWATCH (particulares — carros)
       Preços FIXOS sem IVA, como no modelo PDF (não se alteram no painel):
       m36 = mensalidade com 36 meses de fidelização;
       i12 / m12 = instalação e mensalidade com 12 meses.
       ------------------------------------------------------------ */

    const CARWATCH_PLANS = {
        base: { id: "base", label: "Quick Base", features: "GPS, app, recuperação em caso de furto, apoio 24/7", prices: { m36: "8,50", i12: "79,90", m12: "6,00" } },
        silver: { id: "silver", label: "Quick Silver", features: "Base + botão de pânico e Carwatch", prices: { m36: "10,50", i12: "79,90", m12: "8,00" } },
        gold: { id: "gold", label: "Quick Gold", features: "Silver + imobilização remota", prices: { m36: "12,50", i12: "109,90", m12: "9,00" } }
    };

    const CARWATCH_PLAN_ORDER = ["base", "silver", "gold"];

    const CARWATCH_PRICE_KEYS = [
        { id: "m36", label: "36 meses · mensalidade", short: "36 m\n/ mês" },
        { id: "i12", label: "12 meses · instalação", short: "12 m\ninstal." },
        { id: "m12", label: "12 meses · mensalidade", short: "12 m\n/ mês" }
    ];

    const CARWATCH_TERMS = {
        "36": { id: "36", label: "36 meses — sem custo de instalação" },
        "12": { id: "12", label: "12 meses — com instalação" }
    };

    const CARWATCH_TERM_ORDER = ["36", "12"];

    const carwatchDefaults = () => ({
        plan: "base",
        term: "36",
        prices: Object.fromEntries(CARWATCH_PLAN_ORDER.map(id => [id, { ...CARWATCH_PLANS[id].prices }]))
    });

    /* ------------------------------------------------------------
       MOTA (particulares — motociclos)
       As 4 opções estão impressas no modelo PDF (não são editáveis):
       escolher uma assinala as 3 caixas dessa coluna.
       ------------------------------------------------------------ */

    const MOTA_OPTIONS = {
        "12": { id: "12", term: "12", installation: "80,00", monthly: "13,00" },
        "24": { id: "24", term: "24", installation: "80,00", monthly: "11,00" },
        "36": { id: "36", term: "36", installation: "80,00", monthly: "8,00" },
        "36-sem-instalacao": { id: "36-sem-instalacao", term: "36", installation: "0,00", monthly: "11,00" }
    };

    const MOTA_OPTION_ORDER = ["12", "24", "36", "36-sem-instalacao"];

    const motaOptionLabel = id => {
        const option = MOTA_OPTIONS[id];
        const installation = parsePrice(option.installation) === 0 ? "sem instalação" : `instalação ${option.installation} €`;
        return `${option.term} meses — ${option.monthly} €/mês, ${installation} (+ IVA)`;
    };

    const MOTA_BATTERY = {
        com: { id: "com", label: "Com ligação direta na bateria (SL4)", hint: "A bateria do equipamento está sempre carregada; risco de descarga da bateria da mota em paragens prolongadas." },
        sem: { id: "sem", label: "Sem ligação direta na bateria (SL3)", hint: "O equipamento só carrega com a ignição ligada; risco de descarga da bateria do equipamento após paragem." }
    };

    const motaDefaults = () => ({
        option: "36-sem-instalacao",
        battery: "com",
        alerts: "24h",          // "24h" | "horario"
        alertStart: "",         // "HH:MM"
        alertEnd: ""
    });

    root.CTContractServices = {
        SERVICES,
        SERVICE_ORDER,
        DEFAULT_SERVICE,
        TERMS,
        DEFAULT_TERM,
        VEHICLE_TYPES,
        getService,
        isService,
        isVehicleType,
        parsePrice,
        formatPrice,
        isPersonalNif,
        basePrices,
        EXTRAS,
        EXTRA_ORDER,
        defaultExtras,
        canRequiredBy,
        canService,
        TRACKFUEL_MAX,
        trackfuelEquipment,

        VISION,
        defaultVision,
        defaultVisionOther,
        visionOtherCost,
        isVisionService,
        allowsVisionExtras,
        camerasLabel,

        TEMPLATES,
        DEFAULT_TEMPLATE,
        getTemplate,
        isTemplate,

        CARWATCH_PLANS,
        CARWATCH_PLAN_ORDER,
        CARWATCH_PRICE_KEYS,
        CARWATCH_TERMS,
        CARWATCH_TERM_ORDER,
        carwatchDefaults,

        MOTA_OPTIONS,
        MOTA_OPTION_ORDER,
        MOTA_BATTERY,
        motaOptionLabel,
        motaDefaults
    };

})(globalThis);
