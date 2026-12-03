/* ============================================================
   CARTRACK — PROPOSTAS / CATÁLOGO DE MODELOS E SERVIÇOS

   Aqui ficam os DADOS das propostas:
   - Modelos disponíveis, ficheiro Word de cada um e rótulos.
   - Serviços e preços predefinidos de cada modelo.
   - Ordem dos modelos no seletor.
   - Serviços prontos ("Adicionar serviço pronto").

   Para alterar um preço ou um serviço por omissão, é aqui.
   Os ficheiros Word estão em templates/proposals/.

   Parte do namespace CT.
   ============================================================ */

(function (root) {
    "use strict";

    // Preços Vision partilhados com os contratos (js/core/catalog.js).
    const { VISION, euro } = root.CTCatalog;
    const visionLine = key => S(
        VISION.services[key].name,
        euro(VISION.services[key].monthly),
        euro(VISION.installation)
    );

    // Pasta dos modelos Word dentro da extensão.
    const TEMPLATE_DIR = "templates/proposals/";

    /** Cria uma linha de serviço. */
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
        // Base + CAN-BUS numa só linha (sempre que há um serviço que requer a CAN-BUS).
        baseCan: () => S("Serviço Base + Ligação CAN-BUS – Localização + Controlo de Combustível", "11,00 €", "N.A"),
        reminders: () => S("Lembretes – Gestão de obrigações", "OFERTA", "N.A"),
        training: () => S("Formação da Plataforma", "OFERTA", "N.A")
    };

    // Rótulos das colunas nos modelos Fleet.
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

    // Serviços adicionais das propostas de empresas (também usados pelos
    // exemplos dos modelos de mensagem, em SAMPLE_SERVICES).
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
        // Trackfuel (monitorização da abertura da tampa do depósito): uma linha por peça;
        // as que não interessam apagam-se na tabela. A mensalidade (2,00 €) é do Trackfuel
        // inteiro: no Word, a célula "Mensal" destas linhas aparece unida, com um só valor.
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

    /* ------------------------------------------------------------
       MODELOS
       base:              ficheiro Word (em TEMPLATE_DIR)
       kind: "vision"     capa Vision (empresa/particular)
       tvde               capa sempre de particular

       Empresas: um único modelo. A proposta começa só com a
       localização (Sistema Base) e tudo o resto é serviço adicional
       ("Adicionar serviço"): Ligação CAN-BUS, tacógrafo, contador de
       horas, roubo de bateria, Driver ID, imobilização, inibição,
       Trackfuel. Sem a linha CAN-BUS, o Word perde a secção da
       ligação à centralina (o antigo "CN5").
       ------------------------------------------------------------ */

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

    // Modelos antigos de empresas (até à v2.10): passam a ser o modelo único.
    // As listas de serviços guardadas com estes nomes continuam a ser usadas.
    const LEGACY_TEMPLATES = Object.freeze({ cn5: "standard", tacografos: "standard", maquinas: "standard" });

    /** Chave do modelo atual para uma chave guardada (antiga ou atual). */
    const resolveTemplate = key =>
        TEMPLATES[key] ? key : (LEGACY_TEMPLATES[key] || "standard");

    // Serviços de exemplo para os modelos de mensagem quando ainda não há
    // proposta desse tipo preenchida (sharing.js).
    const SAMPLE_SERVICES = {
        standard: () => [B.install(), B.base(), B.can(), B.reminders(), B.training()],
        tacografos: () => [B.install(), B.baseCan(), ADDON_LINES.tacografo(), B.reminders(), B.training()],
        vision: () => TEMPLATES.vision.defaults(),
        tvde: () => TEMPLATES.tvde.defaults()
    };

    const sampleServices = key => (SAMPLE_SERVICES[key] || SAMPLE_SERVICES.standard)();

    // Ordem no seletor ("---" = separador).
    const TEMPLATE_ORDER = ["standard", "---", "vision", "tvde"];

    /* ------------------------------------------------------------
       SERVIÇOS PRONTOS
       ------------------------------------------------------------ */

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
        dualai: {
            description: VISION.services.dualai.name,
            monthly: euro(VISION.services.dualai.monthly),
            unit: euro(VISION.installation),
            bullets: []
        },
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

    /* ------------------------------------------------------------
       SERVIÇOS ADICIONAIS DAS PROPOSTAS DE EMPRESAS
       match:   reconhece a linha na tabela (evita duplicados e valida)
       needsCan: exige a Ligação CAN-BUS (todos, exceto a imobilização
                 remota e a inibição de arranque). Ao adicionar um destes
                 sem CAN-BUS, a linha CAN-BUS entra automaticamente.
       O Trackfuel acrescenta várias linhas (presetLines).
       ------------------------------------------------------------ */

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

    // Menu de serviços adicionais por família de modelos (TVDE não tem): só o nome.
    const PRESET_MENU = {
        fleet: ["can", "tacografo", "horas", "bateria", "driverid", "immobilizer", "starter", "trackfuel"]
            .map(key => [key, FLEET_ADDONS[key].name]),
        vision: [
            ["extracam", "Câmara Extra"],
            ["doorsensor", "Sensor de porta"]
        ]
    };

    /** Cópia independente de um serviço pronto. */
    const presetService = key => ({
        ...SERVICE_PRESETS[key],
        bullets: [...SERVICE_PRESETS[key].bullets]
    });

    /** Linhas que um serviço adicional acrescenta (o Trackfuel acrescenta várias). */
    const presetLines = key =>
        key === "trackfuel" ? ADDON_LINES.trackfuel() : (SERVICE_PRESETS[key] ? [presetService(key)] : []);

    /* ------------------------------------------------------------
       BASE + CAN-BUS NUMA SÓ LINHA
       "Sistema Base – Localização" e "Ligação CAN-BUS – Controlo de
       abastecimentos" passam a "Serviço Base + Ligação CAN-BUS –
       Localização + Controlo de Combustível". Se as duas linhas
       tiverem preço, a mensalidade é a soma (9 + 2 = 11 €).
       ------------------------------------------------------------ */

    const BASE_RE = /^\s*(sistema|servi[çc]o)\s*base/i;
    const CAN_RE = /can[\s-]?bus/i;

    const priceValue = text => {
        const n = Number.parseFloat(String(text || "").replace(/[^\d,]/g, "").replace(",", "."));
        return Number.isFinite(n) ? n : null;
    };

    /** Junta as linhas Base e CAN-BUS (altera a lista). Devolve true se juntou. */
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

        // Mantém os sub-pontos que já existissem nas duas linhas.
        line.bullets = [...(baseLine?.bullets || []), ...(canLine?.bullets || [])];

        if (canLine) services.splice(services.indexOf(canLine), 1);

        if (baseLine) services.splice(services.indexOf(baseLine), 1, line);
        else services.splice(services.length ? 1 : 0, 0, line);

        return true;
    }

    /**
     * Trackfuel guardado no antigo painel (v2.10 / v2.11): passa a linhas da tabela.
     * Devolve true se acrescentou as linhas (altera a lista).
     */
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

    /* ------------------------------------------------------------
       LINHAS FIXAS (propostas de empresas)
       Instalação, Lembretes e Formação da Plataforma aparecem sempre,
       com os mesmos valores: são informativas (não se editam nem
       removem no painel).
       ------------------------------------------------------------ */

    const FIXED_LINES = Object.freeze([
        { re: /^\s*instala[çc][ãa]o\s*$/i, make: B.install },
        { re: /^\s*lembretes/i, make: B.reminders },
        { re: /^\s*forma[çc][ãa]o\s*(da|na)\s*plataforma/i, make: B.training }
    ]);

    const isFixedLine = svc => FIXED_LINES.some(f => f.re.test(svc?.description || ""));

    // Linha de mensalidade do Trackfuel da v2.12.0 (a mensalidade passou para as linhas das peças).
    const OLD_TRACKFUEL_MONTHLY = /trackfuel.*controlo\s*de\s*combust[ií]vel\s*no\s*dep[oó]sito/i;

    /**
     * Lista de uma proposta de empresas com as linhas fixas nos valores de
     * sempre (Instalação no início; Lembretes e Formação no fim). Altera a lista.
     */
    function normalizeFleet(services) {
        // Trackfuel da v2.12.0: tira a linha da mensalidade e passa o valor às peças.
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
