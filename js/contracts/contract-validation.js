/*
 * Contract checks.
 *
 * Plate/model warnings are hidden by default (since v2.0.4) and only show
 * when the OCR confidence for the field is under 75%, or on the plate of a
 * provisional vehicle (DUA without a readable plate).
 *
 * checkContract() depends on values.template: private templates (Carwatch,
 * Mota) have no manager or vehicle type, Mota has no colour, and the number
 * of vehicles is capped by the PDF rows (values.maxVehicles).
 */

(function (root) {
    "use strict";

    const OCR_CONFIDENCE_THRESHOLD = 75;

    // Fields that can carry a confirmation warning.
    const WARNING_FIELDS = ["matricula", "modelo"];

    function isLowConfidence(vehicle, field) {
        const value = vehicle?.ocrConfidence?.[field];
        return Number.isFinite(value) && value < OCR_CONFIDENCE_THRESHOLD;
    }

    function needsWarning(vehicle, field) {
        if (!WARNING_FIELDS.includes(field)) return false;
        if (field === "matricula" && vehicle?.duaReview) return true;
        return isLowConfidence(vehicle, field);
    }

    // Warning text for the field's current value.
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

    // "" means no warning.
    function warningFor(vehicle, field) {
        return needsWarning(vehicle, field)
            ? warningText(field, vehicle[field], Boolean(vehicle.duaReview))
            : "";
    }

    // Checks before generating the PDF

    const VEHICLE_DATA_FIELDS = ["matricula", "marca", "modelo", "ano", "cor"];
    const VEHICLE_LABELS = { marca: "marca", modelo: "modelo", ano: "ano", cor: "cor" };

    const isEmptyVehicle = vehicle =>
        VEHICLE_DATA_FIELDS.every(field => !String(vehicle[field] || "").trim());

    /**
     * values: contract values (see buildContractValues in contracts.js);
     *         values.vehicles carries the card number and id.
     * Returns { errors, warnings, issues }:
     *   errors   block generation
     *   warnings need confirmation before generating
     *   issues   [{ level: "error" | "warning", message, target }], where target
     *            is the element id to show (field or section) or
     *            "vehicle:<vehicle id>[:<field>]"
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
        // Person client: private templates, or Empresa / Frota in private mode (no manager).
        const person = values.person ?? template.private;

        // Client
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

        // Emergency contacts (3 PDF rows, the first is the manager or the holder)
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

        // Vehicles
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

    // Private conditions (Carwatch prices, Mota alert hours).
    function checkPrivateConditions(values, template, errors, warnings) {
        const Services = root.CTContractServices;
        const conditions = values.conditions || {};

        if (template.id === "carwatch") {
            // The 9 prices are printed in the PDF table.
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

    // Fleet conditions (services, Vision, add-ons).
    function checkFleetConditions(values, errors) {
        const Services = root.CTContractServices;
        const vehicles = values.vehicles || [];
        const vision = values.vision || {};
        const invalid = value => Number.isNaN(Services.parsePrice(value));

        // Vision: only the values the vehicles actually use.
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

        // Dual Vision AI "Outros": price is optional but must be a number.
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

        // Add-ons
        const extras = values.extras || {};

        // The PDF only has 4 "Outros" rows (tachograph, inhibition, Trackfuel, other, extra camera).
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

        // Add-ons that depend on another one (inhibition -> DID).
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

        // DID, tachograph and "Outro" need a CAN service (CTG3 + CAN)
        const requiredBy = Services.canRequiredBy(extras);
        // Vision vehicles take no add-ons (no peripherals).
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
