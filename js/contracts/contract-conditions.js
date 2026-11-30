/* ============================================================
   CARTRACK — CONTRATOS / CONDIÇÕES DO CONTRATO

   Painel "Condições do contrato":
   - período de fidelização (24 ou 36 meses);
   - serviço por defeito + valor mensal por viatura, lado a lado;
   - valor dos outros serviços escolhidos nas viaturas;
   - serviços adicionais (DID, Tacógrafo, Imobilização, Outro).
     DID, Tacógrafo e Outro exigem CTG3 + CAN: ao ativá-los, o
     serviço passa automaticamente para CTG3 + CAN e o CN5 fica
     indisponível (a Imobilização remota funciona com CN5).

   Guardado em contractData.conditions:
   { term, defaultService, prices: { <serviço>: "9,00" },
     extras: { did, tacografo, imobilizacao, outro } }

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
            extras: Services.defaultExtras()
        };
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
            extras
        };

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
       SERVIÇOS ADICIONAIS
       ------------------------------------------------------------ */

    function renderExtras() {
        const host = $("contractExtras");
        if (!host) return;

        host.replaceChildren();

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
            controls.hidden = !extra.enabled && definition.billing === "escolha";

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
                if (definition.billing === "escolha") controls.hidden = !extra.enabled;

                // DID, Tacógrafo e Outro só existem com CTG3 + CAN: muda o serviço.
                const switched = extra.enabled && definition.requiresCan && ensureCanService();

                refreshCanState(switched);
                onChange({ canRequired: true, defaultServiceChanged: switched });
            });

            row.append(toggle, controls, hint);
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

    /** Muda o serviço por defeito para um com CAN. Devolve true se mudou. */
    function ensureCanService() {
        if (Services.getService(state.defaultService).can) return false;

        state.defaultService = Services.canService();
        $("contractDefaultService").value = state.defaultService;
        renderDefaultPrice();
        renderOtherPrices();
        return true;
    }

    /** Bloqueia serviços sem CAN enquanto houver adicionais que o exigem. */
    function refreshCanState(switched) {
        const requiredBy = Services.canRequiredBy(state.extras);
        const select = $("contractDefaultService");

        [...(select?.options || [])].forEach(option => {
            option.disabled = requiredBy.length > 0 && !Services.getService(option.value).can;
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
        renderOtherPrices();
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
            renderDefaultPrice();
            renderOtherPrices();
            onChange({ defaultServiceChanged: true });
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
        refreshPrices: renderOtherPrices,
        /** Há adicionais ativos que exigem um serviço com CAN? */
        canRequired: () => Services.canRequiredBy(state.extras).length > 0
    };

})(globalThis);
