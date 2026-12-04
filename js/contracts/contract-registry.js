/*
 * Maps each AcroForm field of the contract PDFs in templates/contracts/ to a
 * contract value. Field names are the real ones from the templates:
 *   fleet:    Contrato Fleet.pdf (Modelo 1.4), companies
 *   carwatch: Contrato Carwatch.pdf, private clients, cars
 *   mota:     Contrato Mota.pdf, private clients, motorbikes
 *
 * Besides textFields a template can define:
 *   formTexts(values)  -> { field: text }, computed values
 *   formChecks(values) -> { checkbox: true/false }
 *   vehicles.checkboxes(n) + vehicles.vehicleChecks(vehicle) for each row of
 *   the vehicle table.
 * Without vehicles.annexCheckbox there are no annex sheets and the number of
 * vehicles is capped by the PDF rows.
 *
 * PDF fields not listed here are left as in the template, to be filled in by
 * hand. Fleet: agent, rental mode, equipment cost (without Trackfuel), other
 * peripherals, sticker, comments (when there's no Vision), secondary contact
 * numbers, place, signatures and the vehicles' kill-switch outline. Private:
 * date, place, signatures, remarks, secondary number and contact passwords.
 *
 * To add a field: put "PDF field name": "valueKey" in textFields and add that
 * key in buildContractValues() (contracts.js).
 *
 * The vehicle table mapping was checked against the field positions in the PDF.
 */

