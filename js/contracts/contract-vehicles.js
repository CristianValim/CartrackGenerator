/*
 * Contract vehicle list: cards (collapsible to a summary line), editing,
 * removal with undo, bulk "Aplicar a todas" (type/service on fleet,
 * plan/term on Carwatch), applying DUA data (new vehicle, update by plate,
 * or a provisional vehicle with no plate), vehicle list imports (update by
 * plate) and confirmation warnings (contract-validation.js).
 *
 * Saved as contractData.vehicles[]:
 * { id, matricula, marca, modelo, ano, cor, duaReview,
 *   duaSource?: DUA file name (provisional vehicles only),
 *   ocrConfidence?: { matricula?, modelo? },
 *   tipologia: "" | "ligeiro-merc" | "ligeiro-pass" | "pesado-merc" | "pesado-pass" | "outros",
 *   tipologiaOutros: text when tipologia = "outros",
 *   service: "" (contract default) | "cn5" | "ctg3can" | …,
 *   plan: "" (default, Carwatch) | "base" | "silver" | "gold",
 *   planTerm: "" (default, Carwatch) | "36" | "12",
 *   visionCameras: "" (contract) | "0" | "1" | "2"   (Dual Vision AI only),
 *   visionDoorSensor: "" (contract) | "sim" | "nao"  (Dual Vision AI only) }
 */

