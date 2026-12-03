/* ============================================================
   CARTRACK — CONTRATOS / VIATURAS

   Lista de viaturas do contrato:
   - criação, edição, remoção (com "Desfazer") e desenho dos
     cartões, que se podem recolher numa linha de resumo;
   - ações em massa ("Aplicar a todas": tipologia/serviço no
     Fleet, plano/tempo no Carwatch);
   - aplicação dos dados de um DUA (nova viatura, atualização
     pela matrícula ou viatura provisória sem matrícula);
   - importação de listagens (atualiza pela matrícula);
   - avisos de confirmação (contract-validation.js).

   Formato guardado em contractData.vehicles[]:
   { id, matricula, marca, modelo, ano, cor, duaReview,
     duaSource?: ficheiro do DUA (só em viaturas provisórias),
     ocrConfidence?: { matricula?, modelo? },
     tipologia: "" | "ligeiro-merc" | "ligeiro-pass" | "pesado-merc" | "pesado-pass" | "outros",
     tipologiaOutros: texto quando tipologia = "outros",
     service: "" (= serviço por defeito do contrato) | "cn5" | "ctg3can",
     plan: "" (= plano por defeito, Carwatch) | "base" | "silver" | "gold",
     planTerm: "" (= fidelização por defeito, Carwatch) | "36" | "12",
     visionCameras: "" (= contrato) | "0" | "1" | "2"   (só Dual Vision AI),
     visionDoorSensor: "" (= contrato) | "sim" | "nao"  (só Dual Vision AI) }

   Depende de: CTUtils, CTFormat, CTValidators, CTContractValidation,
               CTContractServices
   Global exposto: CTContractVehicles
   ============================================================ */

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

    // Cartões recolhidos (só nesta sessão; não é guardado).
    const collapsed = new Set();
    let getDefaultService = () => Services.DEFAULT_SERVICE;
    let getCanRequired = () => false;
    let getTemplate = () => Services.DEFAULT_TEMPLATE;
    let getCarwatchDefaults = () => Services.carwatchDefaults();
    let getMaxVehicles = () => null;
    let getVisionDefaults = () => Services.defaultVision();

    // Câmaras extra: "" = igual ao contrato, "0" a "2". Sensor de porta: "" = igual ao contrato, "sim" | "nao".
    const isCameras = value => /^\d$/.test(String(value)) && Number(value) <= Services.VISION.maxCameras;

    /* ------------------------------------------------------------
       DADOS
       ------------------------------------------------------------ */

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

    /** Só guarda confianças numéricas dos campos com aviso. */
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

    /** Converte viaturas guardadas (incluindo versões antigas). */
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

    /** Lista pronta a guardar. */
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

    /* ------------------------------------------------------------
       TIPOLOGIA AUTOMÁTICA
       Só preenche quando o utilizador ainda não escolheu (vazia ou
       sugerida antes). Uma escolha manual nunca é substituída.
       ------------------------------------------------------------ */

    function suggestType(vehicle, typeHints = null) {
        if (vehicle.tipologia && !vehicle.tipologiaAuto) return false;

        const suggestion = root.CTVehicleClassifier.classify({
            marca: vehicle.marca,
            modelo: vehicle.modelo,
            typeHints
        });

        if (!suggestion) {
            // Sugestão anterior pelo modelo deixou de fazer sentido.
            if (vehicle.tipologiaAuto === "modelo") {
                vehicle.tipologia = "";
                vehicle.tipologiaAuto = "";
                return true;
            }
            return false;
        }

        // Uma sugestão vinda do DUA não é trocada por uma só pelo modelo.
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

    /** O utilizador confirmou o campo manualmente: deixa de haver aviso de OCR. */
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

    /** Remove a viatura, com "Desfazer" durante alguns segundos. */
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

    /* ------------------------------------------------------------
       IMPORTAÇÃO DE DOCUMENTOS
       ------------------------------------------------------------ */

    /**
     * Aplica os campos de um DUA.
     * Com matrícula válida: atualiza a viatura com essa matrícula ou cria uma nova.
     * Sem matrícula: cria uma viatura provisória (duaReview) por ficheiro.
     * Só reutiliza a provisória do MESMO ficheiro (nova análise do mesmo DUA);
     * dois DUA diferentes sem matrícula nunca se fundem numa só viatura.
     *
     * Devolve { created, applied, hasValidPlate, plate }.
     */
    function applyDua(candidate, confidence, sourceFile = "") {
        const hasPlate = Boolean(candidate.matricula);
        const hasVehicleData = Boolean(candidate.marca || candidate.modelo || candidate.cor);

        // O cartão de matrícula vem muitas vezes em dois ficheiros:
        // frente (matrícula, ano) e verso (marca, modelo, cor, tipologia).
        // Se só houver UMA viatura à espera da outra metade, junta-as.
        const single = list => (list.length === 1 ? list[0] : null);
        const waitingBack = () => single(vehicles.filter(item => item.duaPart === "front" && !item.marca && !item.modelo));
        const waitingFront = () => single(vehicles.filter(item => item.duaReview && !item.matricula && item.duaSource !== sourceFile));

        let vehicle = hasPlate
            ? findByPlate(candidate.matricula) ||
              // Nova análise de um DUA que antes ficou sem matrícula.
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

        // Frente sem dados da viatura: fica à espera do verso.
        if (hasPlate && !hasVehicleData && !(vehicle.marca || vehicle.modelo)) vehicle.duaPart = "front";
        else delete vehicle.duaPart;

        let applied = 0;

        for (const field of ["marca", "modelo", "ano", "cor"]) {
            const value = field === "cor" ? normalizeVehicleColor(candidate[field]) : candidate[field];

            if (!value) continue;

            vehicle[field] = toUpperText(value);
            applied++;
        }

        // Junta a confiança das duas metades (a do verso não traz a da matrícula).
        const incoming = { ...(confidence || {}) };
        if (!hasPlate) delete incoming.matricula;
        if (!candidate.modelo) delete incoming.modelo;
        vehicle.ocrConfidence = cleanConfidence({ ...(created ? {} : vehicle.ocrConfidence || {}), ...incoming });

        suggestType(vehicle, candidate.typeHints);

        render();

        return { created, applied, hasValidPlate, plate: vehicle.matricula };
    }

    /**
     * Aplica uma listagem: os dados da listagem passam a ser a
     * referência dos campos que traz. Limpa a confiança OCR.
     * Devolve { created, updated }.
     */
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

    /* ------------------------------------------------------------
       DESENHO
       ------------------------------------------------------------ */

    /**
     * Mostra o aviso do campo. Avisos de leitura OCR têm um botão
     * "Confirmar" (o valor foi verificado no DUA); a matrícula de uma
     * viatura provisória só deixa de ter aviso quando for preenchida.
     */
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

            // Marca/modelo escritos à mão: sugere a tipologia (se ainda não foi escolhida).
            if ((field === "marca" || field === "modelo") && suggestType(vehicle)) {
                render();
                onChange();
            }
        });

        return label;
    }

    /** Tipologia (rádios) e serviço da viatura. */
    function createOptions(vehicle) {
        const box = document.createElement("div");
        box.className = "vehicle-options";

        // --- Tipologia: matriz Ligeiro/Pesado × Mercadorias/Passageiros + Outros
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

        // Uma só linha de botões compactos (rádios), em vez da matriz 2 × 2.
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

        // --- Serviço
        const serviceLabel = document.createElement("label");
        serviceLabel.className = "vehicle-service";
        serviceLabel.textContent = "Serviço";

        const select = document.createElement("select");
        select.dataset.field = "service";
        const defaultService = Services.getService(getDefaultService());

        select.appendChild(new Option(`Igual ao contrato (${defaultService.label})`, ""));
        Services.SERVICE_ORDER.forEach(id => {
            const option = new Option(Services.getService(id).label, id);
            // Com DID/Tacógrafo/Outro ativos, só serviços com CAN (ou Vision, que não leva adicionais).
            const service = Services.getService(id);
            option.disabled = getCanRequired() && !service.can && !service.vision;
            select.appendChild(option);
        });
        select.value = vehicle.service || "";

        select.addEventListener("change", () => {
            vehicle.service = select.value;
            onChange({ serviceChanged: true });
            // Mostra/esconde as opções do Dual Vision AI neste cartão.
            render();
        });

        serviceLabel.appendChild(select);

        box.append(fieldset, serviceLabel);

        const vision = createVisionOptions(vehicle);
        if (vision) box.appendChild(vision);

        return box;
    }

    /**
     * Dual Vision AI: câmaras extra (até 2) e sensor de porta da viatura,
     * "Igual ao contrato" por defeito. Só aparece quando o serviço efetivo
     * da viatura (o seu ou o do contrato) é o Dual Vision AI.
     */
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

    /** Carwatch: plano e fidelização da viatura ("Igual ao contrato" por defeito). */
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

    /** Opções do cartão conforme o modelo de contrato (null = nenhuma). */
    function createTemplateOptions(vehicle, template) {
        if (template.id === "fleet") return createOptions(vehicle);
        if (template.id === "carwatch") return createPlanOptions(vehicle);
        return null;
    }

    /** Desativa "Adicionar" quando o modelo PDF já não tem mais linhas (particulares). */
    function refreshAddButton(template) {
        const button = $("addContractVehicle");
        if (!button) return;

        const max = getMaxVehicles();
        const full = Number.isFinite(max) && vehicles.length >= max;
        const noun = template.vehicleNoun.toLocaleLowerCase("pt-PT");

        button.disabled = full;
        button.textContent = full
            ? `Limite de ${max} ${noun}s do modelo atingido`
            : `＋ Adicionar ${noun}`;
    }

    /* ------------------------------------------------------------
       RESUMO, AÇÕES EM MASSA E NAVEGAÇÃO
       ------------------------------------------------------------ */

    /** Linha de resumo do cartão recolhido: "AA-11-BB · RENAULT CLIO · CN5 · LIGEIRO MERC.". */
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

    /** Aplica valores a todas as viaturas, com "Desfazer". */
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

    /** Barra por cima da lista: recolher/expandir e aplicar a todas (2 ou mais viaturas). */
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

    /**
     * Mostra uma viatura (expande o cartão, faz scroll e foca o campo).
     * field: "matricula", "marca", …, "tipologia", "service" (opcional).
     */
    function reveal(vehicleId, field = "") {
        if (!vehicles.some(vehicle => vehicle.id === vehicleId)) return false;

        collapsed.delete(vehicleId);
        render();

        const card = $("contractVehicles")?.querySelector(`[data-vehicle-id="${CSS.escape(vehicleId)}"]`);
        if (!card) return false;

        const target = (field && card.querySelector(`[data-field="${CSS.escape(field)}"]`)) || card;
        const focusable = target.matches("input, select") ? target : target.querySelector("input, select");

        card.classList.remove("is-target");
        void card.offsetWidth; // reinicia a animação de destaque
        card.classList.add("is-target");

        target.scrollIntoView({ behavior: "smooth", block: "center" });
        focusable?.focus({ preventScroll: true });
        return true;
    }

    function render() {
        const host = $("contractVehicles");
        if (!host) return;

        const template = Services.getTemplate(getTemplate());
        const noun = template.vehicleNoun;

        refreshAddButton(template);
        renderBulk(template);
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
            card.dataset.collapsed = String(isCollapsed);

            // Cabeçalho: título, resumo (quando recolhido) e botão de recolher/expandir.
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

            // Particulares: as viaturas a mais não cabem no PDF (não há folhas anexas).
            if (Number.isFinite(max) && index >= max) {
                const warning = document.createElement("small");
                warning.className = "vehicle-field-warning";
                warning.textContent = `O modelo só tem ${max} linhas: esta ${noun.toLocaleLowerCase("pt-PT")} não cabe no contrato.`;
                card.appendChild(warning);
            }

            if (!isCollapsed) {
                // Matrícula a toda a largura; Marca/Modelo e Ano/Cor lado a lado.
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
        /** onChange: chamado após alterações feitas pelo utilizador (grava). */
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
        /** Serviços escolhidos explicitamente nas viaturas. */
        servicesInUse: () => [...new Set(vehicles.map(vehicle => vehicle.service).filter(Boolean))],
        load,
        serialize,
        /** Viaturas com o número do cartão ("Viatura N"), sem as completamente vazias. */
        forContract: () => serialize()
            .map((vehicle, index) => ({ ...vehicle, number: index + 1 }))
            .filter(vehicle => !Validation.isEmptyVehicle(vehicle)),
        add,
        clearAll,
        applyDua,
        /**
         * Viaturas com um serviço sem CAN escolhido à mão voltam ao serviço
         * do contrato (usado quando se ativa um adicional que exige CAN).
         * Devolve o número de viaturas alteradas.
         */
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
