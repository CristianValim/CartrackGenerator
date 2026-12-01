/* ============================================================
   CARTRACK — CONTRATOS / CONDIÇÕES DOS PARTICULARES

   Painel "Condições do contrato" dos modelos de particulares:

   Carwatch (carros):
   - plano por defeito (Quick Base / Silver / Gold) e fidelização
     por defeito (36 meses, ou 12 meses + instalação); cada viatura
     pode escolher outro plano ou fidelização no seu cartão;
   - tabela de preços (+ IVA) de cada plano, editável: os 9 valores
     são escritos no quadro de preços do PDF.

   Mota:
   - opção de fidelização (as 4 colunas impressas no PDF);
   - tipo de instalação (com/sem ligação direta na bateria);
   - janela dos alertas telefónicos (24 h ou horário).

   Guardado em contractData.privateConditions:
   { carwatch: { plan, term, prices: { base: { m36, i12, m12 }, … } },
     mota: { option, battery, alerts, alertStart, alertEnd } }

   Depende de: CTUtils, CTContractServices
   Global exposto: CTContractPrivateConditions
   ============================================================ */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;
    const Services = root.CTContractServices;

    let state = defaults();
    let onChange = () => {};

    function defaults() {
        return { carwatch: Services.carwatchDefaults(), mota: Services.motaDefaults() };
    }

    const clone = value => JSON.parse(JSON.stringify(value));
    const pick = (value, allowed, fallback) => (allowed.includes(String(value)) ? String(value) : fallback);
    const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ""));

    /** Converte as condições guardadas (ou ausentes). */
    function load(saved) {
        const base = defaults();
        const carwatch = saved?.carwatch || {};
        const mota = saved?.mota || {};

        const prices = base.carwatch.prices;
        Services.CARWATCH_PLAN_ORDER.forEach(plan => {
            Services.CARWATCH_PRICE_KEYS.forEach(({ id }) => {
                const value = carwatch.prices?.[plan]?.[id];
                if (typeof value === "string") prices[plan][id] = value;
            });
        });

        state = {
            carwatch: {
                plan: pick(carwatch.plan, Services.CARWATCH_PLAN_ORDER, base.carwatch.plan),
                term: pick(carwatch.term, Services.CARWATCH_TERM_ORDER, base.carwatch.term),
                prices
            },
            mota: {
                option: pick(mota.option, Services.MOTA_OPTION_ORDER, base.mota.option),
                battery: pick(mota.battery, Object.keys(Services.MOTA_BATTERY), base.mota.battery),
                alerts: pick(mota.alerts, ["24h", "horario"], base.mota.alerts),
                alertStart: isTime(mota.alertStart) ? mota.alertStart : "",
                alertEnd: isTime(mota.alertEnd) ? mota.alertEnd : ""
            }
        };

        render();
    }

    function reset() {
        state = defaults();
        render();
    }

    /* ------------------------------------------------------------
       PEQUENOS CONSTRUTORES DE INTERFACE
       ------------------------------------------------------------ */

    const el = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children.filter(child => child !== null && child !== undefined));
        return node;
    };

    function selectField(labelText, options, value, onSelect) {
        const select = el("select");
        options.forEach(([id, text]) => select.appendChild(new Option(text, id)));
        select.value = value;
        select.addEventListener("change", () => onSelect(select.value));
        return el("label", {}, labelText, select);
    }

    function radioGroup(name, options, value, onSelect) {
        const group = el("div", { className: "private-radio-group" });
        group.setAttribute("role", "radiogroup");

        options.forEach(({ id, label, hint }) => {
            const input = el("input", { type: "radio", name, value: id, checked: value === id });
            input.addEventListener("change", () => { if (input.checked) onSelect(id); });

            group.appendChild(el("label", { className: "private-radio" },
                input,
                el("span", {}, el("strong", { textContent: label }), hint ? el("small", { textContent: hint }) : null)));
        });

        return group;
    }

    /* ------------------------------------------------------------
       CARWATCH
       ------------------------------------------------------------ */

    /** Campo de preço da tabela: assinala valores inválidos ou alterados. */
    function priceCell(plan, key) {
        const definition = Services.CARWATCH_PLANS[plan];
        const keyLabel = Services.CARWATCH_PRICE_KEYS.find(item => item.id === key).label;
        const base = definition.prices[key];

        const input = el("input", {
            type: "text",
            inputMode: "decimal",
            autocomplete: "off",
            value: state.carwatch.prices[plan][key],
            placeholder: base
        });
        input.setAttribute("aria-label", `${definition.label} — ${keyLabel} (€ + IVA)`);

        const refresh = () => {
            const price = Services.parsePrice(input.value);
            const invalid = Number.isNaN(price);
            input.setAttribute("aria-invalid", String(invalid));
            input.dataset.changed = String(!invalid && price !== Services.parsePrice(base));
            input.title = invalid
                ? "Valor inválido (ex.: 8,50)"
                : (input.dataset.changed === "true" ? `Alterado — base ${base} €` : "");
        };

        input.addEventListener("input", () => {
            state.carwatch.prices[plan][key] = input.value.trim();
            refresh();
            onChange();
        });

        input.addEventListener("change", () => {
            const formatted = Services.formatPrice(input.value);
            if (formatted) input.value = state.carwatch.prices[plan][key] = formatted;
            refresh();
            onChange();
        });

        refresh();
        return input;
    }

    function renderCarwatch() {
        const host = $("carwatchConditions");
        if (!host) return;

        const plans = Services.CARWATCH_PLAN_ORDER.map(id => [id, Services.CARWATCH_PLANS[id].label]);
        const terms = Services.CARWATCH_TERM_ORDER.map(id => [id, Services.CARWATCH_TERMS[id].label]);

        const planHint = el("small", { className: "private-hint" });
        const showPlanHint = () => { planHint.textContent = Services.CARWATCH_PLANS[state.carwatch.plan].features; };
        showPlanHint();

        const planField = selectField("Plano por defeito", plans, state.carwatch.plan, value => {
            state.carwatch.plan = value;
            showPlanHint();
            onChange({ defaultsChanged: true });
        });
        planField.appendChild(planHint);

        const termField = selectField("Fidelização por defeito", terms, state.carwatch.term, value => {
            state.carwatch.term = value;
            onChange({ defaultsChanged: true });
        });

        // Tabela de preços: plano × (36 m mensal, 12 m instalação, 12 m mensal)
        const grid = el("div", { className: "private-price-grid" });
        grid.appendChild(el("span"));
        Services.CARWATCH_PRICE_KEYS.forEach(({ short }) =>
            grid.appendChild(el("span", { className: "private-price-head", textContent: short })));

        Services.CARWATCH_PLAN_ORDER.forEach(plan => {
            grid.appendChild(el("span", { className: "private-price-plan", textContent: Services.CARWATCH_PLANS[plan].label }));
            Services.CARWATCH_PRICE_KEYS.forEach(({ id }) => grid.appendChild(priceCell(plan, id)));
        });

        const prices = el("fieldset", { className: "contract-extras" },
            el("legend", { textContent: "Preços (€ + IVA)" }),
            grid);

        host.replaceChildren(
            planField,
            termField,
            prices,
            el("p", {
                className: "small",
                textContent: "Todas as viaturas usam o plano e a fidelização por defeito, exceto se escolheres " +
                    "outros no cartão da viatura. Os preços da tabela são escritos no quadro de preços do contrato. " +
                    "O modelo tem 5 linhas de viaturas."
            })
        );
    }

    /* ------------------------------------------------------------
       MOTA
       ------------------------------------------------------------ */

    function renderMota() {
        const host = $("motaConditions");
        if (!host) return;

        const mota = state.mota;
        const options = Services.MOTA_OPTION_ORDER.map(id => [id, Services.motaOptionLabel(id)]);

        const optionField = selectField("Período de fidelização · custos", options, mota.option, value => {
            mota.option = value;
            onChange();
        });

        const battery = el("fieldset", { className: "contract-extras" },
            el("legend", { textContent: "Tipo de instalação" }),
            radioGroup("motaBattery", Object.values(Services.MOTA_BATTERY), mota.battery, value => {
                mota.battery = value;
                onChange();
            }));

        // Alertas telefónicos: 24 h ou horário (alertas temporários).
        const timeInput = (labelText, key) => {
            const input = el("input", { type: "time", value: mota[key] });
            input.addEventListener("change", () => {
                mota[key] = isTime(input.value) ? input.value : "";
                onChange();
            });
            return el("label", {}, labelText, input);
        };

        const times = el("div", { className: "private-time-row" },
            timeInput("Hora de início", "alertStart"),
            timeInput("Hora de fim", "alertEnd"));
        times.hidden = mota.alerts !== "horario";

        const alerts = el("fieldset", { className: "contract-extras" },
            el("legend", { textContent: "Janela horária para alertas telefónicos" }),
            radioGroup("motaAlerts", [
                { id: "24h", label: "24 horas por dia" },
                { id: "horario", label: "Alertas temporários (horário)" }
            ], mota.alerts, value => {
                mota.alerts = value;
                times.hidden = value !== "horario";
                onChange();
            }),
            times);

        host.replaceChildren(
            optionField,
            battery,
            alerts,
            el("p", { className: "small", textContent: "Os valores estão impressos no contrato. O modelo tem 3 linhas de motociclos." })
        );
    }

    function render() {
        renderCarwatch();
        renderMota();
    }

    function init(options = {}) {
        onChange = options.onChange || onChange;
        render();
    }

    root.CTContractPrivateConditions = {
        init,
        load,
        reset,
        render,
        serialize: () => clone(state),
        /** Condições de um modelo ("carwatch" ou "mota"). */
        get: template => clone(state[template] || {}),
        isTime
    };

})(globalThis);