(function (root) {
    "use strict";

    const { $, createId, transformInputValue } = root.CTUtils;
    const { toUpperText, toUpperLive, compactPlate, formatPlate, normalizeVehicleColor } = root.CTFormat;
    const Validation = root.CTContractValidation;
    const Services = root.CTContractServices;

    const DATA_FIELDS = ["matricula", "marca", "modelo", "ano", "cor"];

    const FIELD_DEFINITIONS = [
        ["matricula", "Matrícula", "Ex.: 12-AB-34"],
        ["marca", "Marca", "Ex.: Renault"],
        ["modelo", "Modelo", "Ex.: Clio"],
        ["ano", "Ano", "Ex.: 2022"],
        ["cor", "Cor", "Ex.: Branco"]
    ];

    let vehicles = [];
    let onChange = () => {};

    // Collapsed cards (this session only, not saved).
    const collapsed = new Set();
    let getDefaultService = () => Services.DEFAULT_SERVICE;
    let getCanRequired = () => false;
    let getTemplate = () => Services.DEFAULT_TEMPLATE;
    let getCarwatchDefaults = () => Services.carwatchDefaults();
    let getMaxVehicles = () => null;
    let getVisionDefaults = () => Services.defaultVision();

    // Extra cameras: "" = same as contract, "0"–"2". Door sensor: "" = contract, "sim" | "nao".
    const isCameras = value => /^\d$/.test(String(value)) && Number(value) <= Services.VISION.maxCameras;

    // Data

    const fieldValue = (field, value) =>
        field === "cor" ? toUpperText(normalizeVehicleColor(value)) : toUpperText(value);

    function createEmpty() {
        return {
            id: createId("vehicle"),
            matricula: "",
            marca: "",
            modelo: "",
            ano: "",
            cor: "",
            duaReview: false,
            tipologia: "",
            tipologiaOutros: "",
            tipologiaAuto: "",
            service: "",
            plan: "",
            planTerm: "",
            visionCameras: "",
            visionDoorSensor: ""
        };
    }

    // Only keeps numeric confidences for fields with a warning.
    function cleanConfidence(confidence) {
        const result = {};

        Validation.WARNING_FIELDS.forEach(field => {
            const value = Number(confidence?.[field]);
            if (confidence && confidence[field] !== null && confidence[field] !== undefined && Number.isFinite(value)) {
                result[field] = Math.round(value);
            }
        });

        return Object.keys(result).length ? result : undefined;
    }

    // Normalises saved vehicles (old versions included).
    function load(list) {
        vehicles = Array.isArray(list)
            ? list.map(vehicle => ({
                id: vehicle.id || createId("vehicle"),
                matricula: toUpperText(vehicle.matricula),
                marca: toUpperText(vehicle.marca),
                modelo: toUpperText(vehicle.modelo),
                ano: toUpperText(vehicle.ano),
                cor: toUpperText(normalizeVehicleColor(vehicle.cor || "")),
                duaReview: Boolean(vehicle.duaReview),
                duaSource: vehicle.duaReview && vehicle.duaSource ? String(vehicle.duaSource) : undefined,
                ocrConfidence: cleanConfidence(vehicle.ocrConfidence),
                tipologia: Services.isVehicleType(vehicle.tipologia) ? vehicle.tipologia : "",
                tipologiaOutros: toUpperText(vehicle.tipologiaOutros),
                tipologiaAuto: ["dua", "modelo", "dua+modelo"].includes(vehicle.tipologiaAuto) ? vehicle.tipologiaAuto : "",
                service: Services.isService(vehicle.service) ? vehicle.service : "",
                plan: Services.CARWATCH_PLANS[vehicle.plan] ? vehicle.plan : "",
                planTerm: Services.CARWATCH_TERMS[vehicle.planTerm] ? vehicle.planTerm : "",
                visionCameras: isCameras(vehicle.visionCameras) ? String(vehicle.visionCameras) : "",
                visionDoorSensor: ["sim", "nao"].includes(vehicle.visionDoorSensor) ? vehicle.visionDoorSensor : ""
            }))
            : [];

        render();
    }

    function serialize() {
        return vehicles.map(vehicle => {
            const data = {
                id: vehicle.id,
                matricula: toUpperText(vehicle.matricula),
                marca: toUpperText(vehicle.marca),
                modelo: toUpperText(vehicle.modelo),
                ano: toUpperText(vehicle.ano),
                cor: toUpperText(vehicle.cor),
                duaReview: Boolean(vehicle.duaReview),
                tipologia: vehicle.tipologia || "",
                tipologiaOutros: vehicle.tipologia === "outros" ? toUpperText(vehicle.tipologiaOutros) : "",
                tipologiaAuto: vehicle.tipologia ? (vehicle.tipologiaAuto || "") : "",
                service: vehicle.service || "",
                plan: vehicle.plan || "",
                planTerm: vehicle.planTerm || "",
                visionCameras: vehicle.visionCameras || "",
                visionDoorSensor: vehicle.visionDoorSensor || ""
            };

            if (vehicle.ocrConfidence) data.ocrConfidence = { ...vehicle.ocrConfidence };
            if (vehicle.duaReview && vehicle.duaSource) data.duaSource = vehicle.duaSource;

            return data;
        });
    }

    const findByPlate = plate =>
        vehicles.find(item => compactPlate(item.matricula) === compactPlate(plate));

    // Automatic vehicle type. Only filled while the user hasn't picked one
    // (empty or previously suggested); a manual choice is never replaced.

    function suggestType(vehicle, typeHints = null) {
        if (vehicle.tipologia && !vehicle.tipologiaAuto) return false;

        const suggestion = root.CTVehicleClassifier.classify({
            marca: vehicle.marca,
            modelo: vehicle.modelo,
            typeHints
        });

        if (!suggestion) {
            // The earlier model-based suggestion no longer applies.
            if (vehicle.tipologiaAuto === "modelo") {
                vehicle.tipologia = "";
                vehicle.tipologiaAuto = "";
                return true;
            }
            return false;
        }

        // A DUA-based suggestion isn't replaced by a model-only one.
        if (vehicle.tipologiaAuto && vehicle.tipologiaAuto !== "modelo" && suggestion.source === "modelo") return false;

        const changed = vehicle.tipologia !== suggestion.tipologia;

        vehicle.tipologia = suggestion.tipologia;
        vehicle.tipologiaAuto = suggestion.source;
        vehicle.tipologiaOutros = "";

        return changed;
    }

    function updateField(vehicleId, field, value) {
        const vehicle = vehicles.find(item => item.id === vehicleId);
        if (!vehicle) return null;

        vehicle[field] = fieldValue(field, value);

        if (field === "matricula" && root.CTValidators.isValidPortuguesePlate(value)) {
            vehicle.duaReview = false;
            delete vehicle.duaSource;
        }

        onChange();
        return vehicle;
    }

    // User confirmed the field by hand, so the OCR warning goes away.
    function confirmField(vehicle, field) {
        if (!vehicle.ocrConfidence?.[field]) return;

        delete vehicle.ocrConfidence[field];
        if (!Object.keys(vehicle.ocrConfidence).length) delete vehicle.ocrConfidence;

        onChange();
    }

    function add() {
        vehicles.push(createEmpty());
        render();
        onChange();
    }

    // Removes the vehicle; can be undone for a few seconds.
    function remove(vehicleId) {
        const index = vehicles.findIndex(item => item.id === vehicleId);
        if (index < 0) return;

        const [removed] = vehicles.splice(index, 1);
        collapsed.delete(vehicleId);
        render();
        onChange({ serviceChanged: true });

        const noun = Services.getTemplate(getTemplate()).vehicleNoun;
        const plate = removed.matricula ? ` (${removed.matricula})` : "";

        root.CTToast?.undoable(`${noun} ${index + 1}${plate} removida.`, () => {
            vehicles.splice(Math.min(index, vehicles.length), 0, removed);
            render();
            onChange({ serviceChanged: true });
        });
    }

    function clearAll() {
        vehicles = [];
        render();
    }

    // Document import

    /**
     * Applies DUA fields. With a valid plate: updates the vehicle with that plate
     * or creates one. Without: creates a provisional vehicle (duaReview) per file.
     * A provisional vehicle is only reused for the SAME file (re-analysis); two
     * different plateless DUAs never merge.
     * Returns { created, applied, hasValidPlate, plate }.
     */
    function applyDua(candidate, confidence, sourceFile = "") {
        const hasPlate = Boolean(candidate.matricula);
        const hasVehicleData = Boolean(candidate.marca || candidate.modelo || candidate.cor);

        // The registration card often comes as two files: front (plate, year) and
        // back (brand, model, colour, type). If exactly ONE vehicle is waiting for
        // its other half, merge them.
        const single = list => (list.length === 1 ? list[0] : null);
        const waitingBack = () => single(vehicles.filter(item => item.duaPart === "front" && !item.marca && !item.modelo));
        const waitingFront = () => single(vehicles.filter(item => item.duaReview && !item.matricula && item.duaSource !== sourceFile));

        let vehicle = hasPlate
            ? findByPlate(candidate.matricula) ||
              // Re-analysis of a DUA that had no plate before.
              vehicles.find(item => item.duaReview && !item.matricula && sourceFile && item.duaSource === sourceFile) ||
              (!hasVehicleData ? waitingFront() : null)
            : vehicles.find(item => item.duaReview && !item.matricula && item.duaSource === sourceFile) ||
              waitingBack();

        let created = false;

        if (!vehicle) {
            vehicle = createEmpty();
            vehicles.push(vehicle);
            created = true;
        }

        if (hasPlate) vehicle.matricula = candidate.matricula;
        const hasValidPlate = Boolean(vehicle.matricula);
        vehicle.duaReview = !hasValidPlate;

        if (hasValidPlate) delete vehicle.duaSource;
        else vehicle.duaSource = sourceFile;

        // Front with no vehicle data: wait for the back.
        if (hasPlate && !hasVehicleData && !(vehicle.marca || vehicle.modelo)) vehicle.duaPart = "front";
        else delete vehicle.duaPart;

        let applied = 0;

        for (const field of ["marca", "modelo", "ano", "cor"]) {
            const value = field === "cor" ? normalizeVehicleColor(candidate[field]) : candidate[field];

            if (!value) continue;

            vehicle[field] = toUpperText(value);
            applied++;
        }

        // Merge both halves' confidence (the back has none for the plate).
        const incoming = { ...(confidence || {}) };
        if (!hasPlate) delete incoming.matricula;
        if (!candidate.modelo) delete incoming.modelo;
        vehicle.ocrConfidence = cleanConfidence({ ...(created ? {} : vehicle.ocrConfidence || {}), ...incoming });

        suggestType(vehicle, candidate.typeHints);

        render();

        return { created, applied, hasValidPlate, plate: vehicle.matricula };
    }

    // Applies a vehicle list: its values become the reference for the fields it
    // has, and OCR confidence is cleared. Returns { created, updated }.
    function applyList(list) {
        let created = 0;
        let updated = 0;

        for (const candidate of list) {
            let vehicle = findByPlate(candidate.matricula);

            if (vehicle) {
                updated++;
            } else {
                vehicle = createEmpty();
                vehicles.push(vehicle);
                created++;
            }

            DATA_FIELDS.forEach(field => {
                if (candidate[field]) vehicle[field] = fieldValue(field, candidate[field]);
            });

            suggestType(vehicle);

            vehicle.duaReview = false;
            delete vehicle.duaSource;
            delete vehicle.ocrConfidence;
        }

        render();

        return { created, updated };
    }

    // Rendering

    // Shows the field warning. OCR warnings get a "Confirmar" button (value
    // checked against the DUA); a provisional vehicle's plate warning only goes
    // away once the plate is filled in.
    function refreshWarning(warning, vehicle, field) {
        if (!warning) return;

        const message = Validation.warningFor(vehicle, field);

        warning.replaceChildren();
        warning.hidden = !message;
        if (!message) return;

        const text = document.createElement("span");
        text.textContent = message;
        warning.appendChild(text);

        if (Validation.isLowConfidence(vehicle, field) && String(vehicle[field] || "").trim()) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "vehicle-warning-confirm";
            button.textContent = "✓ Confirmar";
            button.title = "O valor está correto (verificado no DUA)";
            button.addEventListener("click", () => {
                confirmField(vehicle, field);
                refreshWarning(warning, vehicle, field);
            });
            warning.appendChild(button);
        }
    }

    function createField(vehicle, [field, labelText, placeholder]) {
        const label = document.createElement("label");
        label.textContent = labelText;

        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = placeholder;
        input.autocomplete = "off";
        input.value = field === "cor"
            ? toUpperText(normalizeVehicleColor(vehicle[field]))
            : toUpperText(vehicle[field] || "");

        input.dataset.field = field;
        label.appendChild(input);

        let warning = null;

        if (Validation.WARNING_FIELDS.includes(field)) {
            warning = document.createElement("small");
            warning.className = "vehicle-field-warning";
            warning.setAttribute("role", "status");
            label.appendChild(warning);
            refreshWarning(warning, vehicle, field);
        }

        input.addEventListener("input", () => {
            transformInputValue(input, toUpperLive);
            updateField(vehicle.id, field, input.value);
            refreshWarning(warning, vehicle, field);
        });

        input.addEventListener("change", () => {
            if (field === "cor") {
                input.value = normalizeVehicleColor(input.value);
                updateField(vehicle.id, field, input.value);
            }

            if (field === "matricula") {
                input.value = formatPlate(input.value);
                updateField(vehicle.id, field, input.value);
            }

            confirmField(vehicle, field);
            refreshWarning(warning, vehicle, field);

            // Brand/model typed by hand: suggest a type if none was picked yet.
            // "change" fires before Tab moves the focus, so redraw only after the
            // focus has moved and put it back on the same field of the same card
            // (otherwise the caret is lost and the next field typed goes nowhere).
            if ((field === "marca" || field === "modelo") && suggestType(vehicle)) {
                setTimeout(renderKeepingFocus, 0);
                onChange();
            }
        });

        return label;
    }

    // Vehicle type (radios) and service.
    function createOptions(vehicle) {
        const box = document.createElement("div");
        box.className = "vehicle-options";

        // Type: light/heavy x goods/passengers + other
        const fieldset = document.createElement("fieldset");
        fieldset.className = "vehicle-type";
        fieldset.dataset.field = "tipologia";

        const legend = document.createElement("legend");
        legend.textContent = "Tipologia";

        if (vehicle.tipologiaAuto) {
            const badge = document.createElement("span");
            badge.className = "vehicle-type-auto";
            badge.textContent = vehicle.tipologiaAuto === "modelo"
                ? "sugerida pelo modelo — confirma"
                : "sugerida pelo DUA";
            legend.appendChild(badge);
        }
        fieldset.appendChild(legend);

        const groupName = `tipologia-${vehicle.id}`;

        const otherInput = document.createElement("input");
        otherInput.type = "text";
        otherInput.className = "vehicle-type-other";
        otherInput.placeholder = "Indique a tipologia (ex.: MÁQUINA, REBOQUE)";
        otherInput.autocomplete = "off";
        otherInput.setAttribute("aria-label", "Tipologia (outros)");
        otherInput.value = vehicle.tipologiaOutros || "";
        otherInput.hidden = vehicle.tipologia !== "outros";

        const radio = type => {
            const input = document.createElement("input");
            input.type = "radio";
            input.name = groupName;
            input.value = type.id;
            input.checked = vehicle.tipologia === type.id;
            input.setAttribute("aria-label", `${type.group} — ${type.label}`);

            input.addEventListener("change", () => {
                if (!input.checked) return;

                vehicle.tipologia = type.id;
                vehicle.tipologiaAuto = "";
                fieldset.querySelector(".vehicle-type-auto")?.remove();
                otherInput.hidden = type.id !== "outros";
                if (type.id !== "outros") vehicle.tipologiaOutros = "";
                else otherInput.focus();

                onChange();
            });

            return input;
        };

        // One row of compact radio buttons instead of a 2 x 2 grid.
        const SHORT_LABELS = {
            "ligeiro-merc": "Lig. Merc.",
            "ligeiro-pass": "Lig. Pass.",
            "pesado-merc": "Pes. Merc.",
            "pesado-pass": "Pes. Pass.",
            outros: "Outros"
        };

        const chips = document.createElement("div");
        chips.className = "vehicle-type-chips";
        chips.setAttribute("role", "radiogroup");
        chips.setAttribute("aria-label", "Tipologia");

        Services.VEHICLE_TYPES.forEach(type => {
            const chip = document.createElement("label");
            chip.className = "vehicle-type-chip";
            chip.title = type.id === "outros" ? "Outros" : `${type.group} — ${type.label}`;
            chip.append(radio(type), Object.assign(document.createElement("span"), {
                textContent: SHORT_LABELS[type.id] || type.label
            }));
            chips.appendChild(chip);
        });

        otherInput.addEventListener("input", () => {
            transformInputValue(otherInput, toUpperLive);
            vehicle.tipologiaOutros = toUpperText(otherInput.value);
            onChange();
        });

        fieldset.append(chips, otherInput);

        // Service
        const serviceLabel = document.createElement("label");
        serviceLabel.className = "vehicle-service";
        serviceLabel.textContent = "Serviço";

        const select = document.createElement("select");
        select.dataset.field = "service";
        const defaultService = Services.getService(getDefaultService());

        select.appendChild(new Option(`Igual ao contrato (${defaultService.label})`, ""));
        Services.SERVICE_ORDER.forEach(id => {
            const option = new Option(Services.getService(id).label, id);
            // With DID/tachograph/other on, only CAN services (or Vision, which takes no add-ons).
            const service = Services.getService(id);
            option.disabled = getCanRequired() && !service.can && !service.vision;
            select.appendChild(option);
        });
        select.value = vehicle.service || "";

        select.addEventListener("change", () => {
            vehicle.service = select.value;
            onChange({ serviceChanged: true });
            // Shows/hides the Dual Vision AI options on this card.
            render();
        });

        serviceLabel.appendChild(select);

        box.append(fieldset, serviceLabel);

        const vision = createVisionOptions(vehicle);
        if (vision) box.appendChild(vision);

        return box;
    }

    // Dual Vision AI: extra cameras (up to 2) and door sensor for this vehicle,
    // "Igual ao contrato" by default. Only shown when the vehicle's effective
    // service (its own or the contract's) is Dual Vision AI.
    function createVisionOptions(vehicle) {
        const serviceId = vehicle.service || getDefaultService();
        if (!Services.allowsVisionExtras(serviceId)) return null;

        const defaults = getVisionDefaults();

        const wrapper = document.createElement("div");
        wrapper.className = "vehicle-vision";

        const selectField = (labelText, value, entries, write) => {
            const label = document.createElement("label");
            label.className = "vehicle-service";
            label.textContent = labelText;

            const select = document.createElement("select");
            entries.forEach(([id, text]) => select.appendChild(new Option(text, id)));
            select.value = value || "";
            select.addEventListener("change", () => {
                write(select.value);
                onChange();
            });

            label.appendChild(select);
            return label;
        };

        const cameraEntries = [["", `Igual ao contrato (${Services.camerasLabel(defaults.cameras).toLocaleLowerCase("pt-PT")})`]];
        for (let n = 0; n <= Services.VISION.maxCameras; n++) cameraEntries.push([String(n), Services.camerasLabel(n)]);

        wrapper.append(
            selectField("Câmaras extra (Dual Vision AI)", vehicle.visionCameras, cameraEntries,
                value => { vehicle.visionCameras = value; }),
            selectField("Sensor de porta", vehicle.visionDoorSensor, [
                ["", `Igual ao contrato (${defaults.doorSensor ? "com" : "sem"} sensor)`],
                ["sim", "Com sensor de porta"],
                ["nao", "Sem sensor de porta"]
            ], value => { vehicle.visionDoorSensor = value; })
        );

        return wrapper;
    }

    // Carwatch: plan and term per vehicle ("Igual ao contrato" by default).
    function createPlanOptions(vehicle) {
        const box = document.createElement("div");
        box.className = "vehicle-options";

        const defaults = getCarwatchDefaults();

        const selectField = (labelText, value, defaultLabel, entries, write) => {
            const label = document.createElement("label");
            label.className = "vehicle-service";
            label.textContent = labelText;

            const select = document.createElement("select");
            select.appendChild(new Option(`Igual ao contrato (${defaultLabel})`, ""));
            entries.forEach(([id, text]) => select.appendChild(new Option(text, id)));
            select.value = value || "";

            select.addEventListener("change", () => {
                write(select.value);
                onChange();
            });

            label.appendChild(select);
            return label;
        };

        box.append(
            selectField(
                "Plano",
                vehicle.plan,
                Services.CARWATCH_PLANS[defaults.plan]?.label || "",
                Services.CARWATCH_PLAN_ORDER.map(id => [id, Services.CARWATCH_PLANS[id].label]),
                value => { vehicle.plan = value; }
            ),
            selectField(
                "Tempo de contrato",
                vehicle.planTerm,
                Services.CARWATCH_TERMS[defaults.term]?.label || "",
                Services.CARWATCH_TERM_ORDER.map(id => [id, Services.CARWATCH_TERMS[id].label]),
                value => { vehicle.planTerm = value; }
            )
        );

        return box;
    }

    // Card options for the contract template (null = none).
    function createTemplateOptions(vehicle, template) {
        if (template.id === "fleet") return createOptions(vehicle);
        if (template.id === "carwatch") return createPlanOptions(vehicle);
        return null;
    }

    // Disables "Adicionar" once the PDF has no more rows (private templates).
    function refreshAddButton(template) {
        const button = $("addContractVehicle");
        if (!button) return;

        const max = getMaxVehicles();
        const full = Number.isFinite(max) && vehicles.length >= max;
        const noun = template.vehicleNoun.toLocaleLowerCase("pt-PT");

        button.disabled = full;
        button.replaceChildren(...(full
            ? [`Limite de ${max} ${noun}s do modelo atingido`]
            : [root.CTIcons ? root.CTIcons.element("plus") : "＋", ` Adicionar ${noun}`]));
    }

    // Summary, bulk actions, navigation

    // Collapsed card summary: "AA-11-BB · RENAULT CLIO · CN5 · LIGEIRO MERC."
    function summaryOf(vehicle, template) {
        const parts = [
            vehicle.matricula || "sem matrícula",
            [vehicle.marca, vehicle.modelo].filter(Boolean).join(" ")
        ];

        if (template.id === "fleet") {
            parts.push(Services.getService(vehicle.service || getDefaultService()).label);
            const type = Services.VEHICLE_TYPES.find(item => item.id === vehicle.tipologia);
            if (type) parts.push(type.id === "outros" ? (vehicle.tipologiaOutros || "Outros") : `${type.group} ${type.label.slice(0, 4)}.`);
        }

        if (template.id === "carwatch") {
            const defaults = getCarwatchDefaults();
            const plan = Services.CARWATCH_PLANS[vehicle.plan || defaults.plan];
            if (plan) parts.push(`${plan.label} · ${vehicle.planTerm || defaults.term} meses`);
        }

        return parts.filter(Boolean).join(" · ");
    }

    // Applies values to every vehicle, with undo.
    function applyToAll(message, write) {
        const before = vehicles.map(vehicle => ({ ...vehicle }));

        vehicles.forEach(write);
        render();
        onChange({ serviceChanged: true });

        root.CTToast?.undoable(message, () => {
            vehicles = before;
            render();
            onChange({ serviceChanged: true });
        });
    }

    function bulkControl(labelText, entries, onApply) {
        const wrapper = document.createElement("div");
        wrapper.className = "vehicle-bulk-row";

        const label = document.createElement("label");
        label.textContent = labelText;

        const select = document.createElement("select");
        select.appendChild(new Option("Escolher…", ""));
        entries.forEach(([id, text, disabled]) => {
            const option = new Option(text, id);
            option.disabled = Boolean(disabled);
            select.appendChild(option);
        });
        label.appendChild(select);

        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary vehicle-bulk-apply";
        button.textContent = "Aplicar a todas";
        button.disabled = true;

        select.addEventListener("change", () => { button.disabled = !select.value; });
        button.addEventListener("click", () => {
            if (!select.value) return;
            onApply(select.value, select.options[select.selectedIndex].textContent);
        });

        wrapper.append(label, button);
        return wrapper;
    }

    // Bar above the list: collapse/expand and apply to all (2+ vehicles).
    function renderBulk(template) {
        const host = $("contractVehicleBulk");
        if (!host) return;

        host.replaceChildren();
        host.hidden = vehicles.length < 2;
        if (host.hidden) return;

        const noun = template.vehicleNoun.toLocaleLowerCase("pt-PT");
        const count = vehicles.length;

        const toggles = document.createElement("div");
        toggles.className = "vehicle-bulk-toggles";

        const collapseAll = document.createElement("button");
        collapseAll.type = "button";
        collapseAll.className = "secondary";
        collapseAll.textContent = "Recolher todas";
        collapseAll.addEventListener("click", () => {
            vehicles.forEach(vehicle => collapsed.add(vehicle.id));
            render();
        });

        const expandAll = document.createElement("button");
        expandAll.type = "button";
        expandAll.className = "secondary";
        expandAll.textContent = "Expandir todas";
        expandAll.addEventListener("click", () => {
            collapsed.clear();
            render();
        });

        toggles.append(collapseAll, expandAll);
        host.appendChild(toggles);

        if (template.id === "fleet") {
            host.appendChild(bulkControl(
                "Tipologia",
                Services.VEHICLE_TYPES.filter(type => type.id !== "outros").map(type => [type.id, `${type.group} — ${type.label}`]),
                (value, text) => applyToAll(`Tipologia "${text}" aplicada a ${count} ${noun}s.`, vehicle => {
                    vehicle.tipologia = value;
                    vehicle.tipologiaAuto = "";
                    vehicle.tipologiaOutros = "";
                })
            ));

            host.appendChild(bulkControl(
                "Serviço",
                [["__default", `Igual ao contrato (${Services.getService(getDefaultService()).label})`],
                    ...Services.SERVICE_ORDER.map(id => [id, Services.getService(id).label, getCanRequired() && !Services.getService(id).can])],
                (value, text) => applyToAll(`Serviço "${text}" aplicado a ${count} ${noun}s.`, vehicle => {
                    vehicle.service = value === "__default" ? "" : value;
                })
            ));
        }

        if (template.id === "carwatch") {
            host.appendChild(bulkControl(
                "Plano",
                [["__default", "Igual ao contrato"], ...Services.CARWATCH_PLAN_ORDER.map(id => [id, Services.CARWATCH_PLANS[id].label])],
                (value, text) => applyToAll(`Plano "${text}" aplicado a ${count} ${noun}s.`, vehicle => {
                    vehicle.plan = value === "__default" ? "" : value;
                })
            ));

            host.appendChild(bulkControl(
                "Tempo de contrato",
                [["__default", "Igual ao contrato"], ...Services.CARWATCH_TERM_ORDER.map(id => [id, Services.CARWATCH_TERMS[id].label])],
                (value, text) => applyToAll(`Tempo de contrato "${text}" aplicado a ${count} ${noun}s.`, vehicle => {
                    vehicle.planTerm = value === "__default" ? "" : value;
                })
            ));
        }
    }

    // Shows a vehicle: expands the card, scrolls to it and focuses the field.
    // field (optional): "matricula", "marca", …, "tipologia", "service".
    function reveal(vehicleId, field = "") {
        if (!vehicles.some(vehicle => vehicle.id === vehicleId)) return false;

        collapsed.delete(vehicleId);
        render();

        const card = $("contractVehicles")?.querySelector(`[data-vehicle-id="${CSS.escape(vehicleId)}"]`);
        if (!card) return false;

        const target = (field && card.querySelector(`[data-field="${CSS.escape(field)}"]`)) || card;
        const focusable = target.matches("input, select") ? target : target.querySelector("input, select");

        card.classList.remove("is-target");
        void card.offsetWidth; // restart the highlight animation
        card.classList.add("is-target");

        const calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
        focusable?.focus({ preventScroll: true });
        return true;
    }

    // Redraws the cards and gives the focus back to the field that had it
    // (same vehicle via data-vehicle-id, same field via data-field), with the
    // caret where it was.
    function renderKeepingFocus() {
        const active = document.activeElement;
        const host = $("contractVehicles");
        const card = active && host?.contains(active) ? active.closest("[data-vehicle-id]") : null;
        const vehicleId = card?.dataset.vehicleId;
        const field = active?.dataset?.field;
        let start = null;
        let end = null;

        try { start = active.selectionStart; end = active.selectionEnd; } catch (_) { /* no selection support */ }

        render();

        if (!vehicleId || !field) return;

        const next = host.querySelector(`[data-vehicle-id="${CSS.escape(vehicleId)}"] [data-field="${CSS.escape(field)}"]`);
        if (!next || !next.matches("input, select, textarea")) return;

        next.focus({ preventScroll: true });
        if (start !== null && typeof next.setSelectionRange === "function") {
            try { next.setSelectionRange(start, end); } catch (_) { /* no selection support */ }
        }
    }

    function render() {
        const host = $("contractVehicles");
        if (!host) return;

        const template = Services.getTemplate(getTemplate());
        const noun = template.vehicleNoun;

        refreshAddButton(template);
        renderBulk(template);

        if (root.CTMotion) root.CTMotion.list(host, () => drawCards(host, template, noun));
        else drawCards(host, template, noun);
    }

    function drawCards(host, template, noun) {
        host.replaceChildren();

        if (!vehicles.length) {
            const empty = document.createElement("p");
            empty.className = "empty-message";
            empty.textContent = `Ainda não existem ${noun.toLocaleLowerCase("pt-PT")}s adicionadas.`;
            host.appendChild(empty);
            return;
        }

        const fields = FIELD_DEFINITIONS.filter(([field]) => field !== "cor" || template.hasColor);
        const max = getMaxVehicles();

        vehicles.forEach((vehicle, index) => {
            const isCollapsed = collapsed.has(vehicle.id);

            const card = document.createElement("div");
            card.className = "vehicle-card";
            card.dataset.vehicleId = vehicle.id;
            card.ctKey = vehicle.id;
            card.dataset.collapsed = String(isCollapsed);

            // Header: title, summary (when collapsed) and collapse toggle.
            const header = document.createElement("div");
            header.className = "vehicle-header";

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "vehicle-toggle";
            toggle.setAttribute("aria-expanded", String(!isCollapsed));
            toggle.setAttribute("aria-label", `${isCollapsed ? "Expandir" : "Recolher"} ${noun.toLocaleLowerCase("pt-PT")} ${index + 1}`);
            toggle.textContent = isCollapsed ? "▸" : "▾";

            const titles = document.createElement("div");
            titles.className = "vehicle-titles";

            const title = document.createElement("h3");
            title.textContent = `${noun} ${index + 1}`;
            titles.appendChild(title);

            if (isCollapsed) {
                const summary = document.createElement("span");
                summary.className = "vehicle-summary";
                summary.textContent = summaryOf(vehicle, template);
                titles.appendChild(summary);
            }

            const flip = () => {
                if (collapsed.has(vehicle.id)) collapsed.delete(vehicle.id);
                else collapsed.add(vehicle.id);
                render();
                $("contractVehicles")?.querySelector(`[data-vehicle-id="${CSS.escape(vehicle.id)}"] .vehicle-toggle`)?.focus();
            };

            toggle.addEventListener("click", flip);
            titles.addEventListener("click", flip);

            header.append(toggle, titles);
            card.appendChild(header);

            // Private templates: extra vehicles don't fit on the PDF (no annex sheets).
            if (Number.isFinite(max) && index >= max) {
                const warning = document.createElement("small");
                warning.className = "vehicle-field-warning";
                warning.textContent = `O modelo só tem ${max} linhas: esta ${noun.toLocaleLowerCase("pt-PT")} não cabe no contrato.`;
                card.appendChild(warning);
            }

            if (!isCollapsed) {
                // Plate full width; brand/model and year/colour side by side.
                const grid = document.createElement("div");
                grid.className = "vehicle-fields";
                fields.forEach(definition => grid.appendChild(createField(vehicle, definition)));
                card.appendChild(grid);

                const options = createTemplateOptions(vehicle, template);
                if (options) card.appendChild(options);

                const removeButton = document.createElement("button");
                removeButton.type = "button";
                removeButton.className = "vehicle-remove";
                removeButton.textContent = `Remover ${noun.toLocaleLowerCase("pt-PT")}`;
                removeButton.addEventListener("click", () => remove(vehicle.id));
                card.appendChild(removeButton);
            }

            host.appendChild(card);
        });
    }

    root.CTContractVehicles = {
        // onChange runs after user edits (saves).
        configure: options => {
            onChange = options.onChange || onChange;
            getDefaultService = options.getDefaultService || getDefaultService;
            getCanRequired = options.getCanRequired || getCanRequired;
            getTemplate = options.getTemplate || getTemplate;
            getCarwatchDefaults = options.getCarwatchDefaults || getCarwatchDefaults;
            getMaxVehicles = options.getMaxVehicles || getMaxVehicles;
            getVisionDefaults = options.getVisionDefaults || getVisionDefaults;
        },
        render,
        reveal,
        // Services picked explicitly on the cards.
        servicesInUse: () => [...new Set(vehicles.map(vehicle => vehicle.service).filter(Boolean))],
        load,
        serialize,
        // Vehicles with their card number ("Viatura N"), fully empty ones skipped.
        forContract: () => serialize()
            .map((vehicle, index) => ({ ...vehicle, number: index + 1 }))
            .filter(vehicle => !Validation.isEmptyVehicle(vehicle)),
        add,
        clearAll,
        applyDua,
        // Vehicles with a hand-picked non-CAN service go back to the contract
        // service (used when an add-on that needs CAN is turned on).
        // Returns how many changed.
        enforceCanService: () => {
            let changed = 0;
            vehicles.forEach(vehicle => {
                const service = Services.getService(vehicle.service);
                if (vehicle.service && !service.can && !service.vision) {
                    vehicle.service = "";
                    changed++;
                }
            });
            render();
            return changed;
        },
        applyList
    };

})(globalThis);
