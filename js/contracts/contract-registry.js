/* ============================================================
   CARTRACK — CONTRATOS / MODELOS DE CONTRATO PDF

   Liga cada campo AcroForm do PDF a um valor do contrato.
   Os nomes dos campos são os reais de
   templates/contracts/Contrato Fleet.pdf (Modelo 1.4).

   Campos do PDF que NÃO estão aqui ficam como no modelo,
   para serem preenchidos à mão no PDF (o formulário continua
   editável): Agente, Modalidade (Aluguer), custo do
   equipamento, restantes periféricos, autocolante, nº
   secundário dos contactos, local, assinaturas e contorno
   do corta-corrente das viaturas.

   Para acrescentar um campo: juntar "Nome do campo no PDF":
   "chaveDoValor" em textFields e criar essa chave em
   buildContractValues() (contracts.js).

   Mapa da tabela de viaturas verificado pelas posições dos
   campos no PDF (Modelo 1.4).

   Global exposto: CTContractRegistry
   ============================================================ */

(function (root) {
    "use strict";

    const REGISTRY = {
        fleet: {
            id: "fleet",
            name: "Empresa / Frota",
            file: "templates/contracts/Contrato Fleet.pdf",

            /** Nome do ficheiro descarregado. */
            downloadName: company => {
                const formattedCompany = String(company ?? "")
                    .toLocaleLowerCase("pt-PT")
                    .replace(/\b\p{L}/gu, letter => letter.toLocaleUpperCase("pt-PT"));

                return `Contrato Cartrack - ${formattedCompany}.pdf`;
            },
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
                "Custo da Instalação": "installation",    // € 0,00 se nenhum adicional tiver instalação
                "Texto5": "canbus",                       // linha "Canbus" (OFERTA com CTG3 + CAN)
                "Identificação de condutor": "didText",   // DID (OFERTA)
                "Imobilização de viatura": "immobilizerText",

                // As datas (páginas 1, 2 e 4: "Data", "Data_2", "untitled1")
                // ficam em branco, para o cliente preencher.
            },

            // Linhas livres "Outros" dos periféricos (página 1): [campo do nome, campo do valor].
            // Usadas pelo Tacógrafo e pelo adicional "Outro", por esta ordem.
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

                // "Marcar se a listagem de Veículos for preenchida em folha Anexa"
                annexCheckbox: "Check Box14",

                // As folhas anexas (mais de 21 viaturas) entram depois desta página (índice 0).
                annexAfterPageIndex: 1
            },

            fontSize: 9,
            vehicleFontSize: 8
        }
    };

    const get = id => REGISTRY[id] || null;

    root.CTContractRegistry = { REGISTRY, get };

})(globalThis);
