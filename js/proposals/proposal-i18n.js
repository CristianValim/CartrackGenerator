// English proposals ("Mandar em inglês").
//
// The Word templates are Portuguese. For an English proposal the finished
// document is translated paragraph by paragraph as the last step of
// renderDocument: every paragraph whose text is in the dictionary below (or
// matches one of the rules) is rewritten in English, keeping the paragraph and
// first-run formatting. Page numbers in the table of contents, links and URLs
// are left alone. Text typed by hand in a service stays as typed.
//
// To translate a new sentence, add a line to DICT: "Portuguese": "English".
// (Keep each entry on one line: the tests compare these keys with the templates.)

(function (root) {
    "use strict";

    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const XML_NS = "http://www.w3.org/XML/1998/namespace";

    const DICT = {
        // Cover and labels
        "Data": "Date",
        "PROPOSTA CARTRACK": "CARTRACK PROPOSAL",
        "PROPOSTA COMERCIAL": "COMMERCIAL PROPOSAL",
        "A/c": "Attn.",
        "Nº Contribuinte": "VAT No.",
        "Nome": "Name",
        "Empresa": "Company",

        // Fleet template: intro
        "Na sequência do nosso contacto anterior, a qual uma vez mais agradecemos, e conforme solicitado, temos o prazer apresentar uma proposta de serviços de gestão de frotas.": "Following our previous contact, for which we once again thank you, and as requested, we are pleased to present a fleet management services proposal.",
        "Comprovadamente, o sistema de gestão de frotas Cartrack, torna a operação da frota transparente, permite a gestão e a redução significativa de gastos, melhora a produtividade e aumenta os resultados, ao mesmo tempo que contribui para a segurança dos veículos, da carga transportada e das pessoas.": "The Cartrack fleet management system has proven to make fleet operations transparent, enable the management and significant reduction of costs, improve productivity and increase results, while contributing to the safety of vehicles, cargo and people.",
        "A Cartrack dispõe da tecnologia e dos recursos humanos adequados ao fornecimento de uma solução global que resolve eficazmente as necessidades de informação para uma eficaz gestão de frotas, estando, assim, nas melhores condições para apresentar a presente proposta de serviços.": "Cartrack has the technology and the human resources needed to deliver a global solution that effectively meets the information needs of efficient fleet management, and is therefore well placed to present this services proposal.",

        // Service table headers
        "DESCRIÇÃO": "DESCRIPTION",
        "NÚMERO DE VIATURAS": "NUMBER OF VEHICLES",
        "SUBSCRIÇÃO MENSAL": "MONTHLY SUBSCRIPTION",
        "Por viatura": "Per vehicle",
        "PREÇO POR UNIDADE": "PRICE PER UNIT",
        "INSTALAÇÃO": "INSTALLATION",
        "Quantidade de viaturas": "Number of vehicles",
        "Mensal / viatura": "Monthly / vehicle",
        "Preço unidade": "Unit price",
        "Subscrição mensal": "Monthly subscription",
        "Instalação": "Installation",
        "OFERTA": "FREE",
        "N.A": "N/A",
        "N.A.": "N/A",

        // Services (presets)
        "Sistema Base – Localização": "Base System – Location",
        "Serviço Base – Localização": "Base Service – Location",
        "Sistema de Localização": "Location System",
        "Ligação CAN-BUS – Controlo de abastecimentos": "CAN-BUS connection – Fuel control",
        "Serviço Base + Ligação CAN-BUS – Localização + Controlo de Combustível": "Base Service + CAN-BUS connection – Location + Fuel Control",
        "Lembretes – Gestão de obrigações": "Reminders – Management of obligations",
        "Formação da Plataforma": "Platform Training",
        "Ligação ao tacógrafo": "Tachograph connection",
        "Análise em tempo real dos tempos de condução, descanso e trabalho": "Real-time analysis of driving, rest and working times",
        "Descarga remota dos dados do tacógrafo e cartão de motorista": "Remote download of tachograph and driver card data",
        "Ligação ao contador de horas": "Hour meter connection",
        "Alerta de roubo de bateria ou baixa voltagem 24/h": "Battery theft or low voltage alert 24/7",
        "Para não haver acréscimo de custo de instalação, o cliente deve garantir a passagem de um cabo ligado diretamente ao borne positivo e outro ao negativo da bateria, permitindo-nos efetuar um contorno ao corta-corrente da máquina e ter alertas de roubo de baterias corretos.": "To avoid an additional installation cost, the client must ensure that one cable is run directly to the positive terminal and another to the negative terminal of the battery, allowing us to bypass the machine's battery isolator and provide accurate battery theft alerts.",
        "Driver ID – Identificação dos condutores": "Driver ID – Driver identification",
        "DriverID - Oferta de 2 chaves de identificação por viatura": "DriverID - 2 identification keys per vehicle included free of charge",
        "Imobilização remota": "Remote immobilisation",
        "Inibição de arranque": "Engine start inhibition",
        "Requer o serviço Driver ID instalado e ativo na viatura.": "Requires the Driver ID service to be installed and active on the vehicle.",
        "Câmara Extra": "Extra Camera",
        "Sensor de porta": "Door sensor",
        "Requer Dual Vision AI": "Requires Dual Vision AI",
        "Tampa do depósito": "Tank cap",
        "Recetor": "Receiver",
        "Botão de desativação temporária": "Temporary deactivation button",
        "Sirene de segurança (Opcional)": "Security siren (Optional)",
        "Adaptador de tampa Scania": "Scania cap adapter",
        "Monitorização da tampa do depósito: envio de alertas sempre que a tampa do depósito de combustível é aberta;": "Tank cap monitoring: alerts are sent whenever the fuel tank cap is opened;",
        "Recetor: Dispositivo que emparelha à Tampa do depósito para transmissão dos alertas;": "Receiver: device paired with the tank cap to transmit the alerts;",
        "Botão de desativação temporária: permite inibir temporariamente os alertas, sempre que necessário;": "Temporary deactivation button: allows the alerts to be temporarily suppressed whenever necessary;",
        "Sirene de segurança: ativação de um alarme sonoro quando a tampa do depósito é aberta numa situação de potencial furto de combustível.": "Security siren: sounds an alarm when the tank cap is opened in a potential fuel theft situation.",
        "Funcionalidades TrackFuel": "TrackFuel Features",

        // Fleet template: conditions
        "CONDIÇÕES DE VALIDADE DA PROPOSTA": "PROPOSAL TERMS AND VALIDITY",
        "Proposta válida para o número total de viaturas": "Proposal valid for the total number of vehicles",
        "Período inicial do contrato": "Initial contract period",
        "Prazo de validade da proposta": "Proposal validity period",
        "Pagamento por débito em conta": "Payment by direct debit",
        "Sim": "Yes",
        "Garantia do equipamento e da instalação": "Equipment and installation warranty",
        "Duração do contrato": "Contract duration",

        // Fleet template: features
        "Funcionalidades principais dos Serviços Cartrack de Base": "Main features of the Cartrack Base Services",
        "O serviço base inclui todas as funcionalidades do equipamento Cartrack sem ligação à centralina da viatura, nomeadamente:": "The base service includes all the features of the Cartrack device without a connection to the vehicle's ECU, namely:",
        "Visualização da frota em tempo real": "Real-time fleet view",
        "Serviços de Apoio Permanente 24 horas 365 dias – controlo de alertas": "24/7, 365-day permanent support services – alert monitoring",
        "Coordenadas GPS": "GPS coordinates",
        "Estado da Ignição": "Ignition status",
        "Registo de Velocidade": "Speed log",
        "Registo de Viagens": "Trip log",
        "Alertas de Manutenção por Quilómetros e Inspeções por Data": "Maintenance alerts by mileage and inspections by date",
        "Gestão de Geofences": "Geofence management",
        "Alertas de Entrada e Saída de Zonas / Geofences": "Zone / geofence entry and exit alerts",
        "Gestão de Condutores e Utilizadores": "Driver and user management",
        "Gestão de Pontos de Interesse": "Points of interest management",
        "Relatórios de Atividade e Estado da Frota": "Fleet activity and status reports",
        "Alertas de potencial furto de bateria": "Potential battery theft alerts",
        "Alertas de potencial furto da viatura": "Potential vehicle theft alerts",
        "Registo de Horas de Condução": "Driving hours log",
        "Travagens bruscas": "Harsh braking",
        "Curvas bruscas": "Harsh cornering",
        "Acelerações Bruscas": "Harsh acceleration",
        "Funcionalidades principais da ligação CanBus (Centralina)": "Main features of the CanBus connection (ECU)",
        "Quando a instalação inclui a ligação do equipamento Cartrack à centralina da viatura, podem ser também incluídas as seguintes funcionalidades:": "When the installation includes connecting the Cartrack device to the vehicle's ECU, the following features can also be included:",
        "Odómetro (Conta Quilómetros)": "Odometer (mileage counter)",
        "Rotações do Motor (RPM)": "Engine revolutions (RPM)",
        "Posição do acelerador": "Throttle position",
        "Tempos de ralenti": "Idling times",
        "Nível de Combustível": "Fuel level",
        "Controlo de abastecimentos": "Refuelling control",
        "Dados de combustível e médias de consumo de combustível": "Fuel data and average fuel consumption",
        "Deteção de fraude nos abastecimentos": "Refuelling fraud detection",
        "Roubo de combustível": "Fuel theft",

        // Fleet template: terms
        "Faturação e Pagamentos": "Invoicing and Payments",
        "Os valores apresentados na tabela serão faturados acrescidos da taxa de Imposto sobre o Valor Acrescentado em vigor na data de faturação. As faturas serão emitidas no dia um de cada mês a que dizem respeito os serviços prestados. A primeira fatura incluirá também o valor dos serviços do mês anterior relativos ao período decorrido desde a data da ativação.": "The amounts shown in the table will be invoiced plus Value Added Tax at the rate in force on the invoicing date. Invoices will be issued on the first day of each month to which the services provided relate. The first invoice will also include the value of the services of the previous month for the period elapsed since the activation date.",
        "As instalações serão agendadas pelo nosso Departamento de Operações / Agendamento.": "Installations will be scheduled by our Operations / Scheduling Department.",
        "A Cartrack dispõe de uma equipa própria de técnicos instaladores experientes, que se deslocam às instalações indicadas pela Empresa. O Departamento de Operações terá a responsabilidade por instalar e testar a correta funcionalidade do sistema. No final da instalação será fornecido User Name e Password ao Gestor da Frota.": "Cartrack has its own team of experienced installation technicians, who travel to the premises indicated by the Company. The Operations Department is responsible for installing the system and testing that it works correctly. At the end of the installation, a User Name and Password will be provided to the Fleet Manager.",
        "Formação": "Training",
        "O Departamento de pós-venda assegura a formação inicial presencial, a qual será repetida em caso de necessidade. O mesmo departamento assegura também a formação à distância sobre funcionalidades específicas. Ao longo do período de vigência do contrato serão também propostas formações gratuitas presenciais de reciclagem e aperfeiçoamento na utilização da plataforma.": "The After-Sales Department provides the initial in-person training, which will be repeated if necessary. The same department also provides remote training on specific features. Throughout the term of the contract, free in-person refresher and advanced training sessions on the use of the platform will also be offered.",
        "Garantias e manutenção pós-venda": "Warranty and after-sales maintenance",
        "A Cartrack presta garantia vitalícia aos equipamentos de geolocalização e a toda a instalação, durante o período de vigência do contrato.": "Cartrack provides a lifetime warranty on the geolocation devices and on the entire installation for the duration of the contract.",
        "Em caso de aquisição do equipamento de geolocalização, por parte do cliente, a garantia é de dois anos.": "If the client purchases the geolocation device, the warranty is two years.",
        "O restante equipamento eventualmente instalado que seja fornecido por terceiros, terá a garantia prestada pelo fabricante.": "Any other equipment installed that is supplied by third parties will be covered by the manufacturer's warranty.",
        "Ficam igualmente garantidas todas as atualizações da plataforma, incluindo as novas funcionalidades que regularmente são lançadas pelo Departamento de Desenvolvimento.": "All platform updates are also guaranteed, including the new features regularly released by the Development Department.",
        "A Cartrack dispõe de um departamento de Pós-Venda, cuja missão é acompanhar os clientes no seu dia a dia, receber e tratar reclamações e comunicações de avarias, falhas do equipamento e da plataforma, elaborar relatórios, dar formação presencial e à distância, etc.": "Cartrack has an After-Sales department whose mission is to support clients in their day-to-day use, receive and handle complaints and reports of breakdowns and equipment or platform failures, prepare reports, provide in-person and remote training, etc.",
        "O serviço de Pós-Venda trabalha para resolver de imediato todos os problemas de que toma conhecimento.": "The After-Sales service works to resolve immediately any problems it becomes aware of.",
        "Os contactos deverão ser feitos através do número de telefone 808 25 35 45 ou do endereço de email": "Contact should be made by telephone on 808 25 35 45 or by email at",
        "Referências": "References",
        "As seguintes empresas de referência escolheram o sistema da Cartrack para suporte às suas decisões de gestão de frotas:": "The following leading companies have chosen the Cartrack system to support their fleet management decisions:",
        "Confidencialidade": "Confidentiality",
        "A presente proposta é confidencial, não sendo permitida a sua divulgação a terceiros, sob qualquer título, e destina-se exclusivamente à tomada de decisão pelos órgãos próprios da Empresa.": "This proposal is confidential and may not be disclosed to third parties under any title. It is intended exclusively for decision-making by the Company's own governing bodies.",
        "Agradecimento e Conclusão": "Thanks and Conclusion",
        "Queremos agradecer a oportunidade de apresentação da presente proposta, estando à vossa inteira disposição para responder a quaisquer esclarecimentos ou questões adicionais.": "We would like to thank you for the opportunity to present this proposal and remain at your complete disposal to answer any clarifications or additional questions.",
        "Na expectativa das vossas prezadas notícias, apresentamos os nossos melhores cumprimentos.": "We look forward to hearing from you and send our kind regards.",

        // Vision: executive summary and contents
        "Sumário Executivo": "Executive Summary",
        "O Cartrack Vision é uma solução de vídeo concebida para acrescentar uma camada de visibilidade, segurança e gestão de risco à operação de veículos. A solução combina câmaras, conectividade, eventos de condução, telemática e, quando contratada e tecnicamente disponível, funcionalidades de inteligência artificial.": "Cartrack Vision is a video solution designed to add a layer of visibility, safety and risk management to vehicle operations. The solution combines cameras, connectivity, driving events, telematics and, when contracted and technically available, artificial intelligence features.",
        "Para operações de transporte de passageiros, o objetivo é apoiar a prevenção e investigação de incidentes, melhorar a capacidade de resposta a eventos e criar evidência objetiva sobre determinadas ocorrências, sem transformar a videovigilância num mecanismo de controlo indiscriminado do motorista.": "For passenger transport operations, the aim is to support incident prevention and investigation, improve the ability to respond to events and create objective evidence of certain occurrences, without turning video surveillance into an indiscriminate means of controlling the driver.",
        "Conteúdo": "Contents",
        "Objetivos do Cartrack Vision": "Cartrack Vision Objectives",
        "O que é o Cartrack Vision": "What is Cartrack Vision",
        "Proposta de Valor para o Cliente": "Value Proposition for the Client",
        "Proposta Comercial": "Commercial Proposal",
        "RGPD e Proteção de Dados": "GDPR and Data Protection",
        "Inteligência Artificial e Analítica de Vídeo": "Artificial Intelligence and Video Analytics",
        "Motoristas, Relações Laborais e Utilização Responsável": "Drivers, Labour Relations and Responsible Use",
        "Enquadramento Legal - TVDE": "Legal Framework - TVDE",
        "Requisitos específicos do artigo 19.º-A": "Specific requirements of article 19-A",
        "Arquitetura Recomendada para TVDE": "Recommended Architecture for TVDE",
        "O que a Lei TVDE não significa": "What the TVDE Law does not mean",
        "Responsabilidades e Governance": "Responsibilities and Governance",
        "Referências Legais e Fontes Oficiais": "Legal References and Official Sources",
        "Nota Legal e Limitação de Responsabilidade": "Legal Notice and Limitation of Liability",

        // Vision: objectives
        "Aumentar a segurança de passageiros, motoristas e carga.": "Increase the safety of passengers, drivers and cargo.",
        "Disponibilizar evidência objetiva em caso de incidente.": "Provide objective evidence in the event of an incident.",
        "Reduzir exposição a fraude, comportamentos de risco e situações de conflito.": "Reduce exposure to fraud, risky behaviour and conflict situations.",
        "Apoiar a gestão de risco da frota através de dados e eventos.": "Support fleet risk management through data and events.",
        "Integrar vídeo e telemática numa visão operacional única.": "Integrate video and telematics into a single operational view.",
        "Reforçar processos de investigação de incidentes, sinistros e reclamações.": "Strengthen the investigation of incidents, accidents and complaints.",
        "Criar uma arquitetura orientada por privacy by design e minimização de dados.": "Build an architecture guided by privacy by design and data minimisation.",

        // Vision: what it is
        "Componente": "Component",
        "Descrição": "Description",
        "Objetivo empresarial": "Business objective",
        "Câmara frontal/exterior": "Front/exterior camera",
        "Captação da envolvente rodoviária e eventos relevantes.": "Capture of the road environment and relevant events.",
        "Segurança, contexto de sinistro e gestão de risco.": "Safety, accident context and risk management.",
        "Câmara interior": "Interior camera",
        "Captação do habitáculo, quando legalmente admissível e configurada para finalidade de segurança.": "Capture of the cabin, where legally permissible and configured for a safety purpose.",
        "Proteção de passageiros e motorista.": "Protection of passengers and driver.",
        "IA / Analítica": "AI / Analytics",
        "Deteção de determinados eventos definidos na configuração do produto.": "Detection of certain events defined in the product configuration.",
        "Identificação e priorização de comportamentos/eventos.": "Identification and prioritisation of behaviours/events.",
        "Telemática": "Telematics",
        "Localização, condução e contexto do veículo.": "Location, driving and vehicle context.",
        "Correlacionar vídeo com dinâmica operacional.": "Correlate video with operational dynamics.",
        "Plataforma": "Platform",
        "Visualização e gestão dos eventos e informação operacional.": "Viewing and management of events and operational information.",
        "Gestão centralizada da frota.": "Centralised fleet management.",
        "Armazenamento seguro": "Secure storage",
        "Gestão de gravações segundo política de retenção e controlo de acessos.": "Management of recordings according to a retention policy and access control.",
        "Proteção da informação e rastreabilidade.": "Protection of information and traceability.",

        // Vision: value proposition
        "Desafio": "Challenge",
        "Resposta Vision": "Vision response",
        "Resultado esperado": "Expected result",
        "Incidentes difíceis de esclarecer": "Incidents that are hard to clarify",
        "Evidência audiovisual associada ao evento.": "Audiovisual evidence associated with the event.",
        "Maior capacidade de apuramento factual.": "Greater ability to establish the facts.",
        "Risco de agressões/conflitos": "Risk of assaults/conflicts",
        "Vídeo orientado para segurança, quando legalmente aplicável.": "Safety-oriented video, where legally applicable.",
        "Maior proteção de passageiros e motoristas.": "Greater protection of passengers and drivers.",
        "Condução de risco": "Risky driving",
        "Eventos de condução + vídeo contextual.": "Driving events + contextual video.",
        "Apoio a programas de prevenção e formação.": "Support for prevention and training programmes.",
        "Fraude/reclamações": "Fraud/complaints",
        "Correlação entre evento, localização e vídeo.": "Correlation between event, location and video.",
        "Investigação mais objetiva.": "More objective investigation.",
        "Gestão fragmentada": "Fragmented management",
        "Integração de vídeo e telemática.": "Integration of video and telematics.",
        "Maior visibilidade operacional.": "Greater operational visibility.",

        // Vision: price notes
        "Aos valores apresentados acresce o IVA à taxa legal em vigor": "VAT at the legal rate in force will be added to the amounts shown",
        "Aos valores apresentados acresce IVA à taxa legal em vigor.": "VAT at the legal rate in force will be added to the amounts shown.",

        // Vision: GDPR
        "A imagem de pessoas identificáveis constitui dado pessoal e a gravação/armazenamento constitui tratamento de dados pessoais. A solução deve ser desenhada segundo os princípios de licitude, lealdade e transparência, limitação das finalidades, minimização, limitação da conservação, integridade e confidencialidade, bem como proteção de dados desde a conceção.": "The image of identifiable persons constitutes personal data, and recording/storing it constitutes the processing of personal data. The solution must be designed according to the principles of lawfulness, fairness and transparency, purpose limitation, minimisation, storage limitation, integrity and confidentiality, as well as data protection by design.",
        "Tema": "Topic",
        "Requisito / recomendação": "Requirement / recommendation",
        "Finalidade": "Purpose",
        "Definir por escrito finalidades concretas, especialmente segurança e investigação de incidentes.": "Define specific purposes in writing, especially safety and incident investigation.",
        "Minimização": "Minimisation",
        "Captar apenas o que seja necessário para a finalidade definida.": "Capture only what is necessary for the defined purpose.",
        "Áudio": "Audio",
        "Desativado no módulo interior TVDE previsto no artigo 19.º-A.": "Disabled in the TVDE interior module provided for in article 19-A.",
        "Transparência": "Transparency",
        "Aviso/informação clara na aplicação e no veículo, complementada por informação de privacidade.": "Clear notice/information in the app and in the vehicle, complemented by privacy information.",
        "Retenção": "Retention",
        "Aplicar prazo definido e documentado; para o vídeo interior TVDE do artigo 19.º-A, máximo legal de 30 dias salvo exceções previstas.": "Apply a defined and documented period; for TVDE interior video under article 19-A, the legal maximum is 30 days, save for the exceptions provided for.",
        "Acessos": "Access",
        "Princípio do need-to-know, perfis restritos e registo de acessos.": "Need-to-know principle, restricted profiles and access logging.",
        "Segurança": "Security",
        "Cifragem e medidas técnicas/organizativas adequadas.": "Encryption and appropriate technical/organisational measures.",
        "Direitos dos titulares": "Data subject rights",
        "Procedimento para pedidos de informação, acesso e demais direitos aplicáveis.": "Procedure for requests for information, access and other applicable rights.",
        "AIPD": "DPIA",
        "Avaliar a necessidade de uma Avaliação de Impacto sobre a Proteção de Dados, especialmente quando o tratamento possa implicar elevado risco.": "Assess the need for a Data Protection Impact Assessment, especially where the processing may entail a high risk.",
        "Subcontratação": "Subcontracting",
        "Definir responsabilidades entre cliente, Cartrack e restantes intervenientes através dos instrumentos contratuais adequados.": "Define responsibilities between the client, Cartrack and other parties through the appropriate contractual instruments.",

        // Vision: AI
        "Sempre que sejam utilizadas funcionalidades de IA, a configuração deve ser avaliada em função da finalidade concreta, do tipo de dado tratado e do impacto sobre as pessoas. O cliente deve receber informação sobre quais as funcionalidades ativas, que eventos são detetados e com que finalidade.": "Whenever AI features are used, the configuration must be assessed in light of the specific purpose, the type of data processed and the impact on individuals. The client must receive information about which features are active, which events are detected and for what purpose.",
        "Evitar funcionalidades que não sejam necessárias à finalidade de segurança acordada.": "Avoid features that are not necessary for the agreed safety purpose.",
        "Documentar os eventos/alertas utilizados no serviço.": "Document the events/alerts used in the service.",
        "Separar analítica operacional de qualquer utilização biométrica ou identificação de pessoas.": "Keep operational analytics separate from any biometric use or identification of individuals.",
        "Qualquer funcionalidade de reconhecimento facial/biometria exige análise jurídica específica; dados biométricos têm proteção reforçada no RGPD.": "Any facial recognition/biometrics feature requires specific legal analysis; biometric data enjoys enhanced protection under the GDPR.",

        // Vision: drivers and labour relations
        "Quando o veículo é utilizado por trabalhadores, o tratamento de vídeo deve ser compatível com as regras aplicáveis às relações laborais. O sistema não deve ser apresentado como ferramenta de vigilância permanente do desempenho do motorista. A finalidade e os limites de utilização devem ser definidos, comunicados e documentados.": "When the vehicle is used by employees, video processing must be compatible with the rules applicable to labour relations. The system must not be presented as a tool for permanent surveillance of the driver's performance. The purpose and the limits of use must be defined, communicated and documented.",

        // Vision: TVDE
        "A Lei n.º 59/2026, de 25 de agosto, alterou a Lei n.º 45/2018, de 10 de agosto, que estabelece o regime jurídico da atividade de transporte remunerado de passageiros em veículos de disponibilização eletrónica. A nova lei foi publicada no Diário da República em 25 de agosto de 2026 e entrou em vigor no primeiro dia do mês seguinte à publicação, ou seja, em 1 de setembro de 2026.": "Law no. 59/2026 of 25 August amended Law no. 45/2018 of 10 August, which establishes the legal framework for the paid transport of passengers in electronically hailed vehicles. The new law was published in the Diário da República on 25 August 2026 and came into force on the first day of the month following publication, that is, on 1 September 2026.",
        "Requisito legal": "Legal requirement",
        "Implicação para a solução": "Implication for the solution",
        "Funcionalidade facultativa": "Optional feature",
        "O vídeo interior não pode ser apresentado como obrigatório por defeito.": "Interior video cannot be presented as mandatory by default.",
        "Desligada por defeito": "Off by default",
        "A gravação deve iniciar-se apenas quando os requisitos legais para aquela viagem estejam cumpridos.": "Recording must start only when the legal requirements for that trip have been met.",
        "Aceitação expressa": "Express acceptance",
        "É exigida informação prévia clara e destacada e aceitação expressa do utilizador e do motorista.": "Clear, prominent prior information and express acceptance by both the user and the driver are required.",
        "Sem áudio": "No audio",
        "É proibida a captação, gravação ou tratamento de som.": "Capturing, recording or processing sound is prohibited.",
        "Alternativa sem vídeo": "Alternative without video",
        "Deve existir possibilidade de contratar viagem sem registo de vídeo, sem agravamento de preço ou penalização, ressalvada a indisponibilidade de veículo alternativo prevista na lei.": "It must be possible to book a trip without video recording, with no price increase or penalty, subject to the unavailability of an alternative vehicle as provided for by law.",
        "Sinalização": "Signage",
        "A existência de vídeo deve ser assinalada na aplicação e no interior do veículo.": "The existence of video must be indicated in the app and inside the vehicle.",
        "Responsabilidade pelo tratamento": "Responsibility for processing",
        "O gestor da plataforma que disponibilize a funcionalidade é responsável pelo tratamento das imagens, sem prejuízo das responsabilidades de outras entidades.": "The manager of the platform providing the feature is responsible for processing the images, without prejudice to the responsibilities of other entities.",
        "Cifragem e inacessibilidade": "Encryption and inaccessibility",
        "As imagens devem ser cifradas e inacessíveis ao gestor, operador, motorista e utilizador, com acesso apenas pelas autoridades competentes nos termos legais.": "The images must be encrypted and inaccessible to the manager, operator, driver and user, with access only by the competent authorities under the terms of the law.",
        "Acesso restrito e auditado": "Restricted and audited access",
        "Acessos limitados a pessoas autorizadas e registados em logs de auditoria.": "Access limited to authorised persons and recorded in audit logs.",
        "Conservação": "Retention period",
        "Máximo de 30 dias, salvo incidente comunicado ou solicitação fundamentada de autoridade competente que justifique conservação pelo período estritamente necessário.": "Maximum of 30 days, unless an incident is reported or a reasoned request from a competent authority justifies retention for the strictly necessary period.",
        "Fonte legal principal: Lei n.º 59/2026, de 25 de agosto, artigo 19.º-A, republicação da Lei n.º 45/2018. A redação oficial deve prevalecer em caso de divergência com este documento.": "Main legal source: Law no. 59/2026 of 25 August, article 19-A, republication of Law no. 45/2018. The official wording shall prevail in the event of any discrepancy with this document.",
        "Camada": "Layer",
        "Configuração recomendada": "Recommended configuration",
        "Câmara exterior": "Exterior camera",
        "Ativa segundo configuração contratada e análise de finalidade/RGPD aplicável.": "Active according to the contracted configuration and the applicable purpose/GDPR analysis.",
        "Módulo TVDE configurado de acordo com artigo 19.º-A quando integrado no modelo de plataforma aplicável.": "TVDE module configured in accordance with article 19-A when integrated into the applicable platform model.",
        "Áudio interior": "Interior audio",
        "OFF / não gravado.": "OFF / not recorded.",
        "Trigger": "Trigger",
        "Evento/viagem segundo regras do serviço; para o módulo legal TVDE, ativação por viagem após informação e aceitação expressas.": "Event/trip according to the service rules; for the legal TVDE module, activation per trip after express information and acceptance.",
        "Armazenamento": "Storage",
        "Cifrado; retenção configurada segundo finalidade e requisitos legais.": "Encrypted; retention configured according to purpose and legal requirements.",
        "Acesso": "Access",
        "Restrito; sem acesso operacional indevido às imagens do módulo TVDE previsto no artigo 19.º-A.": "Restricted; no undue operational access to the images of the TVDE module provided for in article 19-A.",
        "Auditoria": "Audit",
        "Registo dos acessos e operações relevantes.": "Log of relevant accesses and operations.",
        "Exportação": "Export",
        "Processo controlado para autoridades competentes quando legalmente solicitado.": "Controlled process for competent authorities when legally requested.",
        "Não significa que qualquer empresa possa instalar uma câmara interior e considerar automaticamente o tratamento lícito.": "It does not mean that any company can install an interior camera and automatically consider the processing lawful.",
        "Não significa que a gravação possa ser permanente ou indiscriminada para qualquer finalidade.": "It does not mean that recording may be permanent or indiscriminate for any purpose.",
        "Não autoriza captação de áudio no âmbito do artigo 19.º-A.": "It does not authorise audio capture under article 19-A.",
        "Não permite utilizar o vídeo interior para uma finalidade diferente da segurança prevista na norma.": "It does not allow interior video to be used for a purpose other than the safety purpose provided for in the law.",
        "Não elimina as obrigações decorrentes do RGPD, da Lei n.º 58/2019 e, quando aplicável, da legislação laboral.": "It does not remove the obligations arising from the GDPR, Law no. 58/2019 and, where applicable, labour legislation.",
        "Não deve ser apresentado comercialmente ao cliente como uma 'dispensa de RGPD' ou como uma autorização geral da CNPD.": "It must not be presented commercially to the client as a 'GDPR exemption' or as a general authorisation from the CNPD.",

        // Vision: responsibilities
        "Cartrack": "Cartrack",
        "Cliente / Operador / Plataforma": "Client / Operator / Platform",
        "Disponibilizar a solução conforme especificação contratada.": "Provide the solution as per the contracted specification.",
        "Definir e documentar finalidades e base legal aplicável ao tratamento sob sua responsabilidade.": "Define and document the purposes and the legal basis applicable to the processing under its responsibility.",
        "Aplicar medidas técnicas de segurança previstas na arquitetura.": "Apply the technical security measures provided for in the architecture.",
        "Garantir informação aos titulares e procedimentos internos aplicáveis.": "Ensure information is provided to data subjects and that the applicable internal procedures are in place.",
        "Disponibilizar documentação técnica e apoio à implementação.": "Provide technical documentation and implementation support.",
        "Garantir que o uso do sistema é compatível com a legislação aplicável.": "Ensure that use of the system complies with the applicable legislation.",
        "Apoiar configuração e formação.": "Support configuration and training.",
        "Gerir políticas de utilização, acessos e resposta a incidentes.": "Manage usage policies, access and incident response.",

        // Vision: references and legal notice
        "Lei n.º 59/2026, de 25 de agosto — altera e republica o regime TVDE.": "Law no. 59/2026 of 25 August — amends and republishes the TVDE regime.",
        "Lei n.º 45/2018, de 10 de agosto — regime jurídico TVDE, na redação atualmente republicada.": "Law no. 45/2018 of 10 August — TVDE legal framework, as currently republished.",
        "Lei n.º 58/2019, de 8 de agosto — execução do RGPD na ordem jurídica portuguesa.": "Law no. 58/2019 of 8 August — implementation of the GDPR in the Portuguese legal system.",
        "Regulamento (UE) 2016/679 (RGPD) — EUR-Lex.": "Regulation (EU) 2016/679 (GDPR) — EUR-Lex.",
        "CNPD — Avaliação de Impacto sobre a Proteção de Dados.": "CNPD — Data Protection Impact Assessment.",
        "CNPD — Áreas temáticas / proteção de dados.": "CNPD — Thematic areas / data protection.",
        "Este documento é uma proposta comercial e de enquadramento informativo. Não constitui parecer jurídico, opinião vinculativa da CNPD, do IMT, da AMT ou de qualquer outra autoridade. A legalidade de uma implementação concreta depende da arquitetura técnica, das funcionalidades ativas, das finalidades, dos intervenientes, da relação laboral existente e das circunstâncias específicas do tratamento.": "This document is a commercial proposal and an informational overview. It does not constitute legal advice or a binding opinion of the CNPD, the IMT, the AMT or any other authority. The lawfulness of a specific implementation depends on the technical architecture, the active features, the purposes, the parties involved, the existing employment relationship and the specific circumstances of the processing.",
        "Antes da implementação de vídeo no interior de veículos TVDE, recomenda-se validar a arquitetura final, os fluxos de ativação, informação e aceitação, a política de retenção, os perfis de acesso, os mecanismos de cifragem, a sinalética, os contratos entre intervenientes e, quando aplicável, a necessidade de AIPD.": "Before implementing video inside TVDE vehicles, it is recommended to validate the final architecture, the activation, information and acceptance flows, the retention policy, the access profiles, the encryption mechanisms, the signage, the contracts between the parties and, where applicable, the need for a DPIA.",

        // Signature block
        "Delegação Norte": "North Office"
    };

    // Dictionary keys are compared without extra spaces or NBSP.
    const norm = s => String(s || "")
        .replace(/[   ]/g, " ")
        .replace(/[‘’]/g, "'")
        .replace(/\s+/g, " ")
        .trim();

    const MAP = new Map(Object.entries(DICT).map(([pt, en]) => [norm(pt), en]));

    const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;

    // Portuguese thousands dot -> English comma ("2.100.000" -> "2,100,000").
    const num = s => String(s).replace(/\./g, ",");

    // Sentences with numbers or parts that change from proposal to proposal.
    const RULES = [
        [/^(\d+) meses$/, (_, n) => plural(n, "month", "months")],
        [/^(\d+) dias$/, (_, n) => plural(n, "day", "days")],
        [/^(\d+) anos$/, (_, n) => plural(n, "year", "years")],

        [/^Fidelização: (\d+) meses \| Validade da proposta: (\d+) dias$/,
            (_, m, d) => `Commitment: ${plural(m, "month", "months")} | Proposal validity: ${plural(d, "day", "days")}`],

        [/^A Cartrack é uma empresa líder em tecnologia de telemática aplicada à gestão e à segurança de veículos e de frotas\. Está presente em (\d+) países de (\d+) continentes, tendo o seu sistema ativo em mais de ([\d.]+) viaturas\. Em Portugal tem o sistema ativo em mais de ([\d.]+) viaturas de mais de ([\d.]+) clientes de diversos setores de atividade\.$/,
            (_, c, k, w, pv, pc) => `Cartrack is a leading telematics technology company applied to the management and safety of vehicles and fleets. It operates in ${c} countries across ${k} continents, with its system active in more than ${num(w)} vehicles. In Portugal, the system is active in more than ${num(pv)} vehicles belonging to more than ${num(pc)} clients in a variety of industries.`],

        [/^Máximo de (\d+) câmaras extras$/, (_, n) => `Maximum of ${n} extra cameras`],

        // Trackfuel rows: "Trackfuel – Tampa do depósito (2 unidades)"
        [/^Trackfuel – (.+?)(?: \((\d+) unidades?\))?$/, (_, part, n) => {
            const en = MAP.get(norm(part));
            return en ? `Trackfuel – ${en}${n ? ` (${plural(n, "unit", "units")})` : ""}` : null;
        }]
    ];

    // "- text", "* text", "**text": lead-in kept, text translated.
    const LEAD = /^([-–•*]+\s*)(.+)$/;

    // "2. Objetivos…", "9.1.Requisitos…": number kept, title translated.
    const NUMBERED = /^(\d+(?:\.\d+)*\.?\s*)(.+)$/;

    // English text for a Portuguese one, or null if there is none.
    function translateText(text) {
        const n = norm(text);
        if (!n) return null;

        if (MAP.has(n)) return MAP.get(n);

        for (const [re, fn] of RULES) {
            const m = re.exec(n);
            if (m) {
                const out = fn(...m);
                if (out) return out;
            }
        }

        const lead = LEAD.exec(n);
        if (lead) {
            const rest = translateText(lead[2]);
            if (rest) return lead[1] + rest;
        }

        const numbered = NUMBERED.exec(n);
        if (numbered) {
            const rest = translateText(numbered[2]);
            if (rest) return numbered[1] + rest;
        }

        return null;
    }

    // 9,00 € / €24,00 / 100,00 €* -> €9.00 / €24.00 / €100.00*
    const PT_PRICE = /^\s*€?\s*(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*€?\s*(\**)\s*$/;

    function translatePrice(text) {
        const m = PT_PRICE.exec(text);
        return m ? `€${m[1].replace(/\./g, ",")}.${m[2]}${m[3]}` : null;
    }

    const isBlank = t => !String(t.textContent).trim();

    function setT(t, value) {
        t.textContent = value;
        t.setAttributeNS(XML_NS, "xml:space", "preserve");
    }

    // The new text goes in the first run with text; the others are emptied.
    function writeInto(ts, value) {
        const target = ts.find(t => !isBlank(t)) || ts[0];
        ts.forEach(t => { if (t !== target) setT(t, ""); });
        setT(target, value);
    }

    function translateParagraph(p) {
        const ts = [...p.getElementsByTagNameNS(W, "t")];
        if (!ts.length) return;

        const text = ts.map(t => t.textContent).join("");
        if (!/[A-Za-zÀ-ÿ]/.test(text)) return;

        // Table of contents: the title is translated, the page number stays.
        const isToc = [...p.getElementsByTagNameNS(W, "hyperlink")]
            .some(h => /^_Toc/i.test(h.getAttributeNS(W, "anchor") || ""));

        if (isToc) {
            let last = -1;
            ts.forEach((t, i) => { if (/^\s*\d+\s*$/.test(t.textContent)) last = i; });

            const title = ts.slice(0, last < 0 ? ts.length : last);
            const en = translateText(title.map(t => t.textContent).join(""));
            if (en && title.length) writeInto(title, en);
            return;
        }

        // Reference lines end with a URL run: translate only what comes before.
        const urlIdx = ts.findIndex(t => /https?:\/\//.test(t.textContent));

        if (urlIdx >= 0) {
            const urlText = ts[urlIdx].textContent;
            const cut = urlText.search(/https?:\/\//);

            const before = ts.slice(0, urlIdx);
            const head = before.map(t => t.textContent).join("") + urlText.slice(0, cut);
            const en = translateText(head);

            if (en) {
                if (before.length) {
                    writeInto(before, en + " ");
                    setT(ts[urlIdx], urlText.slice(cut));
                } else {
                    setT(ts[urlIdx], en + " " + urlText.slice(cut));
                }
            }
            return;
        }

        const en = translateText(text);
        if (en) writeInto(ts, en);
    }

    // Translates a filled-in document (the parsed word/document.xml) in place.
    function translateDocument(doc) {
        [...doc.getElementsByTagNameNS(W, "t")].forEach(t => {
            const en = translatePrice(t.textContent);
            if (en) setT(t, en);
        });

        [...doc.getElementsByTagNameNS(W, "p")].forEach(translateParagraph);
    }

    // For the tests: dictionary keys and the text lookup.
    root.CTI18n = { translateDocument, translateText, translatePrice, DICT };

})(globalThis);
