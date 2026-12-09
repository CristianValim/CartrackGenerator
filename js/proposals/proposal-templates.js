// Proposal data: available templates with their Word file and labels,
// default services and prices per template, picker order and ready-made
// services. Change default prices/services here; the .docx files are in
// templates/proposals/.

(function (root) {
    "use strict";

    // Vision prices shared with contracts (js/core/catalog.js).
    const { VISION, euro } = root.CTCatalog;
    const visionLine = key => S(
        VISION.services[key].name,
        euro(VISION.services[key].monthly),
        euro(VISION.installation)
    );

    const TEMPLATE_DIR = "templates/proposals/";

    const S = (description, monthly, unit, bullets = []) => ({
        description,
        monthly,
        unit,
        bullets: [...bullets]
    });

    const B = {
        install: () => S("Instalação", "N.A", "OFERTA"),
        base: () => S("Sistema Base – Localização", "9,00 €", "N.A"),
        can: () => S("Ligação CAN-BUS – Controlo de abastecimentos", "2,00 €", "N.A"),
        // Base + CAN-BUS as one row, whenever a service needs CAN-BUS.
        baseCan: () => S("Serviço Base + Ligação CAN-BUS – Localização + Controlo de Combustível", "11,00 €", "N.A"),
        reminders: () => S("Lembretes – Gestão de obrigações", "OFERTA", "N.A"),
        training: () => S("Formação da Plataforma", "OFERTA", "N.A")
    };

    // Column labels on fleet templates.
    const VEHICLE_LABELS = {
        count: "Quantidade de viaturas",
        monthly: "Mensal / viatura",
        unit: "Preço unidade"
    };

    const VISION_LABELS = {
        count: "Quantidade de viaturas",
        monthly: "Subscrição mensal",
        unit: "Instalação"
    };

    // Company add-ons (also used for the message template samples, SAMPLE_SERVICES).
    const ADDON_LINES = {
        can: () => B.can(),
        tacografo: () => S("Ligação ao tacógrafo", "3,00 €", "N.A", [
            "Análise em tempo real dos tempos de condução, descanso e trabalho",
            "Descarga remota dos dados do tacógrafo e cartão de motorista"
        ]),
        horas: () => S("Ligação ao contador de horas", "0,00 €", "N.A"),
        bateria: () => S("Alerta de roubo de bateria ou baixa voltagem 24/h", "0,00 €", "100,00 €*", [
            "**Para não haver acréscimo de custo de instalação, o cliente deve garantir a passagem de um cabo ligado diretamente ao borne positivo e outro ao negativo da bateria, permitindo-nos efetuar um contorno ao corta-corrente da máquina e ter alertas de roubo de baterias corretos."
        ]),
        // Trackfuel (tank cap opening monitor): one row per part, delete the ones you
        // don't need. The 2,00 € monthly fee covers all of Trackfuel, so in Word the
        // "Mensal" cell of these rows is merged into one value.
        trackfuel: () => {
            const { items, monthly } = root.CTCatalog.TRACKFUEL;
            const part = item => S(`Trackfuel – ${item.name}`, euro(monthly), euro(item.unit));
            return [
                part(items.cap),
                part(items.receiver),
                part(items.button),
                part(items.siren),
                part(items.adapter)
            ];
        }
    };

    /*
     * Templates
     *   base:          Word file (in TEMPLATE_DIR)
     *   kind "vision": Vision cover (company/private)
     *   tvde:          always a private client cover
     *
     * Companies have a single template. A proposal starts with location only
     * (Sistema Base) and everything else is an add-on: CAN-BUS, tachograph,
     * hour meter, battery theft, Driver ID, immobilisation, inhibition,
     * Trackfuel. Without the CAN-BUS row the Word output drops the ECU section
     * (what used to be the "CN5" template).
     */

    const TEMPLATES = {
        standard: {
            label: "Empresas – Gestão de frota",
            base: "template.docx",
            labels: VEHICLE_LABELS,
            defaults: () => [B.install(), B.base(), B.reminders(), B.training()]
        },

        vision: {
            label: "Vision",
            kind: "vision",
            base: "template-vision.docx",
            labels: VISION_LABELS,
            defaults: () => [
                S("Serviço Base – Localização", "OFERTA", "N.A"),
                visionLine("road"),
                visionLine("dual"),
                visionLine("dualai")
            ]
        },

        tvde: {
            label: "Vision TVDE",
            kind: "vision",
            tvde: true,
            base: "template-vision-tvde.docx",
            labels: VISION_LABELS,
            defaults: () => [
                S("Sistema Base – Localização", "OFERTA", "N.A"),
                visionLine("dual"),
                S("E-Taco Lite", "OFERTA", "N.A")
            ]
        }
    };

    // Old company templates (up to v2.10) map to the single one; service lists
    // saved under those names are still used.
    const LEGACY_TEMPLATES = Object.freeze({ cn5: "standard", tacografos: "standard", maquinas: "standard" });

    // Current template key for a saved (old or current) key.
    const resolveTemplate = key =>
        TEMPLATES[key] ? key : (LEGACY_TEMPLATES[key] || "standard");

    // Sample services for the message templates when no proposal of that type
    // has been filled in yet (sharing.js).
    const SAMPLE_SERVICES = {
        standard: () => [B.install(), B.base(), B.can(), B.reminders(), B.training()],
        tacografos: () => [B.install(), B.baseCan(), ADDON_LINES.tacografo(), B.reminders(), B.training()],
        vision: () => TEMPLATES.vision.defaults(),
        tvde: () => TEMPLATES.tvde.defaults()
    };

    const sampleServices = key => (SAMPLE_SERVICES[key] || SAMPLE_SERVICES.standard)();

    // Picker order ("---" = separator).
    const TEMPLATE_ORDER = ["standard", "---", "vision", "tvde"];

    // Ready-made services

    const SERVICE_PRESETS = {
        can: ADDON_LINES.can(),
        tacografo: ADDON_LINES.tacografo(),
        horas: ADDON_LINES.horas(),
        bateria: ADDON_LINES.bateria(),
        driverid: {
            description: "Driver ID – Identificação dos condutores",
            monthly: "OFERTA",
            unit: "N.A",
            bullets: ["*DriverID - Oferta de 2 chaves de identificação por viatura"]
        },
        immobilizer: {
            description: "Imobilização remota",
            monthly: "OFERTA",
            unit: "100,00 €",
            bullets: []
        },
        starter: {
            description: "Inibição de arranque",
            monthly: "OFERTA",
            unit: "100,00 €",
            bullets: ["Requer o serviço Driver ID instalado e ativo na viatura."]
        },
        // Vision rows from the templates' defaults, so a removed one can come back.
        road: visionLine("road"),
        dual: visionLine("dual"),
        dualai: visionLine("dualai"),
        etacolite: S("E-Taco Lite", "OFERTA", "N.A"),
        extracam: {
            description: "Câmara Extra",
            monthly: euro(VISION.extraCamera.monthly),
            unit: euro(VISION.extraCamera.installation),
            bullets: ["Requer Dual Vision AI", `Máximo de ${VISION.extraCamera.max} câmaras extras`]
        },
        doorsensor: {
            description: "Sensor de porta",
            monthly: euro(VISION.doorSensor.monthly),
            unit: "N.A",
            bullets: ["Requer Dual Vision AI"]
        }
    };

    /*
     * Company add-ons
     *   match:    finds the row in the table (no duplicates, validation)
     *   needsCan: requires CAN-BUS (all except remote immobilisation and start
     *             inhibition); adding one without it pulls the CAN-BUS row in.
     * Trackfuel adds several rows (presetLines).
     */

    const FLEET_ADDONS = Object.freeze({
        can: { name: "Ligação CAN-BUS", match: /can[\s-]?bus/i, needsCan: false },
        tacografo: { name: "Ligação ao tacógrafo", match: /tac[oó]grafo/i, needsCan: true },
        horas: { name: "Ligação ao contador de horas", match: /contador\s*de\s*horas/i, needsCan: true },
        bateria: { name: "Alerta de roubo de bateria", match: /roubo\s*de\s*bateria|baixa\s*voltagem/i, needsCan: true },
        driverid: { name: "Driver ID", match: /driver\s*id/i, needsCan: true },
        immobilizer: { name: "Imobilização remota", match: /imobiliza/i, needsCan: false },
        starter: { name: "Inibição de arranque", match: /inibi[cç][aã]o\s*de\s*arranque/i, needsCan: false },
        trackfuel: { name: "Trackfuel", match: /trackfuel/i, needsCan: true }
    });

    // Add-on menu per template family, names only. Rows already in the table
    // are left out of the menu (proposal-form.js).
    const PRESET_MENU = {
        fleet: ["can", "tacografo", "horas", "bateria", "driverid", "immobilizer", "starter", "trackfuel"]
            .map(key => [key, FLEET_ADDONS[key].name]),
        vision: [
            ["road", VISION.services.road.name],
            ["dual", VISION.services.dual.name],
            ["dualai", VISION.services.dualai.name],
            ["extracam", "Câmara Extra"],
            ["doorsensor", "Sensor de porta"]
        ],
        tvde: [
            ["dual", VISION.services.dual.name],
            ["etacolite", "E-Taco Lite"]
        ]
    };

    const presetService = key => ({
        ...SERVICE_PRESETS[key],
        bullets: [...SERVICE_PRESETS[key].bullets]
    });

    // Rows an add-on brings (Trackfuel brings several).
    const presetLines = key =>
        key === "trackfuel" ? ADDON_LINES.trackfuel() : (SERVICE_PRESETS[key] ? [presetService(key)] : []);

    /*
     * Base + CAN-BUS as one row: "Sistema Base – Localização" and "Ligação
     * CAN-BUS – Controlo de abastecimentos" become "Serviço Base + Ligação
     * CAN-BUS – Localização + Controlo de Combustível". If both rows have a
     * price, the monthly fee is the sum (9 + 2 = 11 €).
     */

    const BASE_RE = /^\s*(sistema|servi[çc]o)\s*base/i;
    const CAN_RE = /can[\s-]?bus/i;

    const priceValue = text => {
        const n = Number.parseFloat(String(text || "").replace(/[^\d,]/g, "").replace(",", "."));
        return Number.isFinite(n) ? n : null;
    };

    // Merges the Base and CAN-BUS rows in place. true if it merged.
    function mergeBaseCan(services) {
        const isBase = s => BASE_RE.test(s.description || "");
        const isCan = s => CAN_RE.test(s.description || "");

        if (services.some(s => isBase(s) && isCan(s))) return false;

        const baseLine = services.find(s => isBase(s) && !isCan(s));
        const canLine = services.find(s => isCan(s) && !isBase(s));

        const line = B.baseCan();
        const base = priceValue(baseLine?.monthly);
        const can = priceValue(canLine?.monthly);
        if (base !== null && can !== null) line.monthly = euro((base + can).toFixed(2).replace(".", ","));

        // Keep sub-points from both rows.
        line.bullets = [...(baseLine?.bullets || []), ...(canLine?.bullets || [])];

        if (canLine) services.splice(services.indexOf(canLine), 1);

        if (baseLine) services.splice(services.indexOf(baseLine), 1, line);
        else services.splice(services.length ? 1 : 0, 0, line);

        return true;
    }

    // Trackfuel saved by the old panel (v2.10 / v2.11) becomes table rows.
    // Mutates the list; true if rows were added.
    function migrateTrackfuel(services, trackfuel) {
        if (!trackfuel?.enabled || services.some(s => /trackfuel/i.test(s.description || ""))) return false;

        const max = root.CTCatalog.TRACKFUEL.maxPerVehicle;
        const caps = Math.min(max, Number.parseInt(trackfuel.caps, 10) || 1);
        const adapters = Math.min(max, Number.parseInt(trackfuel.adapters, 10) || 0);
        const qty = n => n > 1 ? ` (${n} unidades)` : "";

        const [cap, receiver, button, siren, adapter] = ADDON_LINES.trackfuel();
        cap.description += qty(caps);
        adapter.description += qty(adapters);

        services.push(cap, receiver, button);
        if (trackfuel.siren) services.push(siren);
        if (adapters) services.push(adapter);

        mergeBaseCan(services);
        return true;
    }

    // Fixed rows on company proposals: Instalação, Lembretes and Formação da
    // Plataforma are always there with the same values and can't be edited or
    // removed in the panel.

    const FIXED_LINES = Object.freeze([
        { re: /^\s*instala[çc][ãa]o\s*$/i, make: B.install },
        { re: /^\s*lembretes/i, make: B.reminders },
        { re: /^\s*forma[çc][ãa]o\s*(da|na)\s*plataforma/i, make: B.training }
    ]);

    const isFixedLine = svc => FIXED_LINES.some(f => f.re.test(svc?.description || ""));

    // v2.12.0 Trackfuel monthly row (the fee moved to the part rows).
    const OLD_TRACKFUEL_MONTHLY = /trackfuel.*controlo\s*de\s*combust[ií]vel\s*no\s*dep[oó]sito/i;

    // Company list with the fixed rows at their usual values (Instalação first,
    // Lembretes and Formação last). Mutates the list.
    function normalizeFleet(services) {
        // v2.12.0 Trackfuel: drop the monthly row and move its value to the parts.
        const old = services.find(s => OLD_TRACKFUEL_MONTHLY.test(s.description || ""));
        if (old) {
            services.splice(services.indexOf(old), 1);
            const noMonthly = s => /^(n\.?a\.?)?$/i.test(String(s.monthly || "").trim());
            services
                .filter(s => /trackfuel/i.test(s.description || "") && noMonthly(s))
                .forEach(s => { s.monthly = old.monthly || euro(root.CTCatalog.TRACKFUEL.monthly); });
        }

        const rest = services.filter(s => !isFixedLine(s));
        services.splice(0, services.length, B.install(), ...rest, B.reminders(), B.training());
        return services;
    }

    root.CT = Object.assign(root.CT || {}, {
        TEMPLATE_DIR,
        TEMPLATES,
        TEMPLATE_ORDER,
        LEGACY_TEMPLATES,
        resolveTemplate,
        sampleServices,
        FLEET_ADDONS,
        SERVICE_PRESETS,
        PRESET_MENU,
        presetService,
        presetLines,
        mergeBaseCan,
        migrateTrackfuel,
        isFixedLine,
        normalizeFleet
    });

})(globalThis);
