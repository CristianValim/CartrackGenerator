/* ============================================================
   CARTRACK — CONTRATOS / MODELOS DE CONTRATO PDF

   Liga cada campo AcroForm do PDF a um valor do contrato.
   Os nomes dos campos são os reais dos modelos em
   templates/contracts/:
   - fleet:    Contrato Fleet.pdf (Modelo 1.4) — empresas;
   - carwatch: Contrato Carwatch.pdf — particulares, carros;
   - mota:     Contrato Mota.pdf — particulares, motociclos.

   Cada modelo pode ter, além de textFields:
   - formTexts(values)  -> { campo: texto } calculados;
   - formChecks(values) -> { caixa: true/false };
   - vehicles.checkboxes(n) + vehicles.vehicleChecks(viatura)
     para as caixas de cada linha da tabela de viaturas.
   Sem vehicles.annexCheckbox não há folhas anexas: o número de
   viaturas fica limitado às linhas do PDF.

   Campos do PDF que NÃO estão aqui ficam como no modelo,
   para serem preenchidos à mão no PDF (o formulário continua
   editável). Fleet: Agente, Modalidade (Aluguer), custo do
   equipamento (sem Trackfuel), restantes periféricos, autocolante, comentários
   (quando não há serviços Vision), nº
   secundário dos contactos, local, assinaturas e contorno
   do corta-corrente das viaturas. Particulares: data, local,
   assinaturas, observações, nº secundário e passwords dos
   contactos de emergência.

   Para acrescentar um campo: juntar "Nome do campo no PDF":
   "chaveDoValor" em textFields e criar essa chave em
   buildContractValues() (contracts.js).

   Mapa da tabela de viaturas verificado pelas posições dos
   campos no PDF.

   Global exposto: CTContractRegistry
   ============================================================ */

