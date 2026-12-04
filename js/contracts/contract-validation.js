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

   checkContract() depende do modelo (values.template): nos
   particulares (Carwatch, Mota) não há gerente nem tipologia, a
   Mota não tem cor, e o número de viaturas fica limitado às
   linhas do PDF (values.maxVehicles).

   Depende de: CTValidators, CTContractServices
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
     *         values.vehicles inclui o número do cartão (vehicle.number) e o id.
     *
     * Devolve { errors, warnings, issues }:
     *   errors   — textos que impedem a geração;
     *   warnings — textos que pedem confirmação antes de gerar;
     *   issues   — [{ level: "error" | "warning", message, target }], onde
     *              target é o id do elemento a mostrar (campo ou secção) ou
     *              "vehicle:<id da viatura>[:<campo>]".
     */
    function checkContract(values) {
        const issues = [];
        const collector = level => ({
            push: (message, target = "") => issues.push({ level, message, target })
        });
        const errors = collector("error");
        const warnings = collector("warning");

        const V = root.CTValidators;
        const has = key => String(values[key] || "").trim() !== "";
        const Services = root.CTContractServices;
        const template = Services.getTemplate(values.template);
        // Cliente pessoa: particulares e Empresa / Frota em modo particular (sem gerente).
        const person = values.person ?? template.private;

        // Cliente
        if (!has("company")) {
            errors.push(person ? "Falta o nome do cliente." : "Falta o nome da empresa.", "contractCompany");
        }

        if (!has("nif")) errors.push("Falta o NIF.", "contractNif");
        else if (!V.isValidPortugueseNif(values.nif)) errors.push("O NIF não é válido (dígito de controlo).", "contractNif");

        if (!has("street")) errors.push("Falta a morada.", "contractStreet");

        if (!has("postalCode")) errors.push("Falta o código postal.", "contractPostalCode");
        else if (!/^\d{4}-\d{3}$/.test(String(values.postalCode).trim())) {
            errors.push("O código postal deve ter o formato 0000-000.", "contractPostalCode");
        }

        if (!has("locality")) errors.push("Falta a localidade.", "contractLocality");

        if (has("iban") && !V.isValidIban(values.iban)) {
            errors.push("O IBAN não é válido (comprimento ou dígito de controlo).", "contractIban");
        }

        if (!has("iban")) warnings.push("Sem IBAN: o débito em conta fica por preencher.", "contractIban");
        if (!has("mobile") && !has("landline")) warnings.push("Sem telefone.", "contractPhone");

        if (!has("email")) warnings.push("Sem e-mail.", "contractEmail");
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values.email).trim())) {
            warnings.push("O e-mail parece incorreto.", "contractEmail");
        }

        if (template.private) {
            checkPrivateConditions(values, template, errors, warnings);
        } else {
            checkFleetConditions(values, errors);
        }

        // Contactos de emergência (o PDF tem 3 linhas; a 1.ª é do gerente ou do titular)
        const contacts = values.emergencyContacts || [];
        const primaryLabel = person ? "titular" : "gerente";

        if (!contacts.some(contact => contact.primary)) {
            warnings.push(
                `Sem ${person ? "nome do cliente" : "gerente"}: a 1.ª linha dos contactos de emergência ` +
                "fica para os contactos adicionados.",
                person ? "contractCompany" : "contractContact"
            );
        }

        contacts.filter(contact => !contact.primary).forEach((contact, index) => {
            const label = `Contacto adicional ${index + 1}`;

            if (!contact.name) warnings.push(`${label}: sem nome.`, "contractEmergencyContacts");
            if (!contact.phone) {
                warnings.push(`${label}${contact.name ? ` (${contact.name})` : ""}: sem número.`, "contractEmergencyContacts");
            }
        });

        const primary = contacts.find(contact => contact.primary);

        if (primary && !String(primary.phone || "").trim()) {
            warnings.push(
                `Contacto de emergência do ${primaryLabel} sem telefone (preenche o telefone ` +
                `${person ? "do cliente" : "da empresa"}).`,
                "contractPhone"
            );
        }

        if (contacts.length > 3) {
            warnings.push(
                `Só cabem 3 contactos de emergência no PDF; ficam de fora: ${contacts.slice(3).map(c => c.name || "sem nome").join(", ")}.`,
                "contractEmergencyContacts"
            );
        }

        // Viaturas
        const vehicles = values.vehicles || [];
        const noun = template.vehicleNoun;
        const labels = template.hasColor ? VEHICLE_LABELS : { marca: "marca", modelo: "modelo", ano: "ano" };

        if (!vehicles.length) errors.push(`Não há ${noun.toLocaleLowerCase("pt-PT")}s no contrato.`, "addContractVehicle");

        if (Number.isFinite(values.maxVehicles) && vehicles.length > values.maxVehicles) {
            errors.push(
                `O contrato ${template.label} só tem ${values.maxVehicles} linhas: ` +
                `remove ${vehicles.length - values.maxVehicles} ${noun.toLocaleLowerCase("pt-PT")}(s) ` +
                "(ou faz um segundo contrato).",
                `vehicle:${vehicles[values.maxVehicles]?.id || ""}`
            );
        }

        vehicles.forEach(vehicle => {
            const label = `${noun} ${vehicle.number}`;
            const target = field => `vehicle:${vehicle.id}${field ? `:${field}` : ""}`;

            if (vehicle.duaReview || !String(vehicle.matricula || "").trim()) {
                errors.push(`${label}: falta a matrícula (confirma-a no DUA).`, target("matricula"));
            } else if (!V.isValidPortuguesePlate(vehicle.matricula)) {
                errors.push(`${label}: a matrícula ${vehicle.matricula} não tem um formato válido.`, target("matricula"));
            }

            const missing = Object.keys(labels).filter(field => !String(vehicle[field] || "").trim());
            if (missing.length) {
                warnings.push(`${label}: sem ${missing.map(field => labels[field]).join(", ")}.`, target(missing[0]));
            }

            if (template.hasTypology) {
                if (!vehicle.tipologia) {
                    warnings.push(`${label}: sem tipologia (ligeiro/pesado, mercadorias/passageiros ou outros).`, target("tipologia"));
                } else if (vehicle.tipologia === "outros" && !String(vehicle.tipologiaOutros || "").trim()) {
                    warnings.push(`${label}: tipologia "Outros" sem descrição.`, target("tipologia"));
                }
            }

            const pending = WARNING_FIELDS.filter(field => isLowConfidence(vehicle, field));
            if (pending.length) {
                warnings.push(
                    `${label}: ${pending.join(" e ").replace("matricula", "matrícula")} ` +
                    "com leitura OCR por confirmar.",
                    target(pending[0])
                );
            }
        });

        const messages = level => issues.filter(issue => issue.level === level).map(issue => issue.message);

        return { errors: messages("error"), warnings: messages("warning"), issues };
    }

    /** Condições dos particulares (Carwatch: preços; Mota: horário dos alertas). */
    function checkPrivateConditions(values, template, errors, warnings) {
        const Services = root.CTContractServices;
        const conditions = values.conditions || {};

        if (template.id === "carwatch") {
            // Os 9 preços são escritos no quadro do PDF.
            Services.CARWATCH_PLAN_ORDER.forEach(plan => {
                Services.CARWATCH_PRICE_KEYS.forEach(({ id, label }) => {
                    if (Number.isNaN(Services.parsePrice(conditions.prices?.[plan]?.[id]))) {
                        errors.push(`Indica um preço válido para ${Services.CARWATCH_PLANS[plan].label} — ${label}.`, "carwatchConditions");
                    }
                });
            });
        }

        if (template.id === "mota" && conditions.alerts === "horario") {
            const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ""));

            if (!isTime(conditions.alertStart) || !isTime(conditions.alertEnd)) {
                errors.push("Alertas temporários: indica a hora de início e a hora de fim.", "motaConditions");
            } else if (conditions.alertStart === conditions.alertEnd) {
                warnings.push("Alertas temporários: a hora de início é igual à hora de fim.", "motaConditions");
            }
        }
    }

    /** Condições do contrato de frota (serviços, Vision e adicionais). */
    function checkFleetConditions(values, errors) {
        const Services = root.CTContractServices;
        const vehicles = values.vehicles || [];
        const vision = values.vision || {};
        const invalid = value => Number.isNaN(Services.parsePrice(value));

        // Vision: só os valores usados pelas viaturas.
        if (vehicles.some(vehicle => Services.isVisionService(vehicle.serviceId)) && invalid(vision.installation)) {
            errors.push("Indica um valor válido para a instalação Vision.", "contractVisionOptions");
        }

        if (vehicles.some(vehicle => vehicle.cameras)) {
            if (invalid(vision.cameraMonthly)) errors.push("Indica uma mensalidade válida para a câmara extra.", "contractVisionOptions");
            if (invalid(vision.cameraInstallation)) {
                errors.push("Indica um valor de instalação válido para a câmara extra.", "contractVisionOptions");
            }
        }

        if (vehicles.some(vehicle => vehicle.doorSensor) && invalid(vision.doorSensorMonthly)) {
            errors.push("Indica uma mensalidade válida para o sensor de porta.", "contractVisionOptions");
        }

        // Dual Vision AI · Outros: o valor é opcional, mas tem de ser um número.
        const other = vision.other;
        if (other?.enabled && vehicles.some(vehicle => Services.allowsVisionExtras(vehicle.serviceId))) {
            if (!String(other.description || "").trim()) {
                errors.push("Escreve o descritivo de \"Outros\" no Dual Vision AI.", "contractVisionOptions");
            }
            if (String(other.price || "").trim() && Number.isNaN(Services.parsePrice(other.price))) {
                errors.push("Indica um valor válido em \"Outros\" do Dual Vision AI.", "contractVisionOptions");
            }
        }

        (values.serviceIds || []).forEach(id => {
            const price = Services.parsePrice(values.prices?.[id]);
            const label = Services.getService(id).label;

            if (Number.isNaN(price)) errors.push(`Indica um valor mensal válido para o serviço ${label}.`, "contractDefaultService");
        });

        // Serviços adicionais
        const extras = values.extras || {};

        // O PDF só tem 4 linhas "Outros" (Tacógrafo, Inibição, Trackfuel, Outro, câmara extra).
        const otherSlots = root.CTContractRegistry?.get?.("fleet")?.otherExtraSlots?.length || 4;
        if ((values.otherExtras || []).length > otherSlots) {
            errors.push(
                `O PDF só tem ${otherSlots} linhas "Outros" para adicionais e há ${values.otherExtras.length} ` +
                `(${values.otherExtras.map(extra => extra.label).join(", ")}). Desliga um deles.`,
                "contractExtras"
            );
        }

        ["did", "tacografo", "imobilizacao", "inibicao", "trackfuel"].forEach(id => {
            if (extras[id]?.enabled && Number.isNaN(Services.parsePrice(extras[id].price))) {
                errors.push(`Indica um valor válido para o adicional ${Services.EXTRAS[id].label}.`, "contractExtras");
            }
        });

        // Adicionais que dependem de outro (Inibição de arranque -> DID).
        Services.EXTRA_ORDER.forEach(id => {
            const requires = Services.EXTRAS[id].requires;
            if (requires && extras[id]?.enabled && !extras[requires]?.enabled) {
                errors.push(`${Services.EXTRAS[id].label} requer ${Services.EXTRAS[requires].label}: ativa-o.`, "contractExtras");
            }
        });

        if (extras.outro?.enabled) {
            if (!String(extras.outro.name || "").trim()) errors.push("O adicional \"Outro\" não tem nome.", "contractExtras");
            if (Number.isNaN(Services.parsePrice(extras.outro.price))) {
                errors.push("O adicional \"Outro\" não tem um valor válido.", "contractExtras");
            }
        }

        // DID, Tacógrafo e Outro só com serviço com CAN (CTG3 + CAN)
        const requiredBy = Services.canRequiredBy(extras);
        // As viaturas Vision não levam adicionais (não admitem periféricos).
        const withoutCan = (values.vehicles || [])
            .filter(vehicle => !vehicle.can && !Services.isVisionService(vehicle.serviceId));

        if (requiredBy.length && withoutCan.length) {
            errors.push(
                `${requiredBy.map(id => Services.EXTRAS[id].short || "Outro").join(", ")} exige CTG3 + CAN; ` +
                `muda o serviço de: ${withoutCan.map(vehicle => `Viatura ${vehicle.number}`).join(", ")}.`,
                `vehicle:${withoutCan[0].id}:service`
            );
        }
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
