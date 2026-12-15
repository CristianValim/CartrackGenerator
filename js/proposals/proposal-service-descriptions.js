// Descriptions of each service, used by the generated proposal (.docx): every
// row of the services table becomes a link ("Name ↗") to a section that
// describes it ("Title" + intro ending in "nomeadamente:" + bullets).
//
// One entry per service id:
//   titulo, intro, itens[]   section text (Portuguese)
//   en: { titulo, intro, itens[] }   English proposals (optional; the
//                                    Portuguese text is used without it)
//   anchor   bookmark name in the Word file (func_…)
//   existing regex: the template already has this section; only the bookmark
//            is added to its heading (no new text)
//   todo     no text yet: no section and no link until the text is written
//
// FLEET and VISION override SERVICES for that template family (the fleet base
// service already has its section in the template; the Vision one doesn't).
//
// To add a service: give it an id in MATCH (regex on the row description) and
// an entry in SERVICES (or FLEET / VISION).

(function (root) {
    "use strict";

    // Row description -> service id. First match wins (order matters: the
    // merged "Serviço Base + Ligação CAN-BUS" row is the base service, and
    // "Dual Vision AI" must come before "Dual Vision").
    const MATCH = Object.freeze([
        ["base", /^\s*(sistema|servi[çc]o)\s*base/i],
        ["can", /can[\s-]?bus/i],
        ["instalacao", /^\s*instala[çc][ãa]o\s*$/i],
        ["lembretes", /^\s*lembretes/i],
        ["formacao", /^\s*forma[çc][ãa]o\s*(da|na)\s*plataforma/i],
        ["trackfuel", /trackfuel/i],
        ["dualvisionai", /dual\s*vision\s*a\.?i\b/i],
        ["dualvision", /dual\s*vision/i],
        ["roadvision", /road\s*vision/i],
        ["camaraextra", /c[âa]mara(s)?\s*extra/i],
        ["sensorporta", /sensor\s*(de\s*)?porta/i],
        ["driverid", /driver\s*id/i],
        ["inibicao", /inibi[cç][aã]o\s*de\s*arranque/i],
        ["imobilizacao", /imobiliza/i],
        ["panico", /p[âa]nico/i],
        ["mifleet", /mi\s*fleet/i],
        ["tacografo", /tac[oó]grafo/i],
        ["horas", /contador\s*de\s*horas/i],
        ["bateria", /roubo\s*de\s*bateria|baixa\s*voltagem/i],
        ["etacolite", /e-?\s*taco/i]
    ]);

    const serviceKey = svc => {
        const d = String(svc?.description || "");
        const hit = MATCH.find(([, re]) => re.test(d));
        return hit ? hit[0] : null;
    };

    // Shared texts (both template families).
    const SERVICES = Object.freeze({
        driverid: {
            anchor: "func_driverid",
            titulo: "Driver ID – Identificação dos condutores",
            intro: "O Driver ID permite identificar qual o condutor que está a utilizar cada viatura, através de uma chave de identificação pessoal que o condutor passa no leitor instalado na viatura antes de iniciar a marcha, nomeadamente:",
            itens: [
                "Identificação do condutor em cada viagem",
                "Associação automática das viagens, quilómetros e horas de condução a cada condutor",
                "Relatórios de atividade e de comportamento de condução por condutor",
                "Atribuição de responsabilidades em caso de multas, sinistros ou utilização indevida",
                "Alertas de condução sem identificação do condutor",
                "Gestão das chaves de identificação na plataforma"
            ],
            en: {
                titulo: "Driver ID – Driver identification",
                intro: "Driver ID identifies which driver is using each vehicle, through a personal identification key that the driver presents to the reader installed in the vehicle before setting off, namely:",
                itens: [
                    "Driver identification on every trip",
                    "Automatic assignment of trips, kilometres and driving hours to each driver",
                    "Activity and driving behaviour reports per driver",
                    "Assignment of responsibility for fines, accidents or misuse",
                    "Alerts for driving without driver identification",
                    "Management of the identification keys on the platform"
                ]
            }
        },

        inibicao: {
            anchor: "func_inibicao",
            titulo: "Inibição de arranque",
            intro: "A inibição de arranque impede que a viatura seja colocada em marcha sem que o condutor se identifique previamente com uma chave Driver ID autorizada, nomeadamente:",
            itens: [
                "Arranque da viatura apenas com chave de identificação válida",
                "Definição, na plataforma, dos condutores autorizados para cada viatura",
                "Prevenção da utilização não autorizada das viaturas",
                "Proteção adicional contra furto",
                "Registo de todas as utilizações associadas ao condutor identificado"
            ],
            en: {
                titulo: "Starter inhibition",
                intro: "Starter inhibition prevents the vehicle from being started unless the driver first identifies themselves with an authorised Driver ID key, namely:",
                itens: [
                    "Vehicle starts only with a valid identification key",
                    "Definition, on the platform, of the authorised drivers for each vehicle",
                    "Prevention of unauthorised use of the vehicles",
                    "Additional protection against theft",
                    "Record of every use associated with the identified driver"
                ]
            }
        },

        imobilizacao: {
            anchor: "func_imobilizacao",
            titulo: "Imobilização remota",
            intro: "A imobilização remota permite bloquear o arranque da viatura à distância, a pedido do cliente, em caso de furto ou utilização indevida, nomeadamente:",
            itens: [
                "Bloqueio do arranque da viatura à distância",
                "Pedido de imobilização através da Central de Apoio Cartrack, 24 horas por dia, 365 dias por ano",
                "Apoio à localização e recuperação da viatura em caso de furto",
                "Desbloqueio remoto da viatura após confirmação do cliente"
            ],
            en: {
                titulo: "Remote immobilisation",
                intro: "Remote immobilisation blocks the vehicle from starting remotely, at the customer's request, in case of theft or misuse, namely:",
                itens: [
                    "Remote blocking of the vehicle's ignition",
                    "Immobilisation requested through the Cartrack Support Centre, 24 hours a day, 365 days a year",
                    "Support in locating and recovering the vehicle in case of theft",
                    "Remote unblocking of the vehicle after the customer's confirmation"
                ]
            }
        },

        panico: {
            anchor: "func_panico",
            titulo: "Botão de Pânico",
            intro: "O botão de pânico é um botão discreto instalado na viatura que permite ao condutor pedir ajuda numa situação de emergência, nomeadamente:",
            itens: [
                "Envio imediato de alerta para a Central de Apoio Cartrack, 24 horas por dia, 365 dias por ano",
                "Envio da localização GPS da viatura no momento do alerta",
                "Contacto com o cliente e, se necessário, com as autoridades",
                "Maior segurança para o condutor, a viatura e a carga transportada"
            ],
            en: {
                titulo: "Panic Button",
                intro: "The panic button is a discreet button installed in the vehicle that lets the driver call for help in an emergency, namely:",
                itens: [
                    "Immediate alert sent to the Cartrack Support Centre, 24 hours a day, 365 days a year",
                    "The vehicle's GPS location sent at the time of the alert",
                    "Contact with the customer and, if necessary, with the authorities",
                    "Greater safety for the driver, the vehicle and the cargo"
                ]
            }
        },

        mifleet: {
            anchor: "func_mifleet",
            titulo: "MiFleet – Gestão de custos da frota",
            intro: "O MiFleet é o módulo de gestão de custos da plataforma Cartrack, que reúne num só lugar todas as despesas da frota, nomeadamente:",
            itens: [
                "Registo de custos de combustível, portagens, manutenção, pneus, seguros, impostos e multas",
                "Importação de dados de cartões de combustível e de portagens",
                "Cruzamento dos abastecimentos registados com os dados reais da viatura",
                "Cálculo do custo por quilómetro e do custo total por viatura",
                "Relatórios de custos por viatura, condutor e período",
                "Arquivo digital de documentos e faturas associados a cada viatura"
            ],
            en: {
                titulo: "MiFleet – Fleet cost management",
                intro: "MiFleet is the cost management module of the Cartrack platform, bringing all fleet expenses together in one place, namely:",
                itens: [
                    "Recording of fuel, toll, maintenance, tyre, insurance, tax and fine costs",
                    "Import of fuel card and toll data",
                    "Cross-checking of recorded refuelling against the vehicle's actual data",
                    "Calculation of the cost per kilometre and the total cost per vehicle",
                    "Cost reports per vehicle, driver and period",
                    "Digital archive of documents and invoices for each vehicle"
                ]
            }
        },

        lembretes: {
            anchor: "func_lembretes",
            titulo: "Lembretes – Gestão de obrigações",
            intro: "Os lembretes permitem acompanhar todas as datas e obrigações legais e de manutenção da frota, evitando atrasos e coimas, nomeadamente:",
            itens: [
                "Lembretes de inspeções periódicas obrigatórias",
                "Lembretes de revisões e manutenções por data ou por quilómetros",
                "Lembretes de renovação de seguros e de pagamento do IUC",
                "Lembretes de validade das cartas de condução e de outros documentos dos condutores",
                "Notificações por email e na plataforma antes de cada prazo"
            ],
            en: {
                titulo: "Reminders – Management of obligations",
                intro: "Reminders keep track of every legal and maintenance date and obligation of the fleet, avoiding delays and fines, namely:",
                itens: [
                    "Reminders of mandatory periodic inspections",
                    "Reminders of services and maintenance by date or by kilometres",
                    "Reminders of insurance renewals and vehicle tax (IUC) payments",
                    "Reminders of the expiry of driving licences and other driver documents",
                    "Email and platform notifications before each deadline"
                ]
            }
        },

        roadvision: {
            anchor: "func_roadvision",
            titulo: "Cartrack Road Vision",
            intro: "O Road Vision é uma câmara frontal instalada no para-brisas, que grava a estrada à frente da viatura e a associa aos dados de telemática, nomeadamente:",
            itens: [
                "Gravação contínua da envolvente rodoviária à frente da viatura",
                "Gravação automática de vídeo associado a eventos de condução (travagens, acelerações e curvas bruscas, impactos)",
                "Visualização dos vídeos dos eventos na plataforma Cartrack",
                "Pedido de vídeo de um momento específico a partir do histórico de viagens",
                "Evidência objetiva em caso de sinistro, reclamação ou fraude",
                "Apoio a ações de formação e prevenção da condução de risco"
            ],
            en: {
                titulo: "Cartrack Road Vision",
                intro: "Road Vision is a forward-facing camera mounted on the windscreen that records the road ahead of the vehicle and links it to the telematics data, namely:",
                itens: [
                    "Continuous recording of the road ahead of the vehicle",
                    "Automatic video recording of driving events (harsh braking, acceleration and cornering, impacts)",
                    "Event videos viewable on the Cartrack platform",
                    "Video requests for a specific moment from the trip history",
                    "Objective evidence in case of accident, complaint or fraud",
                    "Support for training and prevention of risky driving"
                ]
            }
        },

        dualvision: {
            anchor: "func_dualvision",
            titulo: "Cartrack Dual Vision",
            intro: "O Dual Vision junta numa só solução uma câmara frontal (estrada) e uma câmara interior (habitáculo), dando uma visão completa do que se passa dentro e fora da viatura, nomeadamente:",
            itens: [
                "Gravação da estrada à frente da viatura",
                "Visualização dos vídeos na plataforma Cartrack e pedido de vídeo a partir do histórico de viagens",
                "Captação do habitáculo, quando legalmente admissível e configurada para finalidade de segurança",
                "Vídeo sincronizado da estrada e do interior associado a cada evento",
                "Proteção de passageiros e motorista em caso de conflito ou agressão",
                "Maior capacidade de esclarecimento de incidentes e reclamações"
            ],
            en: {
                titulo: "Cartrack Dual Vision",
                intro: "Dual Vision combines a forward-facing camera (road) and an interior camera (cabin) in a single solution, giving a complete view of what happens inside and outside the vehicle, namely:",
                itens: [
                    "Recording of the road ahead of the vehicle",
                    "Videos viewable on the Cartrack platform and video requests from the trip history",
                    "Cabin recording, where legally permitted and configured for safety purposes",
                    "Synchronised road and cabin video for each event",
                    "Protection of passengers and driver in case of conflict or assault",
                    "Greater ability to clarify incidents and complaints"
                ]
            }
        },

        dualvisionai: {
            anchor: "func_dualvisionai",
            titulo: "Cartrack Dual Vision AI",
            intro: "O Dual Vision AI acrescenta às câmaras frontal e interior funcionalidades de inteligência artificial que detetam automaticamente comportamentos e situações de risco, consoante a configuração ativa, nomeadamente:",
            itens: [
                "Vídeo sincronizado da estrada e do habitáculo associado a cada evento, visível na plataforma Cartrack",
                "Deteção de sinais de fadiga e de distração do condutor",
                "Deteção de utilização do telemóvel durante a condução",
                "Deteção de fumar e de não utilização do cinto de segurança",
                "Alertas de risco de colisão frontal, saída de faixa e distância de segurança insuficiente",
                "Alertas sonoros na viatura e registo do evento com vídeo na plataforma",
                "Possibilidade de ligar câmaras extra e sensores de porta"
            ],
            en: {
                titulo: "Cartrack Dual Vision AI",
                intro: "Dual Vision AI adds artificial intelligence features to the forward-facing and interior cameras, automatically detecting risky behaviour and situations, depending on the active configuration, namely:",
                itens: [
                    "Synchronised road and cabin video for each event, viewable on the Cartrack platform",
                    "Detection of driver fatigue and distraction",
                    "Detection of mobile phone use while driving",
                    "Detection of smoking and of not wearing a seat belt",
                    "Forward collision, lane departure and insufficient following distance warnings",
                    "Audible alerts in the vehicle and event recording with video on the platform",
                    "Option to connect extra cameras and door sensors"
                ]
            }
        },

        camaraextra: {
            anchor: "func_camaraextra",
            titulo: "Câmara Extra",
            intro: "A câmara extra permite alargar a cobertura de vídeo a outras zonas da viatura, em complemento ao Dual Vision AI (máximo de 2 câmaras extra por viatura), nomeadamente:",
            itens: [
                "Cobertura de zonas sem visibilidade, como a traseira, as laterais ou a zona de carga",
                "Apoio às manobras e ao estacionamento",
                "Gravação associada aos mesmos eventos registados pelo sistema",
                "Visualização na plataforma Cartrack em conjunto com as restantes câmaras"
            ],
            en: {
                titulo: "Extra Camera",
                intro: "The extra camera extends video coverage to other areas of the vehicle, as a complement to Dual Vision AI (maximum of 2 extra cameras per vehicle), namely:",
                itens: [
                    "Coverage of blind spots, such as the rear, the sides or the cargo area",
                    "Support for manoeuvring and parking",
                    "Recording linked to the same events registered by the system",
                    "Viewing on the Cartrack platform together with the other cameras"
                ]
            }
        },

        sensorporta: {
            anchor: "func_sensorporta",
            titulo: "Sensor de porta",
            intro: "O sensor de porta regista a abertura e o fecho das portas da viatura ou da zona de carga, em complemento ao Dual Vision AI, nomeadamente:",
            itens: [
                "Registo da hora e da localização de cada abertura e fecho de porta",
                "Alertas de abertura de porta fora de horário, fora de zonas autorizadas ou com a viatura em movimento",
                "Associação da abertura de porta ao vídeo das câmaras",
                "Maior controlo e segurança da carga transportada"
            ],
            en: {
                titulo: "Door sensor",
                intro: "The door sensor records the opening and closing of the vehicle's doors or cargo area, as a complement to Dual Vision AI, namely:",
                itens: [
                    "Record of the time and location of every door opening and closing",
                    "Alerts for doors opened outside working hours, outside authorised zones or while the vehicle is moving",
                    "Door openings linked to the camera video",
                    "Greater control and security of the cargo"
                ]
            }
        },

        // TODO: no text yet (no section and no link until it is written).
        tacografo: {
            anchor: "func_tacografo",
            titulo: "Ligação ao tacógrafo",
            intro: "A ligação do equipamento Cartrack ao tacógrafo da viatura permite, nomeadamente:",
            itens: [
                "Análise em tempo real dos tempos de condução, descanso e trabalho",
                "Descarga remota dos dados do tacógrafo e do cartão de motorista"
            ],
            en: {
                titulo: "Tachograph connection",
                intro: "Connecting the Cartrack device to the vehicle's tachograph allows, namely:",
                itens: [
                    "Real-time analysis of driving, rest and working times",
                    "Remote download of tachograph and driver card data"
                ]
            }
        },
        horas: {
            anchor: "func_horas",
            titulo: "Ligação ao contador de horas",
            intro: "A ligação ao contador de horas da máquina permite saber, na plataforma, as horas de trabalho de cada máquina, nomeadamente:",
            itens: [
                "Registo das horas de trabalho da máquina na plataforma",
                "Planeamento das manutenções por horas de trabalho"
            ],
            en: {
                titulo: "Hour meter connection",
                intro: "Connecting to the machine's hour meter shows, on the platform, the working hours of each machine, namely:",
                itens: [
                    "Log of the machine's working hours on the platform",
                    "Maintenance planning by working hours"
                ]
            }
        },
        bateria: {
            anchor: "func_bateria",
            titulo: "Alerta de roubo de bateria ou baixa voltagem 24/h",
            intro: "Caso a bateria seja removida da viatura, é disparado um alerta, nomeadamente:",
            itens: [
                "Alerta na plataforma quando a bateria é removida",
                "Alerta no Suporte Cartrack, que entra em contacto com o cliente"
            ],
            en: {
                titulo: "Battery theft or low voltage alert 24/7",
                intro: "If the battery is removed from the vehicle, an alert is triggered, namely:",
                itens: [
                    "Alert on the platform when the battery is removed",
                    "Alert to Cartrack Support, who contacts the client"
                ]
            }
        },
        etacolite: {
            anchor: "func_etacolite",
            titulo: "E-Taco Lite",
            intro: "O E-Taco Lite é a aplicação da Cartrack para controlo das horas de trabalho e de descanso dos motoristas, nomeadamente:",
            itens: [
                "Registo das horas de trabalho e de descanso dos motoristas",
                "Substitui o antigo livrete usado por taxistas e motoristas TVDE"
            ],
            en: {
                titulo: "E-Taco Lite",
                intro: "E-Taco Lite is the Cartrack app for tracking drivers' working and rest hours, namely:",
                itens: [
                    "Log of drivers' working and rest hours",
                    "Replaces the old logbook used by taxi and TVDE drivers"
                ]
            }
        },
        can: { anchor: "func_can", todo: true },
        instalacao: { anchor: "func_instalacao", todo: true },
        formacao: { anchor: "func_formacao", todo: true },
        trackfuel: { anchor: "func_trackfuel", todo: true },
        base: { anchor: "func_base", todo: true }
    });

    // Fleet template (template.docx): these sections are already in the
    // template, only the bookmark is added to their heading.
    const FLEET = Object.freeze({
        base: { anchor: "func_base", existing: /^Funcionalidades principais dos Servi.os Cartrack de Base/i },
        can: { anchor: "func_can", existing: /^Funcionalidades principais da liga..o CanBus/i },
        instalacao: { anchor: "func_instalacao", existing: /^Instala..o$/i },
        formacao: { anchor: "func_formacao", existing: /^Forma..o$/i },
        trackfuel: { anchor: "func_trackfuel", existing: /^Funcionalidades TrackFuel$/i }
    });

    // Vision templates (template-vision.docx, template-vision-tvde.docx).
    const VISION = Object.freeze({
        base: {
            anchor: "func_base",
            titulo: "Funcionalidades principais do Serviço Base – Localização",
            intro: "O serviço base inclui todas as funcionalidades do equipamento Cartrack sem ligação à centralina da viatura, nomeadamente:",
            itens: [
                "Visualização da frota em tempo real",
                "Serviços de Apoio Permanente 24 horas 365 dias – controlo de alertas",
                "Coordenadas GPS, estado da ignição e registo de velocidade",
                "Registo de viagens e de horas de condução",
                "Alertas de manutenção por quilómetros e inspeções por data",
                "Gestão de geofences e alertas de entrada e saída de zonas",
                "Gestão de condutores, utilizadores e pontos de interesse",
                "Relatórios de atividade e estado da frota",
                "Alertas de potencial furto de bateria e da viatura",
                "Deteção de travagens, curvas e acelerações bruscas"
            ],
            en: {
                titulo: "Main features of the Base Service – Location",
                intro: "The base service includes all the features of the Cartrack device without connection to the vehicle's ECU, namely:",
                itens: [
                    "Real-time fleet view",
                    "24/7, 365-day Permanent Support Services – alert monitoring",
                    "GPS coordinates, ignition status and speed log",
                    "Trip and driving hours log",
                    "Maintenance alerts by kilometres and inspections by date",
                    "Geofence management and zone entry and exit alerts",
                    "Management of drivers, users and points of interest",
                    "Fleet activity and status reports",
                    "Potential battery and vehicle theft alerts",
                    "Detection of harsh braking, cornering and acceleration"
                ]
            }
        }
    });

    // Entry for a service id in a template family ("fleet" or "vision").
    function describe(key, family) {
        if (!key) return null;
        const own = family === "vision" ? VISION : FLEET;
        return own[key] || SERVICES[key] || null;
    }

    root.CTServiceDescriptions = Object.freeze({ MATCH, SERVICES, FLEET, VISION, serviceKey, describe });

})(globalThis);
