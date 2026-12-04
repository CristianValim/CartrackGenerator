/*
 * Contract business data:
 *  - contract templates (Empresa/Frota, Carwatch, Mota);
 *  - fleet: per-vehicle services and base monthly price (CN5, CTG3 + CAN,
 *    Road Vision, Dual Vision, Dual Vision AI), Vision options (installation,
 *    extra cameras, door sensor), add-ons (DID, tachograph, immobilisation,
 *    Trackfuel, other), terms and vehicle types;
 *  - Carwatch plans (Quick Base / Silver / Gold) and prices;
 *  - Mota term and installation options.
 * New services and base price changes go here.
 */

(function (root) {
    "use strict";

    // can:          ticks the vehicle's CAN column and prints OFERTA under "Canbus".
    // vision:       camera service; has a per-vehicle installation cost
    //               (VISION.installation) and its values go to the PDF comments.
    // visionExtras: accepts extra cameras and a door sensor (Dual Vision AI only).
    // Vision prices are shared with proposals (js/core/catalog.js).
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

    // Vision base values (editable in the panel, saved in conditions.vision):
    // installation per vehicle; extra camera (max 2 per vehicle, Dual Vision AI
    // only) monthly + installation each; door sensor (Dual Vision AI) monthly.
    const VISION = {
        installation: CATALOG.installation,
        cameraMonthly: CATALOG.extraCamera.monthly,
        cameraInstallation: CATALOG.extraCamera.installation,
        doorSensorMonthly: CATALOG.doorSensor.monthly,
        maxCameras: CATALOG.extraCamera.max
    };

    // Default Vision state: base prices and Dual Vision AI defaults.
    const defaultVision = () => ({
        installation: VISION.installation,
        cameraMonthly: VISION.cameraMonthly,
        cameraInstallation: VISION.cameraInstallation,
        doorSensorMonthly: VISION.doorSensorMonthly,
        cameras: "0",          // extra cameras per Dual Vision AI vehicle ("0" to "2")
        doorSensor: false,     // door sensor on Dual Vision AI vehicles
        // "Outros" (Dual Vision AI), e.g. custom brackets for the extra cameras.
        // Installation cost per extra camera (per: "camera") or per vehicle (per: "vehicle").
        other: defaultVisionOther()
    });

    const defaultVisionOther = () => ({ enabled: false, description: "", price: "", per: "camera" });

    // "Outros" installation cost for a vehicle with N extra cameras.
    function visionOtherCost(other, cameras) {
        if (!other?.enabled) return 0;
        const price = parsePrice(other.price) || 0;
        return other.per === "vehicle" ? price : price * (Number(cameras) || 0);
    }

    const isVisionService = id => Boolean(SERVICES[id]?.vision);
    const allowsVisionExtras = id => Boolean(SERVICES[id]?.visionExtras);

    // 0 -> "Sem câmaras extra", 1 -> "1 câmara extra", 2 -> "2 câmaras extra"
    const camerasLabel = n =>
        Number(n) === 0 ? "Sem câmaras extra" : `${n} câmara${Number(n) > 1 ? "s" : ""} extra`;

    /*
     * Contract add-ons (apply to every vehicle).
     *   billing: "mensal"     monthly per vehicle
     *            "instalacao" one-off installation per vehicle
     *            "escolha"    user picks monthly or installation ("Outro")
     *   requiresCan:  only possible with CTG3 + CAN
     *   vehicleLabel: text in each vehicle's "Outros" peripherals column
     * A 0,00 value is printed as OFERTA.
     */
    const EXTRAS = {
        did: { id: "did", label: "DID — Identificação de condutor", short: "DID", billing: "mensal", price: "0,00", requiresCan: true },
        tacografo: { id: "tacografo", label: "Tacógrafo", short: "TACÓGRAFO", vehicleLabel: "TACÓGRAFO", billing: "mensal", price: "3,00", requiresCan: true },
        imobilizacao: { id: "imobilizacao", label: "Imobilização remota", short: "IMOB. REMOTA", vehicleLabel: "IMOB. REMOTA", billing: "instalacao", price: "100,00", requiresCan: false },
        // Only works with Driver ID: turning it on turns DID on (and so needs CTG3 + CAN).
        inibicao: { id: "inibicao", label: "Inibição de arranque", short: "INIB. ARRANQUE", vehicleLabel: "INIB. ARRANQUE", billing: "instalacao", price: "100,00", requiresCan: true, requires: "did", note: "Requer DID (Driver ID): é ativado automaticamente." },
        // Tank cap opening monitor: monthly fee + equipment per vehicle.
        trackfuel: { id: "trackfuel", label: "Trackfuel", short: "TRACKFUEL", vehicleLabel: "TRACKFUEL", billing: "trackfuel", price: root.CTCatalog.TRACKFUEL.monthly, requiresCan: true },
        outro: { id: "outro", label: "Outro", short: "", billing: "escolha", price: "", requiresCan: true }
    };

    const EXTRA_ORDER = ["did", "tacografo", "imobilizacao", "inibicao", "trackfuel", "outro"];

    // Trackfuel parts per vehicle (prices in js/core/catalog.js, same as proposals).
    const TRACKFUEL_MAX = {
        caps: root.CTCatalog.TRACKFUEL.maxPerVehicle,
        adapters: root.CTCatalog.TRACKFUEL.maxPerVehicle
    };

    // Trackfuel equipment per vehicle: { parts: [{ name, qty, unit }], total }.
    // Cap, receiver and button are mandatory; siren optional; adapter on Scania only.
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

    // Default add-ons: all off, base prices.
    const defaultExtras = () => ({
        did: { enabled: false, price: EXTRAS.did.price },
        tacografo: { enabled: false, price: EXTRAS.tacografo.price },
        imobilizacao: { enabled: false, price: EXTRAS.imobilizacao.price },
        inibicao: { enabled: false, price: EXTRAS.inibicao.price },
        trackfuel: { enabled: false, price: EXTRAS.trackfuel.price, caps: "1", siren: false, adapters: "0" },
        outro: { enabled: false, name: "", price: "", billing: "mensal" }
    });

    // Active add-ons that need CTG3 + CAN (for warnings and locks).
    const canRequiredBy = extras =>
        EXTRA_ORDER.filter(id => EXTRAS[id].requiresCan && extras?.[id]?.enabled);

    // First CAN service (what we switch to automatically).
    const canService = () => SERVICE_ORDER.find(id => SERVICES[id].can);

    const TERMS = ["24", "36"];
    const DEFAULT_TERM = "36";

    // Vehicle types (the key picks the PDF checkbox).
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

    // "11" / "11.5" / "11,50 €" -> 11.5 (NaN if invalid)
    function parsePrice(value) {
        const text = String(value ?? "").replace(/[€\s]/g, "");
        if (!text) return NaN;

        // 1.234,56 -> 1234.56 ; 11,5 -> 11.5 ; 11.5 -> 11.5
        const normalized = text.includes(",")
            ? text.replace(/\./g, "").replace(",", ".")
            : text;

        return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
    }

    // 11.5 -> "11,50" ("" if invalid)
    function formatPrice(value) {
        const number = typeof value === "number" ? value : parsePrice(value);
        if (!Number.isFinite(number)) return "";

        let [int, dec] = number.toFixed(2).split(".");
        int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

        return `${int},${dec}`;
    }

    // Personal NIF? 1, 2, 3 and 45 = individual; 5, 6, 7, 8, 9 = company or
    // other entity. null when the NIF isn't complete.
    function isPersonalNif(value) {
        const digits = String(value || "").replace(/\D/g, "");
        if (digits.length !== 9) return null;
        return /^[123]/.test(digits) || digits.startsWith("45");
    }

    const basePrices = () =>
        Object.fromEntries(SERVICE_ORDER.map(id => [id, SERVICES[id].price]));

    /*
     * Contract templates
     *   private:     private client contract (client is a person, no manager,
     *                the holder is the first emergency contact)
     *   vehicleNoun: card title ("Viatura 1", "Mota 1")
     *   hasColor / hasTypology: which fields the vehicle card shows
     */

    const TEMPLATES = {
        fleet: { id: "fleet", label: "Empresa / Frota", private: false, vehicleNoun: "Viatura", hasColor: true, hasTypology: true },
        carwatch: { id: "carwatch", label: "Particular — Carro (Carwatch)", private: true, vehicleNoun: "Viatura", hasColor: true, hasTypology: false },
        mota: { id: "mota", label: "Particular — Mota", private: true, vehicleNoun: "Mota", hasColor: false, hasTypology: false }
    };

    const DEFAULT_TEMPLATE = "fleet";
    const getTemplate = id => TEMPLATES[id] || TEMPLATES[DEFAULT_TEMPLATE];
    const isTemplate = id => Boolean(TEMPLATES[id]);

    // Carwatch (private, cars). Fixed prices without VAT, as printed on the PDF
    // template: m36 = monthly on a 36-month term, i12 / m12 = installation and
    // monthly on 12 months.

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

    // Mota (private, motorbikes). The 4 options are printed on the PDF; picking
    // one ticks the 3 boxes in that column.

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
