/* ============================================================
   CARTRACK — CONTRATOS / CONDIÇÕES DO CONTRATO

   Painel "Condições do contrato":
   - período de fidelização (24 ou 36 meses);
   - serviço por defeito + valor mensal por viatura, lado a lado;
   - valor dos outros serviços escolhidos nas viaturas;
   - serviços adicionais (DID, Tacógrafo, Imobilização, Trackfuel, Outro).
     DID, Tacógrafo, Trackfuel e Outro exigem CTG3 + CAN: ao ativá-los, o
     serviço passa automaticamente para CTG3 + CAN e o CN5 fica
     indisponível (a Imobilização remota funciona com CN5).

   - opções do Vision (instalação por viatura; no Dual Vision AI,
     câmaras extra e sensor de porta por defeito e os seus preços).

   Guardado em contractData.conditions:
   { term, defaultService, prices: { <serviço>: "9,00" },
     extras: { did, tacografo, imobilizacao, inibicao, trackfuel, outro },
     vision: { installation, cameraMonthly, cameraInstallation,
               doorSensorMonthly, cameras, doorSensor } }

   Depende de: CTUtils, CTContractServices
   Global exposto: CTContractConditions
   ============================================================ */

(function (root) {
    "use strict";

    const { $, transformInputValue } = root.CTUtils;
    const Services = root.CTContractServices;

    let state = defaults();
    let onChange = () => {};
    let getServicesInUse = () => [];

    function defaults() {
        return {
            term: Services.DEFAULT_TERM,
            defaultService: Services.DEFAULT_SERVICE,
            prices: Services.basePrices(),
            extras: Services.defaultExtras(),
            vision: Services.defaultVision()
        };
    }

    /** Opções do Vision guardadas (ou ausentes, em versões antigas). */
    function loadVision(saved) {
        const vision = Services.defaultVision();
        if (!saved) return vision;

        ["installation", "cameraMonthly", "cameraInstallation", "doorSensorMonthly"].forEach(key => {
            if (typeof saved[key] === "string") vision[key] = saved[key];
        });

        const cameras = Number(saved.cameras);
        if (Number.isInteger(cameras) && cameras >= 0 && cameras <= Services.VISION.maxCameras) {
            vision.cameras = String(cameras);
        }

        vision.doorSensor = Boolean(saved.doorSensor);

        // "Outros" do Dual Vision AI (versões anteriores à 2.15.2 não o têm).
        const other = saved.other || {};
        vision.other = {
            enabled: Boolean(other.enabled),
            description: typeof other.description === "string" ? other.description : "",
            price: typeof other.price === "string" ? other.price : "",
            per: other.per === "vehicle" ? "vehicle" : "camera"
        };
        return vision;
    }

    /** Converte as condições guardadas (ou ausentes, em versões antigas). */
    function load(saved) {
        const base = defaults();
        const extras = Services.defaultExtras();

        Object.keys(extras).forEach(id => {
            extras[id] = { ...extras[id], ...(saved?.extras?.[id] || {}) };
            extras[id].enabled = Boolean(extras[id].enabled);
        });

        state = {
            term: Services.TERMS.includes(String(saved?.term)) ? String(saved.term) : base.term,
            defaultService: Services.isService(saved?.defaultService) ? saved.defaultService : base.defaultService,
            prices: { ...base.prices, ...(saved?.prices || {}) },
            extras,
            vision: loadVision(saved?.vision)
        };

        // Contratos antigos com Vision e adicionais ligados: o Vision não os admite.
        if (Services.isVisionService(state.defaultService)) clearExtras();

        render();
    }

    const clone = value => JSON.parse(JSON.stringify(value));
    const serialize = () => clone(state);
    const get = () => clone(state);

    function reset() {
        state = defaults();
        render();
    }

    /* ------------------------------------------------------------
       CAMPOS DE PREÇO
       ------------------------------------------------------------ */

    /**
     * Pequena nota por baixo do valor:
     * - "valor inválido" só quando há texto que não é um número;
     * - "0,00 € = OFERTA no contrato";
     * - "alterado — base X €" quando difere do valor base.
     */
    function updateHint(hint, value, base) {
        if (!hint) return;

        const text0 = String(value ?? "").trim();
        const price = Services.parsePrice(text0);
        let text = "";
        let status = "";

        if (text0 && Number.isNaN(price)) {
            text = "Valor inválido (ex.: 9,00).";
            status = "error";
        } else if (price === 0) {
            text = "0,00 € = OFERTA no contrato";
        } else if (base && !Number.isNaN(price) && price !== Services.parsePrice(base)) {
            text = `Alterado — base ${base} €`;
            status = "changed";
        }

        hint.textContent = text;
        hint.dataset.state = status;
        hint.hidden = !text;
    }

    /**
     * Campo de preço "[ 9,00 ] €".
     * read/write: obtém/guarda o valor no estado; base: valor de referência.
     */
    function priceInput({ read, write, base, hint, suffix = "€", ariaLabel }) {
        const wrapper = document.createElement("span");
        wrapper.className = "contract-price-input";

        const input = document.createElement("input");
        input.type = "text";
        input.inputMode = "decimal";
        input.autocomplete = "off";
        input.value = read() ?? "";
        input.placeholder = base() || "0,00";
        if (ariaLabel) input.setAttribute("aria-label", ariaLabel);

        const unit = document.createElement("span");
        unit.textContent = suffix;

        bindPrice(input, { read, write, base, hint });
        wrapper.append(input, unit);

        return { wrapper, input };
    }

    function bindPrice(input, { write, base, hint }) {
        input.addEventListener("input", () => {
            write(input.value.trim());
            updateHint(hint, input.value, base());
            onChange();
        });

        input.addEventListener("change", () => {
            const formatted = Services.formatPrice(input.value);
            if (formatted) {
                input.value = formatted;
                write(formatted);
            }
            updateHint(hint, input.value, base());
            onChange();
        });

        updateHint(hint, input.value, base());
    }

    const makeHint = () => {
        const hint = document.createElement("small");
        hint.className = "contract-price-hint";
        return hint;
    };

    /* ------------------------------------------------------------
       SERVIÇOS POR VIATURA
       ------------------------------------------------------------ */

    /** Preço do serviço por defeito (campo fixo ao lado do seletor). */
    function renderDefaultPrice() {
        const input = $("contractDefaultPrice");
        const service = Services.getService(state.defaultService);

        if (!input) return;

        input.value = state.prices[state.defaultService] ?? service.price;
        input.placeholder = service.price;
        updateHint($("contractDefaultPriceHint"), input.value, service.price);
    }

    /** Outros serviços escolhidos nas viaturas: "CN5 (viaturas) [ 9,00 ] €". */
    function renderOtherPrices() {
        const host = $("contractServicePrices");
        if (!host) return;

        host.replaceChildren();

        const inUse = new Set(getServicesInUse());

        Services.SERVICE_ORDER
            .filter(id => id !== state.defaultService && inUse.has(id))
            .forEach(id => {
                const service = Services.getService(id);
                const row = document.createElement("div");
                row.className = "contract-line";

                const name = document.createElement("span");
                name.className = "contract-line-name";
                name.textContent = `${service.label} (em viaturas)`;

                const hint = makeHint();
                const { wrapper } = priceInput({
                    read: () => state.prices[id] ?? service.price,
                    write: value => { state.prices[id] = value; },
                    base: () => service.price,
                    hint,
                    ariaLabel: `Valor mensal por viatura — ${service.label}`
                });

                row.append(name, wrapper, hint);
                host.appendChild(row);
            });
    }

    /* ------------------------------------------------------------
       VISION
       Só aparece quando o serviço por defeito ou alguma viatura usa
       um serviço Vision. As câmaras extra e o sensor de porta só
       quando é usado o Dual Vision AI (são o valor por defeito das
       viaturas Dual Vision AI; cada cartão pode escolher outro).
       ------------------------------------------------------------ */

    /** Serviços usados: o serviço por defeito e os escolhidos nas viaturas. */
    const servicesUsed = () => new Set([state.defaultService, ...getServicesInUse()]);

    /** Linha "Nome  [ valor ] €". */
    function priceLine(labelText, { read, write, base, suffix, ariaLabel }) {
        const row = document.createElement("div");
        row.className = "contract-line";

        const name = document.createElement("span");
        name.className = "contract-line-name";
        name.textContent = labelText;

        const hint = makeHint();
        const { wrapper } = priceInput({ read, write, base, hint, suffix, ariaLabel: ariaLabel || labelText });

        row.append(name, wrapper, hint);
        return row;
    }

    /**
     * Dual Vision AI · Outros: descritivo + valor de instalação, por câmara extra
     * ou por viatura (ex.: "CÂMARAS EXTRA INSTALADAS COM SUPORTE FEITO SOB MEDIDA"
     * a 15,00 € cada). Vai para os Comentários e soma ao Custo da Instalação.
     */
    function visionOtherRow(vision) {
        const other = vision.other || (vision.other = Services.defaultVisionOther());

        const row = document.createElement("div");
        row.className = "contract-extra contract-vision-other";
        row.dataset.enabled = String(other.enabled);

        const toggle = document.createElement("label");
        toggle.className = "contract-extra-toggle";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = other.enabled;
        toggle.append(checkbox, document.createTextNode("Outros"));

        const controls = document.createElement("div");
        controls.className = "contract-extra-controls";
        controls.hidden = !other.enabled;

        const description = document.createElement("textarea");
        description.className = "contract-extra-name contract-vision-other-text";
        description.rows = 3;
        description.placeholder = "Descritivo (ex.: câmaras extra instaladas com suporte feito sob medida)";
        description.value = other.description;
        description.setAttribute("aria-label", "Outros — descritivo");
        description.addEventListener("input", () => {
            transformInputValue(description, value => value.toLocaleUpperCase("pt-PT"));
            other.description = description.value.trim();
            onChange();
        });

        const hint = makeHint();
        const { wrapper } = priceInput({
            read: () => other.price,
            write: value => { other.price = value; },
            base: () => "",
            hint,
            suffix: "€ inst.",
            ariaLabel: "Outros — valor de instalação"
        });

        const per = document.createElement("select");
        per.setAttribute("aria-label", "Outros — o valor é");
        per.append(new Option("por câmara extra", "camera"), new Option("por viatura", "vehicle"));
        per.value = other.per;
        per.addEventListener("change", () => {
            other.per = per.value;
            onChange();
        });

        const priceRow = document.createElement("div");
        priceRow.className = "contract-vision-other-price";
        priceRow.append(wrapper, per);

        controls.append(description, priceRow);

        checkbox.addEventListener("change", () => {
            other.enabled = checkbox.checked;
            row.dataset.enabled = String(other.enabled);
            controls.hidden = !other.enabled;
            onChange();
        });

        row.append(toggle, controls, hint);
        return row;
    }

    function renderVision() {
        const host = $("contractVisionOptions");
        if (!host) return;

        const used = [...servicesUsed()];
        const usesVision = used.some(Services.isVisionService);
        const usesExtras = used.some(Services.allowsVisionExtras);

        host.replaceChildren();
        host.hidden = !usesVision;
        if (!usesVision) return;

        const vision = state.vision;
        const base = Services.VISION;

        const legend = document.createElement("legend");
        legend.textContent = "Vision";
        host.appendChild(legend);

        host.appendChild(priceLine("Instalação por viatura", {
            read: () => vision.installation,
            write: value => { vision.installation = value; },
            base: () => base.installation,
            suffix: "€ inst.",
            ariaLabel: "Instalação Vision por viatura"
        }));

        if (usesExtras) {
            const title = document.createElement("span");
            title.className = "contract-field-title";
            title.textContent = "Dual Vision AI · opções por viatura";
            host.appendChild(title);

            // Câmaras extra por defeito (0 a 2)
            const camerasLabel = document.createElement("label");
            camerasLabel.className = "contract-vision-select";
            camerasLabel.textContent = "Câmaras extra";

            const cameras = document.createElement("select");
            for (let n = 0; n <= base.maxCameras; n++) {
                cameras.appendChild(new Option(Services.camerasLabel(n), String(n)));
            }
            cameras.value = vision.cameras;
            cameras.addEventListener("change", () => {
                vision.cameras = cameras.value;
                onChange({ visionDefaultsChanged: true });
            });
            camerasLabel.appendChild(cameras);
            host.appendChild(camerasLabel);

            host.appendChild(priceLine("Câmara extra · mensalidade (cada)", {
                read: () => vision.cameraMonthly,
                write: value => { vision.cameraMonthly = value; },
                base: () => base.cameraMonthly,
                suffix: "€/mês"
            }));

            host.appendChild(priceLine("Câmara extra · instalação (cada)", {
                read: () => vision.cameraInstallation,
                write: value => { vision.cameraInstallation = value; },
                base: () => base.cameraInstallation,
                suffix: "€ inst."
            }));

            // Sensor de porta por defeito
            const sensorRow = document.createElement("div");
            sensorRow.className = "contract-extra";
            sensorRow.dataset.enabled = String(vision.doorSensor);

            const toggle = document.createElement("label");
            toggle.className = "contract-extra-toggle";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = vision.doorSensor;
            toggle.append(checkbox, document.createTextNode("Sensor de porta"));

            const hint = makeHint();
            const { wrapper } = priceInput({
                read: () => vision.doorSensorMonthly,
                write: value => { vision.doorSensorMonthly = value; },
                base: () => base.doorSensorMonthly,
                hint,
                suffix: "€/mês",
                ariaLabel: "Sensor de porta — mensalidade"
            });

            checkbox.addEventListener("change", () => {
                vision.doorSensor = checkbox.checked;
                sensorRow.dataset.enabled = String(checkbox.checked);
                onChange({ visionDefaultsChanged: true });
            });

            sensorRow.append(toggle, wrapper, hint);
            host.appendChild(sensorRow);

            host.appendChild(visionOtherRow(vision));
        }

        const note = document.createElement("p");
        note.className = "small";
        note.textContent = (usesExtras
            ? `Máximo de ${base.maxCameras} câmaras extra, só no Dual Vision AI. Cada viatura pode escolher outra configuração no seu cartão. `
            : "") +
            "Os valores de instalação e das opções Vision vão para os Comentários do contrato.";
        host.appendChild(note);
    }

    /** Preços dos outros serviços e opções do Vision (dependem dos serviços usados). */
    function refreshServicePrices() {
        renderOtherPrices();
        renderVision();
    }

    /* ------------------------------------------------------------
       SERVIÇOS ADICIONAIS
       ------------------------------------------------------------ */

    function renderExtras() {
        const host = $("contractExtras");
        if (!host) return;

        host.replaceChildren();

        // O Vision não admite periféricos: sem serviços adicionais.
        if (Services.isVisionService(state.defaultService)) {
            const note = document.createElement("p");
            note.className = "contract-extras-blocked";
            note.textContent =
                `${Services.getService(state.defaultService).label} não admite periféricos: ` +
                "sem serviços adicionais no contrato.";
            host.appendChild(note);
            refreshCanState(false);
            return;
        }

        Services.EXTRA_ORDER.forEach(id => {
            const definition = Services.EXTRAS[id];
            const extra = state.extras[id];

            const row = document.createElement("div");
            row.className = "contract-extra";
            row.dataset.extra = id;
            row.dataset.enabled = String(extra.enabled);

            const toggle = document.createElement("label");
            toggle.className = "contract-extra-toggle";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = extra.enabled;

            toggle.append(checkbox, document.createTextNode(definition.label));

            const controls = document.createElement("div");
            controls.className = "contract-extra-controls";
            controls.hidden = !extra.enabled && (definition.billing === "escolha" || definition.billing === "trackfuel");

            const hint = makeHint();

            if (definition.billing === "mensal" || definition.billing === "instalacao") {
                const { wrapper, input } = priceInput({
                    read: () => extra.price,
                    write: value => { extra.price = value; },
                    base: () => definition.price,
                    hint,
                    suffix: definition.billing === "mensal" ? "€/mês" : "€ inst.",
                    ariaLabel: `${definition.label} — valor`
                });
                input.disabled = !extra.enabled;
                checkbox.addEventListener("change", () => { input.disabled = !checkbox.checked; });
                controls.appendChild(wrapper);
            }

            // Trackfuel: mensalidade + peças por viatura (tampas, sirene, adaptadores Scania).
            if (definition.billing === "trackfuel") {
                const { wrapper } = priceInput({
                    read: () => extra.price,
                    write: value => { extra.price = value; },
                    base: () => definition.price,
                    hint,
                    suffix: "€/mês",
                    ariaLabel: "Trackfuel — mensalidade por viatura"
                });

                // Resumo do equipamento por viatura (vai para "Custo do Equipamento").
                const summary = document.createElement("div");
                summary.className = "trackfuel-summary";
                const summaryHead = document.createElement("div");
                summaryHead.className = "trackfuel-summary-head";
                const summaryLabel = document.createElement("span");
                summaryLabel.textContent = "Equipamento por viatura";
                const summaryTotal = document.createElement("strong");
                summaryHead.append(summaryLabel, summaryTotal);
                const summaryParts = document.createElement("small");
                const summaryNote = document.createElement("small");
                summaryNote.textContent = "Vai para \"Custo do Equipamento\"; o detalhe das peças vai para os Comentários.";
                summary.append(summaryHead, summaryParts, summaryNote);

                const refreshTotal = () => {
                    const equipment = Services.trackfuelEquipment(extra);
                    summaryTotal.textContent = `${Services.formatPrice(equipment.total)} €`;
                    summaryParts.textContent = equipment.parts
                        .map(part => `${part.qty > 1 ? part.qty + "× " : ""}${part.name}`)
                        .join(" · ");
                };

                /** Campo com o rótulo por cima (mensalidade, tampas, adaptadores). */
                const field = (caption, control) => {
                    const box = document.createElement("label");
                    box.className = "trackfuel-field";
                    const text = document.createElement("span");
                    text.textContent = caption;
                    box.append(text, control);
                    return box;
                };

                const quantity = (caption, key, min, max) => {
                    const select = document.createElement("select");
                    select.setAttribute("aria-label", `${caption} por viatura`);
                    for (let n = min; n <= max; n++) select.appendChild(new Option(String(n), String(n)));
                    select.value = String(extra[key] ?? min);
                    select.addEventListener("change", () => {
                        extra[key] = select.value;
                        refreshTotal();
                        onChange();
                    });
                    return field(caption, select);
                };

                const grid = document.createElement("div");
                grid.className = "trackfuel-grid";
                grid.append(
                    field("Mensalidade", wrapper),
                    quantity("Tampas", "caps", 1, Services.TRACKFUEL_MAX.caps),
                    quantity("Adapt. Scania", "adapters", 0, Services.TRACKFUEL_MAX.adapters)
                );

                const siren = document.createElement("label");
                siren.className = "trackfuel-siren";
                const sirenBox = document.createElement("input");
                sirenBox.type = "checkbox";
                sirenBox.checked = Boolean(extra.siren);
                sirenBox.addEventListener("change", () => {
                    extra.siren = sirenBox.checked;
                    refreshTotal();
                    onChange();
                });
                siren.append(sirenBox, document.createTextNode(
                    ` Sirene de segurança (${root.CTCatalog.TRACKFUEL.items.siren.unit} €)`
                ));

                controls.classList.add("trackfuel-controls");
                controls.append(grid, siren, summary);
                refreshTotal();
            }

            if (definition.billing === "escolha") {
                const name = document.createElement("input");
                name.type = "text";
                name.className = "contract-extra-name";
                name.placeholder = "Nome do adicional";
                name.autocomplete = "off";
                name.value = extra.name || "";
                name.setAttribute("aria-label", "Nome do adicional");
                name.addEventListener("input", () => {
                    transformInputValue(name, value => value.toLocaleUpperCase("pt-PT"));
                    extra.name = name.value.trim();
                    onChange();
                });

                const { wrapper } = priceInput({
                    read: () => extra.price,
                    write: value => { extra.price = value; },
                    base: () => "",
                    hint,
                    ariaLabel: "Valor do adicional"
                });

                const billing = document.createElement("select");
                billing.setAttribute("aria-label", "Tipo de custo");
                billing.append(new Option("/mês", "mensal"), new Option("instalação", "instalacao"));
                billing.value = extra.billing || "mensal";
                billing.addEventListener("change", () => {
                    extra.billing = billing.value;
                    onChange();
                });

                controls.append(name, wrapper, billing);
            }

            checkbox.addEventListener("change", () => {
                extra.enabled = checkbox.checked;
                row.dataset.enabled = String(extra.enabled);
                if (definition.billing === "escolha" || definition.billing === "trackfuel") controls.hidden = !extra.enabled;

                // Dependências (ex.: Inibição de arranque requer DID): liga o requisito
                // ao ativar; desliga o dependente quando o requisito é desligado.
                let dependencyChanged = false;
                if (extra.enabled && definition.requires && !state.extras[definition.requires]?.enabled) {
                    state.extras[definition.requires].enabled = true;
                    dependencyChanged = true;
                }
                if (!extra.enabled) {
                    Services.EXTRA_ORDER.forEach(otherId => {
                        if (Services.EXTRAS[otherId].requires === id && state.extras[otherId]?.enabled) {
                            state.extras[otherId].enabled = false;
                            dependencyChanged = true;
                        }
                    });
                }
                if (dependencyChanged) {
                    const switched = extra.enabled && definition.requiresCan && ensureCanService();
                    renderExtras();
                    refreshCanState(switched);
                    onChange({ canRequired: true, defaultServiceChanged: switched });
                    return;
                }

                // DID, Tacógrafo e Outro só existem com CTG3 + CAN: muda o serviço.
                const switched = extra.enabled && definition.requiresCan && ensureCanService();

                refreshCanState(switched);
                onChange({ canRequired: true, defaultServiceChanged: switched });
            });

            row.append(toggle, controls, hint);

            if (definition.note) {
                const note = document.createElement("small");
                note.className = "contract-extra-note";
                note.textContent = definition.note;
                row.appendChild(note);
            }

            host.appendChild(row);
        });

        const notice = document.createElement("p");
        notice.id = "contractCanNotice";
        notice.className = "contract-can-notice";
        host.appendChild(notice);

        refreshCanState(false);
    }

    /* ------------------------------------------------------------
       ADICIONAIS QUE EXIGEM CTG3 + CAN
       ------------------------------------------------------------ */

    /** Desliga todos os serviços adicionais. Devolve true se algum estava ligado. */
    function clearExtras() {
        let changed = false;
        Object.values(state.extras).forEach(extra => {
            if (extra.enabled) {
                extra.enabled = false;
                changed = true;
            }
        });
        return changed;
    }

    /** Muda o serviço por defeito para um com CAN. Devolve true se mudou. */
    function ensureCanService() {
        if (Services.getService(state.defaultService).can) return false;

        state.defaultService = Services.canService();
        $("contractDefaultService").value = state.defaultService;
        renderDefaultPrice();
        refreshServicePrices();
        return true;
    }

    /** Bloqueia serviços sem CAN enquanto houver adicionais que o exigem. */
    function refreshCanState(switched) {
        const requiredBy = Services.canRequiredBy(state.extras);
        const select = $("contractDefaultService");

        [...(select?.options || [])].forEach(option => {
            // Os serviços Vision continuam disponíveis: ao escolhê-los, os adicionais são retirados.
            const service = Services.getService(option.value);
            option.disabled = requiredBy.length > 0 && !service.can && !service.vision;
        });

        const notice = $("contractCanNotice");
        if (!notice) return;

        const names = requiredBy.map(id => Services.EXTRAS[id].short || Services.EXTRAS[id].label);

        notice.hidden = !names.length;
        notice.textContent = names.length
            ? `${names.join(", ")} exige${names.length > 1 ? "m" : ""} ${Services.getService(Services.canService()).label}` +
              (switched ? ": o serviço do contrato passou para " + Services.getService(Services.canService()).label + "." : ".")
            : "";
    }

    /* ------------------------------------------------------------
       DESENHO E EVENTOS
       ------------------------------------------------------------ */

    function render() {
        const term = $("contractTerm");
        const select = $("contractDefaultService");

        if (term) term.value = state.term;

        if (select) {
            if (!select.options.length) {
                Services.SERVICE_ORDER.forEach(id => select.appendChild(new Option(Services.getService(id).label, id)));
            }
            select.value = state.defaultService;
        }

        renderDefaultPrice();
        refreshServicePrices();
        renderExtras();
    }

    function init(options = {}) {
        onChange = options.onChange || onChange;
        getServicesInUse = options.getServicesInUse || getServicesInUse;

        $("contractTerm")?.addEventListener("change", event => {
            state.term = event.target.value;
            onChange();
        });

        $("contractDefaultService")?.addEventListener("change", event => {
            state.defaultService = event.target.value;

            // Vision: retira os serviços adicionais (os preços ficam guardados).
            const extrasRemoved = Services.isVisionService(state.defaultService) && clearExtras();

            renderDefaultPrice();
            refreshServicePrices();
            renderExtras();
            onChange({ defaultServiceChanged: true, canRequired: extrasRemoved });
        });

        const defaultPrice = $("contractDefaultPrice");

        if (defaultPrice) {
            bindPrice(defaultPrice, {
                write: value => { state.prices[state.defaultService] = value; },
                base: () => Services.getService(state.defaultService).price,
                hint: $("contractDefaultPriceHint")
            });
        }

        render();
    }

    root.CTContractConditions = {
        init,
        load,
        serialize,
        reset,
        get,
        /** Volta a desenhar os preços (ex.: uma viatura passou a usar outro serviço). */
        refreshPrices: refreshServicePrices,
        /** Há adicionais ativos que exigem um serviço com CAN? */
        canRequired: () => Services.canRequiredBy(state.extras).length > 0
    };

})(globalThis);
