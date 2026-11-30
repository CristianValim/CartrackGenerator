/* ============================================================
   CARTRACK — CONTRATOS / VIATURAS

   Lista de viaturas do contrato:
   - criação, edição, remoção e desenho dos cartões;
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
     service: "" (= serviço por defeito do contrato) | "cn5" | "ctg3can" }

   Depende de: CTUtils, CTFormat, CTValidators, CTContractValidation,
               CTContractServices
   Global exposto: CTContractVehicles
   ============================================================ */

(function (root) {
    "use strict";

    const { $, createId, transformInputValue } = root.CTUtils;
    const { toUpperText, toUpperLive, compactPlate, formatPlate, normalizeVehicleColor } = root.CTFormat;    const Validation = root.CTContractValidation;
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
    let getDefaultService = () => Services.DEFAULT_SERVICE;
    let getCanRequired = () => false;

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
            service: ""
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
                service: Services.isService(vehicle.service) ? vehicle.service : ""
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
                service: vehicle.service || ""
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

    function remove(vehicleId) {
        vehicles = vehicles.filter(item => item.id !== vehicleId);
        render();
        onChange({ serviceChanged: true });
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
        const hasValidPlate = Boolean(candidate.matricula);

        let vehicle = hasValidPlate
            ? findByPlate(candidate.matricula) ||
              // Nova análise de um DUA que antes ficou sem matrícula.
              vehicles.find(item => item.duaReview && !item.matricula && sourceFile && item.duaSource === sourceFile)
            : vehicles.find(item => item.duaReview && !item.matricula && item.duaSource === sourceFile);

        let created = false;

        if (!vehicle) {
            vehicle = createEmpty();
            vehicles.push(vehicle);
            created = true;
        }

        vehicle.matricula = hasValidPlate ? candidate.matricula : "";
        vehicle.duaReview = !hasValidPlate;

        if (hasValidPlate) delete vehicle.duaSource;
        else vehicle.duaSource = sourceFile;

        let applied = 0;

        for (const field of ["marca", "modelo", "ano", "cor"]) {
            const value = field === "cor" ? normalizeVehicleColor(candidate[field]) : candidate[field];

            if (!value) continue;

            vehicle[field] = toUpperText(value);
            applied++;
        }

        vehicle.ocrConfidence = cleanConfidence(confidence);

        suggestType(vehicle, candidate.typeHints);

        render();

        return { created, applied, hasValidPlate, plate: candidate.matricula };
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

        const grid = document.createElement("div");
        grid.className = "vehicle-type-grid";
        grid.setAttribute("role", "radiogroup");
        grid.append(document.createElement("span"),
            Object.assign(document.createElement("span"), { textContent: "Mercadorias", className: "vehicle-type-head" }),
            Object.assign(document.createElement("span"), { textContent: "Passageiros", className: "vehicle-type-head" }));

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

        ["Ligeiro", "Pesado"].forEach(group => {
            grid.appendChild(Object.assign(document.createElement("span"), { textContent: group, className: "vehicle-type-row" }));

            Services.VEHICLE_TYPES
                .filter(type => type.group === group)
                .forEach(type => {
                    const cell = document.createElement("label");
                    cell.className = "vehicle-type-cell";
                    cell.appendChild(radio(type));
                    grid.appendChild(cell);
                });
        });

        const otherType = Services.VEHICLE_TYPES.find(type => type.id === "outros");
        const otherLabel = document.createElement("label");
        otherLabel.className = "vehicle-type-outros";
        otherLabel.append(radio(otherType), document.createTextNode("Outros"));

        otherInput.addEventListener("input", () => {
            transformInputValue(otherInput, toUpperLive);
            vehicle.tipologiaOutros = toUpperText(otherInput.value);
            onChange();
        });

        fieldset.append(grid, otherLabel, otherInput);

        // --- Serviço
        const serviceLabel = document.createElement("label");
        serviceLabel.className = "vehicle-service";
        serviceLabel.textContent = "Serviço";

        const select = document.createElement("select");
        const defaultService = Services.getService(getDefaultService());

        select.appendChild(new Option(`Igual ao contrato (${defaultService.label})`, ""));
        Services.SERVICE_ORDER.forEach(id => {
            const option = new Option(Services.getService(id).label, id);
            // Com DID/Tacógrafo/Outro ativos, só serviços com CAN.
            option.disabled = getCanRequired() && !Services.getService(id).can;
            select.appendChild(option);
        });
        select.value = vehicle.service || "";

        select.addEventListener("change", () => {
            vehicle.service = select.value;
            onChange({ serviceChanged: true });
        });

        serviceLabel.appendChild(select);

        box.append(fieldset, serviceLabel);
        return box;
    }

    function render() {
        const host = $("contractVehicles");
        if (!host) return;

        host.replaceChildren();

        if (!vehicles.length) {
            const empty = document.createElement("p");
            empty.className = "empty-message";
            empty.textContent = "Ainda não existem viaturas adicionadas.";
            host.appendChild(empty);
            return;
        }

        vehicles.forEach((vehicle, index) => {
            const card = document.createElement("div");
            card.className = "vehicle-card";

            const header = document.createElement("div");
            header.className = "vehicle-header";

            const title = document.createElement("h3");
            title.textContent = `Viatura ${index + 1}`;
            header.append(title);
            card.appendChild(header);

            FIELD_DEFINITIONS.forEach(definition => card.appendChild(createField(vehicle, definition)));
            card.appendChild(createOptions(vehicle));

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "vehicle-remove";
            removeButton.textContent = "Remover viatura";
            removeButton.addEventListener("click", () => remove(vehicle.id));
            card.appendChild(removeButton);

            host.appendChild(card);
        });
    }

    root.CTContractVehicles = {
        /** onChange: chamado após alterações feitas pelo utilizador (grava). */
        configure: options => {
            onChange = options.onChange || onChange;
            getDefaultService = options.getDefaultService || getDefaultService;
            getCanRequired = options.getCanRequired || getCanRequired;
        },
        render,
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
                if (vehicle.service && !Services.getService(vehicle.service).can) {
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
