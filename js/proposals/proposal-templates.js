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

    // Localização + CAN-BUS numa única linha.
    const UNIFIED = () =>
        S(
            "Sistema Base + Ligação CAN-BUS – Localização + Controlo de abastecimentos",
            "11,00 €",
            "N.A"
        );

    /* ------------------------------------------------------------
       MODELOS
       base:              ficheiro Word (em TEMPLATE_DIR)
       kind: "vision"     capa Vision (empresa/particular)
       tvde               capa sempre de particular
       requireCan         exige linha CAN-BUS
       forbidCan          proíbe linha CAN-BUS
       removeCanSection   remove a secção CAN-BUS do Word
       padBeforeSignature linhas em branco antes da assinatura
       ------------------------------------------------------------ */

    const TEMPLATES = {
        standard: {
            label: "Standard – Localização + CAN-BUS",
            base: "template.docx",
            labels: VEHICLE_LABELS,
            defaults: () => [B.install(), B.base(), B.can(), B.reminders(), B.training()]
        },

        cn5: {
            label: "CN5 – só Localização",
            base: "template.docx",
            labels: VEHICLE_LABELS,
            removeCanSection: true,
            forbidCan: true,
            padBeforeSignature: 12,
            defaults: () => [B.install(), B.base(), B.reminders(), B.training()]
        },

        tacografos: {
            label: "Tacógrafos",
            base: "template.docx",
            labels: VEHICLE_LABELS,
            requireCan: true,
            defaults: () => [
                B.install(),
                UNIFIED(),
                S("Ligação ao tacógrafo", "3,00 €", "N.A", [
                    "Análise em tempo real dos tempos de condução, descanso e trabalho",
                    "Descarga remota dos dados do tacógrafo e cartão de motorista"
                ]),
                B.reminders(),
                B.training()
            ]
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
        },

        maquinas: {
            label: "Máquinas",
            base: "template.docx",
            labels: VEHICLE_LABELS,
            defaults: () => [
                B.install(),
                UNIFIED(),
                S("Ligação ao contador de horas", "0,00 €", "N.A"),
                S("Alerta de roubo de bateria ou baixa voltagem 24/h", "0,00 €", "100,00 €*", [
                    "**Para não haver acréscimo de custo de instalação, o cliente deve garantir a passagem de um cabo ligado diretamente ao borne positivo e outro ao negativo da bateria, permitindo-nos efetuar um contorno ao corta-corrente da máquina e ter alertas de roubo de baterias corretos."
                ]),
                B.reminders(),
                B.training()
            ]
        }
    };

    // Ordem no seletor ("---" = separador).
    const TEMPLATE_ORDER = ["cn5", "standard", "tacografos", "maquinas", "---", "vision", "tvde"];

    /* ------------------------------------------------------------
       SERVIÇOS PRONTOS
       ------------------------------------------------------------ */

    const SERVICE_PRESETS = {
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

    // Menu de serviços prontos por família de modelos (TVDE não tem).
    const PRESET_MENU = {
        fleet: [
            ["driverid", "Driver ID — Identificação dos condutores"],
            ["immobilizer", "Imobilização remota — 0,00 € mensal / 100,00 € instalação"],
            ["starter", "Inibição de arranque — requer Driver ID"]
        ],
        vision: [
            ["extracam", `Câmara Extra — ${euro(VISION.extraCamera.monthly)} mensal / ${euro(VISION.extraCamera.installation)} instalação (requer Dual Vision AI)`],
            ["doorsensor", `Sensor de porta — ${euro(VISION.doorSensor.monthly)} mensal (requer Dual Vision AI)`]
        ]
    };

    /** Cópia independente de um serviço pronto. */
    const presetService = key => ({
        ...SERVICE_PRESETS[key],
        bullets: [...SERVICE_PRESETS[key].bullets]
    });

    root.CT = Object.assign(root.CT || {}, {
        TEMPLATE_DIR,
        TEMPLATES,
        TEMPLATE_ORDER,
        SERVICE_PRESETS,
        PRESET_MENU,
        presetService
    });

})(globalThis);