(function (root) {
    "use strict";

    // "JOÃO DA SILVA" -> "João Da Silva" (downloaded file name).
    const titleCase = value =>
        String(value ?? "")
            .toLocaleLowerCase("pt-PT")
            .replace(/(^|[^\p{L}])(\p{L})/gu, (match, before, letter) => before + letter.toLocaleUpperCase("pt-PT"));

    // "8,50" -> "8,50 € + IVA" (Carwatch price table).
    const priceText = value => {
        const text = String(value ?? "").trim();
        return text ? `${text} € + IVA` : "";
    };

    // "09:30" -> ["09", "30"]
    const splitTime = value => (/^\d{2}:\d{2}$/.test(String(value || "")) ? value.split(":") : ["", ""]);

    // Client fields shared by the private templates (Carwatch and Mota).
    // Date, place, signatures and remarks are left for the client.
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

    // Private emergency contacts. Secondary number and passwords (Carwatch) are
    // left for the client.
    const PRIVATE_EMERGENCY = {
        rows: 3,
        columns: { name: "Nom{n}", relation: "Rel{n}", phone: "NP{n}" }
    };

    const REGISTRY = {
        // Empresa / Frota (templates/contracts/Contrato Fleet.pdf)
        fleet: {
            id: "fleet",
            name: "Empresa / Frota",
            file: "templates/contracts/Contrato Fleet.pdf",

            downloadName: company => `Contrato Cartrack - ${titleCase(company)}.pdf`,

            // PDF text field -> contract value key.
            textFields: {
                // Page 1: special conditions and client details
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

                // Conditions and peripherals
                "Serviço Mensal": "monthly",              // monthly per vehicle
                "Custo da Instalação": "installation",    // 0,00 € when no add-on has an installation cost
                "Custo do Equipamento": "equipment",      // Trackfuel equipment per vehicle (empty without Trackfuel)
                "Texto5": "canbus",                       // "Canbus" row (OFERTA with CTG3 + CAN)
                "Identificação de condutor": "didText",   // DID (OFERTA)
                "Imobilização de viatura": "immobilizerText",
                "Sensor de porta": "doorSensorText",      // Dual Vision AI with door sensor

                // Vision values (installation, extra cameras…); empty without Vision.
                "Comentários": "comments",

                // Dates (pages 1, 2 and 4: "Data", "Data_2", "untitled1") stay blank for
                // the client to fill in.
            },

            // Multi-line fields (text wraps and shrinks to fit).
            multilineFields: { "Comentários": 8 },

            // Free "Outros" peripheral rows (page 1): [name field, value field].
            // Used by the tachograph, the "Outro" add-on and the Vision extra camera, in
            // that order. Names are right-aligned like the other equipment.
            otherExtraSlots: [
                ["OutrosRow1", "Texto1"],
                ["OutrosRow1_2", "Texto3"],
                ["OutrosRow2", "Texto2"],
                ["OutrosRow2_2", "Texto4"]
            ],

            // Emergency contacts (page 1). Careful: "Relação  Posição" has two spaces in
            // the PDF field name.
            emergencyContacts: {
                rows: 3,
                columns: {
                    name: "NomeRow{n}",
                    relation: "Relação  PosiçãoRow{n}",
                    phone: "N PrioritárioRow{n}"
                }
            },

            // Term: tick one box, clear the others.
            termCheckboxes: {
                "12": "Check Box10",
                "24": "Check Box11",
                "36": "Check Box12",
                "48": "Check Box13"
            },

            // Vehicle table on page 2 ({n} = 1, 2, …).
            vehicles: {
                rows: 21,
                columns: {
                    matricula: "MatrículaRow{n}",
                    marca: "MarcaRow{n}",
                    modelo: "ModeloRow{n}",
                    ano: "AnoRow{n}",
                    cor: "CorRow{n}",
                    // "Outros — Indique Tipologia" column
                    tipologiaText: "Indique TipologiaRow{n}"
                },

                // "Tipos de Periféricos — Outros" column: the vehicle's add-ons (TACÓGRAFO,
                // IMOB. REMOTA…); with CTG3 + CAN only the CAN column. Rows 1 and 2 are called
                // OutrosRow1_3 and OutrosRow2_3 in the PDF (OutrosRow1/2 are page 1 fields).
                peripheralsField: n => (n <= 2 ? `OutrosRow${n}_3` : `OutrosRow${n}`),

                // Row checkboxes are named untitled129, 130, … in the PDF (8 per row, in
                // column order).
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

                // Checkbox state per vehicle (keys from checkboxes(n)). Kill-switch outlines
                // are filled in by hand.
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

                // Annex sheets (more than 21 vehicles) go after this page (index 0).
                annexAfterPageIndex: 1
            },

            fontSize: 9,
            vehicleFontSize: 8
        },

        // Private, car (templates/contracts/Contrato Carwatch.pdf). Page 1: client,
        // plan price table, 5 vehicles (plan and term each), contacts and IBAN.
        carwatch: {
            id: "carwatch",
            name: "Particular — Carro (Carwatch)",
            file: "templates/contracts/Contrato Carwatch.pdf",

            // Private: first and last name only ("Kaíke Prado").
            downloadName: client => `Contrato Cartrack Carwatch - ${titleCase(root.CTUtils.firstLastName(client))}.pdf`,

            textFields: { ...PRIVATE_CLIENT_FIELDS },

            // Price table (Quick Base / Silver / Gold columns):
            // PF = monthly on 36 months; CEI = installation on 12; SM = monthly on 12.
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

                // 5 boxes per row ("Check Box1" … "Check Box25"):
                // Quick Base, Quick Silver, Quick Gold, 36 months, 12 months.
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

        // Private, motorbike (templates/contracts/Contrato Mota.pdf). Page 1: client,
        // term option (4 columns of 3 boxes), installation type, alert window,
        // 3 motorbikes and contacts. Page 2: IBAN.
        mota: {
            id: "mota",
            name: "Particular — Mota",
            file: "templates/contracts/Contrato Mota.pdf",

            // Private: first and last name only ("Kaíke Prado").
            downloadName: client => `Contrato Cartrack Mota - ${titleCase(root.CTUtils.firstLastName(client))}.pdf`,

            textFields: { ...PRIVATE_CLIENT_FIELDS },

            // Temporary alert hours (h / m); empty with "24 horas por dia".
            formTexts: values => {
                const scheduled = values.conditions?.alerts === "horario";
                const [startH, startM] = scheduled ? splitTime(values.conditions.alertStart) : ["", ""];
                const [endH, endM] = scheduled ? splitTime(values.conditions.alertEnd) : ["", ""];

                return { hi: startH, hi2: startM, hf: endH, hf2: endM };
            },

            formChecks: values => {
                const conditions = values.conditions || {};

                // Each option has 3 boxes in its column (term, installation, monthly).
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

                checks.cb = conditions.battery === "com";          // with direct battery connection
                checks.sb = conditions.battery === "sem";          // without direct battery connection
                checks["24h2"] = conditions.alerts !== "horario";  // 24 hours a day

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
