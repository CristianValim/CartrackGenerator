/* ============================================================
   CARTRACK — CONTRATOS / VALIDAÇÃO DAS VIATURAS

   Decide quando mostrar avisos nos campos Matrícula e Modelo
   e qual o texto do aviso.

   Regra (v2.0.4): os avisos não aparecem por defeito. Só surgem
   quando:
   - a confiança OCR do campo é inferior a 75%; ou
   - a viatura é provisória (DUA sem matrícula reconhecida),
     no campo Matrícula.

   Funções puras (sem DOM).

   Depende de: CTValidators
   Global exposto: CTContractValidation
   ============================================================ */

(function (root) {
    "use strict";

    const OCR_CONFIDENCE_THRESHOLD = 75;

    // Campos com aviso de confirmação.
    const WARNING_FIELDS = ["matricula", "modelo"];

    function isLowConfidence(vehicle, field) {
        const value = vehicle?.ocrConfidence?.[field];
        return Number.isFinite(value) && value < OCR_CONFIDENCE_THRESHOLD;
    }

    /** O campo deve mostrar aviso? */
    function needsWarning(vehicle, field) {
        if (!WARNING_FIELDS.includes(field)) return false;
        if (field === "matricula" && vehicle?.duaReview) return true;
        return isLowConfidence(vehicle, field);
    }

    /** Texto do aviso para o valor atual do campo. */
    function warningText(field, value, isProvisional = false) {
        const current = String(value || "").trim();

        if (field === "matricula") {
            if (!current) {
                return isProvisional
                    ? "A matrícula não foi reconhecida pelo OCR. Confirme o campo A do DUA e introduza-a manualmente."
                    : "Matrícula por preencher. Confirme-a no DUA antes de concluir o contrato.";
            }

            if (!root.CTValidators.isValidPortuguesePlate(current)) {
                return "A matrícula pode estar incorreta. Confirme os caracteres e o formato no DUA.";
            }

            return "Confirme a matrícula no DUA: o OCR pode confundir, por exemplo, O/0 e I/1.";
        }

        if (field === "modelo") {
            if (!current) {
                return "Modelo não identificado no DUA. Confirme o campo D.3 e preencha-o manualmente.";
            }

            if (current.length > 35 || !/^[A-Z0-9À-Ý][A-Z0-9À-Ý .\-/]{0,34}$/i.test(current)) {
                return "O modelo reconhecido pode estar incorreto. Confirme-o no campo D.3 do DUA.";
            }

            return "Confirme se o modelo corresponde exatamente ao campo D.3 do DUA.";
        }

        return "";
    }

    /** Aviso a mostrar ("" = sem aviso). */
    function warningFor(vehicle, field) {
        return needsWarning(vehicle, field)
            ? warningText(field, vehicle[field], Boolean(vehicle.duaReview))
            : "";
    }

    /* ------------------------------------------------------------
       VERIFICAÇÃO ANTES DE GERAR O CONTRATO PDF
       ------------------------------------------------------------ */

    const VEHICLE_DATA_FIELDS = ["matricula", "marca", "modelo", "ano", "cor"];
    const VEHICLE_LABELS = { marca: "marca", modelo: "modelo", ano: "ano", cor: "cor" };

    const isEmptyVehicle = vehicle =>
        VEHICLE_DATA_FIELDS.every(field => !String(vehicle[field] || "").trim());

    /**
     * values: valores do contrato (ver buildContractValues em contracts.js);
     *         values.vehicles inclui o número do cartão (vehicle.number).
     *
     * Devolve { errors, warnings }:
     *   errors   — impedem a geração;
     *   warnings — pedem confirmação antes de gerar.
     */
    function checkContract(values) {
        const errors = [];
        const warnings = [];
        const V = root.CTValidators;
        const has = key => String(values[key] || "").trim() !== "";

        // Cliente
        if (!has("company")) errors.push("Falta o nome da empresa.");

        if (!has("nif")) errors.push("Falta o NIF.");
        else if (!V.isValidPortugueseNif(values.nif)) errors.push("O NIF não é válido (dígito de controlo).");

        if (!has("street")) errors.push("Falta a morada.");

        if (!has("postalCode")) errors.push("Falta o código postal.");
        else if (!/^\d{4}-\d{3}$/.test(String(values.postalCode).trim())) {
            errors.push("O código postal deve ter o formato 0000-000.");
        }

        if (!has("locality")) errors.push("Falta a localidade.");

        if (has("iban") && !V.isValidIban(values.iban)) {
            errors.push("O IBAN não é válido (comprimento ou dígito de controlo).");
        }

        if (!has("iban")) warnings.push("Sem IBAN: o débito em conta fica por preencher.");
        if (!has("mobile") && !has("landline")) warnings.push("Sem telefone.");

        if (!has("email")) warnings.push("Sem e-mail.");
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email).trim())) {
            warnings.push("O e-mail parece incorreto.");
        }

        // Preço mensal de cada serviço usado pelas viaturas
        const Services = root.CTContractServices;

        (values.serviceIds || []).forEach(id => {
            const price = Services.parsePrice(values.prices?.[id]);
            const label = Services.getService(id).label;

            if (Number.isNaN(price)) errors.push(`Indica um valor mensal válido para o serviço ${label}.`);
        });

        // Serviços adicionais
        const extras = values.extras || {};

        ["did", "tacografo", "imobilizacao"].forEach(id => {
            if (extras[id]?.enabled && Number.isNaN(Services.parsePrice(extras[id].price))) {
                errors.push(`Indica um valor válido para o adicional ${Services.EXTRAS[id].label}.`);
            }
        });

        if (extras.outro?.enabled) {
            if (!String(extras.outro.name || "").trim()) errors.push("O adicional \"Outro\" não tem nome.");
            if (Number.isNaN(Services.parsePrice(extras.outro.price))) errors.push("O adicional \"Outro\" não tem um valor válido.");
        }

        // DID, Tacógrafo e Outro só com serviço com CAN (CTG3 + CAN)
        const requiredBy = Services.canRequiredBy(extras);
        const withoutCan = (values.vehicles || []).filter(vehicle => !vehicle.can);

        if (requiredBy.length && withoutCan.length) {
            errors.push(
                `${requiredBy.map(id => Services.EXTRAS[id].short || "Outro").join(", ")} exige CTG3 + CAN; ` +
                `muda o serviço de: ${withoutCan.map(vehicle => `Viatura ${vehicle.number}`).join(", ")}.`
            );
        }

        // Contactos de emergência (o PDF tem 3 linhas)
        const contacts = values.emergencyContacts || [];

        if (!contacts.some(contact => contact.manager)) {
            warnings.push("Sem gerente: a 1.ª linha dos contactos de emergência fica para os contactos adicionados.");
        }

        contacts.filter(contact => !contact.manager).forEach((contact, index) => {
            const label = `Contacto adicional ${index + 1}`;

            if (!contact.name) warnings.push(`${label}: sem nome.`);
            if (!contact.phone) warnings.push(`${label}${contact.name ? ` (${contact.name})` : ""}: sem número.`);
        });

        const manager = contacts.find(contact => contact.manager);

        if (manager && !String(manager.phone || "").trim()) {
            warnings.push("Contacto de emergência do gerente sem telefone (preenche o telefone da empresa).");
        }

        if (contacts.length > 3) {
            warnings.push(
                `Só cabem 3 contactos de emergência no PDF; ficam de fora: ${contacts.slice(3).map(c => c.name || "sem nome").join(", ")}.`
            );
        }

        // Viaturas
        const vehicles = values.vehicles || [];

        if (!vehicles.length) errors.push("Não há viaturas no contrato.");

        vehicles.forEach(vehicle => {
            const label = `Viatura ${vehicle.number}`;

            if (vehicle.duaReview || !String(vehicle.matricula || "").trim()) {
                errors.push(`${label}: falta a matrícula (confirma-a no DUA).`);
            } else if (!V.isValidPortuguesePlate(vehicle.matricula)) {
                errors.push(`${label}: a matrícula ${vehicle.matricula} não tem um formato válido.`);
            }

            const missing = Object.keys(VEHICLE_LABELS).filter(field => !String(vehicle[field] || "").trim());
            if (missing.length) {
                warnings.push(`${label}: sem ${missing.map(field => VEHICLE_LABELS[field]).join(", ")}.`);
            }

            if (!vehicle.tipologia) {
                warnings.push(`${label}: sem tipologia (ligeiro/pesado, mercadorias/passageiros ou outros).`);
            } else if (vehicle.tipologia === "outros" && !String(vehicle.tipologiaOutros || "").trim()) {
                warnings.push(`${label}: tipologia "Outros" sem descrição.`);
            }

            const pending = WARNING_FIELDS.filter(field => isLowConfidence(vehicle, field));
            if (pending.length) {
                warnings.push(
                    `${label}: ${pending.join(" e ").replace("matricula", "matrícula")} ` +
                    "com leitura OCR por confirmar."
                );
            }
        });

        return { errors, warnings };
    }

    root.CTContractValidation = {
        OCR_CONFIDENCE_THRESHOLD,
        WARNING_FIELDS,
        warningFor,
        isLowConfidence,
        isEmptyVehicle,
        checkContract
    };

})(globalThis);