(function (root) {
    "use strict";

    /** "JOÃO DA SILVA" -> "João Da Silva" (nome do ficheiro descarregado). */
    const titleCase = value =>
        String(value ?? "")
            .toLocaleLowerCase("pt-PT")
            .replace(/(^|[^\p{L}])(\p{L})/gu, (match, before, letter) => before + letter.toLocaleUpperCase("pt-PT"));

    /** "8,50" -> "8,50 € + IVA" (quadro de preços do Carwatch). */
    const priceText = value => {
        const text = String(value ?? "").trim();
        return text ? `${text} € + IVA` : "";
    };

    /** "09:30" -> ["09", "30"]. */
    const splitTime = value => (/^\d{2}:\d{2}$/.test(String(value || "")) ? value.split(":") : ["", ""]);

    // Campos do cliente comuns aos modelos de particulares (Carwatch e Mota).
    // Data, Local, assinaturas e observações ficam para o cliente preencher.
    const PRIVATE_CLIENT_FIELDS = {
        "GestorDeConta": "accountManager",
        "Nome": "company",
        "Morada": "street",
        "CodPostal1": "postalCode",
        "CodPostal2": "locality",
        "Contribuinte": "nif",
        "Telemóvel": "mobile",
        "EmailFatura": "invoiceEmail",
        "EmailAlertas": "email",
        "IBAN": "iban"
    };

    // Contactos de emergência dos particulares. O Nº secundário e as
    // passwords (Carwatch) ficam para o cliente preencher.
    const PRIVATE_EMERGENCY = {
        rows: 3,
        columns: { name: "Nom{n}", relation: "Rel{n}", phone: "NP{n}" }
    };

    const REGISTRY = {
        /* --------------------------------------------------------
           EMPRESA / FROTA (templates/contracts/Contrato Fleet.pdf)
           -------------------------------------------------------- */
        fleet: {
            id: "fleet",
            name: "Empresa / Frota",
            file: "templates/contracts/Contrato Fleet.pdf",

            /** Nome do ficheiro descarregado. */
            downloadName: company => `Contrato Cartrack - ${titleCase(company)}.pdf`,

            // Campo de texto do PDF -> chave dos valores do contrato.
            textFields: {
                // Página 1 — condições particulares e dados do cliente
                "Gestor de Conta": "accountManager",
                "Nome": "company",
                "Morada": "street",
                "Código Postal": "postalCode",
                "Localidade": "locality",
                "NIF": "nif",
                "Telemóvel": "mobile",
                "Telefone Fixo": "landline",
                "EMail para comunicações e alertas": "email",
                "EMail p envio de fatura electrónica": "invoiceEmail",
                "IBAN": "iban",

                // Condições e periféricos
                "Serviço Mensal": "monthly",              // valor mensal por viatura
                "Custo da Instalação": "installation",    // 0,00 € se nenhum adicional tiver instalação
                "Custo do Equipamento": "equipment",      // equipamento Trackfuel por viatura (vazio sem Trackfuel)
                "Texto5": "canbus",                       // linha "Canbus" (OFERTA com CTG3 + CAN)
                "Identificação de condutor": "didText",   // DID (OFERTA)
                "Imobilização de viatura": "immobilizerText",
                "Sensor de porta": "doorSensorText",      // Dual Vision AI com sensor de porta

                // Valores do Vision (instalação, câmaras extra…); vazio sem Vision.
                "Comentários": "comments",

                // As datas (páginas 1, 2 e 4: "Data", "Data_2", "untitled1")
                // ficam em branco, para o cliente preencher.
            },

            // Campos com várias linhas (o texto é quebrado e a letra reduzida até caber).
            multilineFields: { "Comentários": 8 },

            // Linhas livres "Outros" dos periféricos (página 1): [campo do nome, campo do valor].
            // Usadas pelo Tacógrafo, pelo adicional "Outro" e pela câmara extra (Vision), por esta ordem.
            // O nome fica alinhado à direita, como os restantes equipamentos.
            otherExtraSlots: [
                ["OutrosRow1", "Texto1"],
                ["OutrosRow1_2", "Texto3"],
                ["OutrosRow2", "Texto2"],
                ["OutrosRow2_2", "Texto4"]
            ],

            // Contactos em casos de emergência (página 1). Atenção: "Relação  Posição"
            // tem dois espaços no nome do campo do PDF.
            emergencyContacts: {
                rows: 3,
                columns: {
                    name: "NomeRow{n}",
                    relation: "Relação  PosiçãoRow{n}",
                    phone: "N PrioritárioRow{n}"
                }
            },

            // Período de fidelização: caixa a assinalar (as outras ficam desmarcadas).
            termCheckboxes: {
                "12": "Check Box10",
                "24": "Check Box11",
                "36": "Check Box12",
                "48": "Check Box13"
            },

            // Tabela de viaturas da página 2 ({n} = 1, 2, …).
            vehicles: {
                rows: 21,
                columns: {
                    matricula: "MatrículaRow{n}",
                    marca: "MarcaRow{n}",
                    modelo: "ModeloRow{n}",
                    ano: "AnoRow{n}",
                    cor: "CorRow{n}",
                    // Coluna "Outros — Indique Tipologia"
                    tipologiaText: "Indique TipologiaRow{n}"
                },

                // Coluna "Tipos de Periféricos — Outros": adicionais da viatura
                // (TACÓGRAFO, IMOB. REMOTA…); com CTG3 + CAN só a coluna CAN.
                // No PDF as linhas 1 e 2 chamam-se OutrosRow1_3 e OutrosRow2_3
                // (OutrosRow1/2 são campos da página 1).
                peripheralsField: n => (n <= 2 ? `OutrosRow${n}_3` : `OutrosRow${n}`),

                // Caixas de cada linha. No PDF chamam-se untitled129, 130, …
                // (8 por linha, por esta ordem de colunas).
                checkboxes: n => {
                    const first = 129 + 8 * (n - 1);
                    const name = offset => `untitled${first + offset}`;

                    return {
                        "ligeiro-merc": name(0),
                        "ligeiro-pass": name(1),
                        "pesado-merc": name(2),
                        "pesado-pass": name(3),
                        contornoCartrack: name(4),
                        contornoCliente: name(5),
                        can: name(6),
                        did: name(7)
                    };
                },

                // Estado das caixas de cada viatura (chaves de checkboxes(n)).
                // Os contornos do corta-corrente ficam para preencher à mão.
                vehicleChecks: vehicle => ({
                    "ligeiro-merc": vehicle.tipologia === "ligeiro-merc",
                    "ligeiro-pass": vehicle.tipologia === "ligeiro-pass",
                    "pesado-merc": vehicle.tipologia === "pesado-merc",
                    "pesado-pass": vehicle.tipologia === "pesado-pass",
                    can: Boolean(vehicle.can),
                    did: Boolean(vehicle.did)
                }),

                // "Marcar se a listagem de Veículos for preenchida em folha Anexa"
                annexCheckbox: "Check Box14",

                // As folhas anexas (mais de 21 viaturas) entram depois desta página (índice 0).
                annexAfterPageIndex: 1
            },

            fontSize: 9,
            vehicleFontSize: 8
        },

        /* --------------------------------------------------------
           PARTICULAR — CARRO (templates/contracts/Contrato Carwatch.pdf)
           Página 1: cliente, quadro de preços dos planos, 5 viaturas
           (plano e tempo de contrato por viatura), contactos e IBAN.
           -------------------------------------------------------- */
        carwatch: {
            id: "carwatch",
            name: "Particular — Carro (Carwatch)",
            file: "templates/contracts/Contrato Carwatch.pdf",

            // Particular: só o primeiro e o último nome ("Kaíke Prado").
            downloadName: client => `Contrato Cartrack Carwatch - ${titleCase(root.CTUtils.firstLastName(client))}.pdf`,

            textFields: { ...PRIVATE_CLIENT_FIELDS },

            /**
             * Quadro de preços (colunas Quick Base / Silver / Gold):
             * PF = mensalidade 36 meses; CEI = instalação 12 meses; SM = mensalidade 12 meses.
             */
            formTexts: values => {
                const texts = {};
                const prices = values.conditions?.prices || {};

                ["base", "silver", "gold"].forEach((plan, index) => {
                    const n = index + 1;
                    texts[`PF${n}`] = priceText(prices[plan]?.m36);
                    texts[`CEI${n}`] = priceText(prices[plan]?.i12);
                    texts[`SM${n}`] = priceText(prices[plan]?.m12);
                });

                return texts;
            },

            emergencyContacts: PRIVATE_EMERGENCY,

            vehicles: {
                rows: 5,
                columns: {
                    matricula: "Matr{n}",
                    marca: "Marc{n}",
                    modelo: "Mod{n}",
                    ano: "Ano{n}",
                    cor: "Cor{n}"
                },

                // 5 caixas por linha ("Check Box1" … "Check Box25"):
                // Quick Base, Quick Silver, Quick Gold, 36 meses, 12 meses.
                checkboxes: n => {
                    const first = 1 + 5 * (n - 1);
                    const name = offset => `Check Box${first + offset}`;

                    return { base: name(0), silver: name(1), gold: name(2), "36": name(3), "12": name(4) };
                },

                vehicleChecks: vehicle => ({
                    base: vehicle.planId === "base",
                    silver: vehicle.planId === "silver",
                    gold: vehicle.planId === "gold",
                    "36": vehicle.termId === "36",
                    "12": vehicle.termId === "12"
                })
            },

            fontSize: 9,
            vehicleFontSize: 8
        },

        /* --------------------------------------------------------
           PARTICULAR — MOTA (templates/contracts/Contrato Mota.pdf)
           Página 1: cliente, opção de fidelização (4 colunas com 3
           caixas cada), tipo de instalação, janela de alertas,
           3 motociclos e contactos. Página 2: IBAN.
           -------------------------------------------------------- */
        mota: {
            id: "mota",
            name: "Particular — Mota",
            file: "templates/contracts/Contrato Mota.pdf",

            // Particular: só o primeiro e o último nome ("Kaíke Prado").
            downloadName: client => `Contrato Cartrack Mota - ${titleCase(root.CTUtils.firstLastName(client))}.pdf`,

            textFields: { ...PRIVATE_CLIENT_FIELDS },

            // Horas dos alertas temporários (h / m); vazias com "24 horas por dia".
            formTexts: values => {
                const horario = values.conditions?.alerts === "horario";
                const [startH, startM] = horario ? splitTime(values.conditions.alertStart) : ["", ""];
                const [endH, endM] = horario ? splitTime(values.conditions.alertEnd) : ["", ""];

                return { hi: startH, hi2: startM, hf: endH, hf2: endM };
            },

            formChecks: values => {
                const conditions = values.conditions || {};

                // Cada opção tem 3 caixas na sua coluna (fidelização, instalação, mensalidade).
                const OPTIONS = {
                    "12": ["121", "122", "123"],
                    "24": ["241", "242", "243"],
                    "36": ["361", "362", "363"],
                    "36-sem-instalacao": ["3611", "3622", "3633"]
                };

                const checks = {};

                Object.entries(OPTIONS).forEach(([option, names]) => {
                    names.forEach(name => { checks[name] = conditions.option === option; });
                });

                checks.cb = conditions.battery === "com";          // Com ligação direta na bateria
                checks.sb = conditions.battery === "sem";          // Sem ligação direta na bateria
                checks["24h2"] = conditions.alerts !== "horario";  // 24 horas por dia

                return checks;
            },

            emergencyContacts: PRIVATE_EMERGENCY,

            vehicles: {
                rows: 3,
                columns: {
                    matricula: "Matr{n}",
                    marca: "Marc{n}",
                    modelo: "Mod{n}",
                    ano: "Ano{n}"
                }
            },

            fontSize: 9,
            vehicleFontSize: 8
        }
    };

    const get = id => REGISTRY[id] || null;

    root.CTContractRegistry = { REGISTRY, get };

})(globalThis);
