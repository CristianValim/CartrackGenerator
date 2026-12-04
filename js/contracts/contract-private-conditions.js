/*
 * "Condições do contrato" for the private client templates.
 *
 * Carwatch (cars): default plan (Quick Base / Silver / Gold) and default
 * term (36 months without installation or 12 with). Each vehicle can override
 * both. The price table (+ VAT) is fixed and read-only; its 9 values are
 * printed in the PDF.
 *
 * Mota (fixed values printed on the PDF): term + installation (the 4 PDF
 * columns), installation type (with/without direct battery connection) and
 * the phone alert window (24 h or scheduled).
 *
 * Saved in contractData.privateConditions:
 *   { carwatch: { plan, term, prices: { base: { m36, i12, m12 }, … } },
 *     mota: { option, battery, alerts, alertStart, alertEnd } }
 */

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

    // Normalises saved (or missing) conditions.
    function load(saved) {
        const base = defaults();
        const carwatch = saved?.carwatch || {};
        const mota = saved?.mota || {};

        state = {
            carwatch: {
                plan: pick(carwatch.plan, Services.CARWATCH_PLAN_ORDER, base.carwatch.plan),
                term: pick(carwatch.term, Services.CARWATCH_TERM_ORDER, base.carwatch.term),
                // Prices are fixed; values edited in older versions are ignored.
                prices: base.carwatch.prices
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

    // Small UI builders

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

    // Carwatch. Prices come from the PDF template; the client only picks the
    // plan and the term.

    // Read-only price cell.
    function priceCell(plan, key) {
        const definition = Services.CARWATCH_PLANS[plan];
        const keyLabel = Services.CARWATCH_PRICE_KEYS.find(item => item.id === key).label;
        const cell = el("span", { className: "private-price-value", textContent: `${definition.prices[key]} €` });
        cell.title = `${definition.label} — ${keyLabel} (€ + IVA)`;
        return cell;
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

        const termField = selectField("Fidelização e instalação por defeito", terms, state.carwatch.term, value => {
            state.carwatch.term = value;
            onChange({ defaultsChanged: true });
        });

        // plan x (36 m monthly, 12 m installation, 12 m monthly)
        const grid = el("div", { className: "private-price-grid" });
        grid.appendChild(el("span"));
        Services.CARWATCH_PRICE_KEYS.forEach(({ short }) =>
            grid.appendChild(el("span", { className: "private-price-head", textContent: short })));

        Services.CARWATCH_PLAN_ORDER.forEach(plan => {
            grid.appendChild(el("span", { className: "private-price-plan", textContent: Services.CARWATCH_PLANS[plan].label }));
            Services.CARWATCH_PRICE_KEYS.forEach(({ id }) => grid.appendChild(priceCell(plan, id)));
        });

        const prices = el("fieldset", { className: "contract-extras" },
            el("legend", { textContent: "Preços fixos (€ + IVA)" }),
            grid);

        host.replaceChildren(
            planField,
            termField,
            prices,
            el("p", {
                className: "small",
                textContent: "Os valores são fixos. O cliente escolhe o plano e se quer 36 meses sem instalação " +
                    "ou 12 meses com instalação; cada viatura pode ter outra escolha no seu cartão. " +
                    "O modelo tem 5 linhas de viaturas."
            })
        );
    }

    // Mota

    function renderMota() {
        const host = $("motaConditions");
        if (!host) return;

        const mota = state.mota;
        const options = Services.MOTA_OPTION_ORDER.map(id => [id, Services.motaOptionLabel(id)]);

        const optionField = selectField("Fidelização e instalação (valores fixos)", options, mota.option, value => {
            mota.option = value;
            onChange();
        });

        const battery = el("fieldset", { className: "contract-extras" },
            el("legend", { textContent: "Tipo de instalação" }),
            radioGroup("motaBattery", Object.values(Services.MOTA_BATTERY), mota.battery, value => {
                mota.battery = value;
                onChange();
            }));

        // Phone alerts: 24 h or a time window (temporary alerts).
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
            el("p", { className: "small", textContent: "Os valores são fixos e estão impressos no contrato: o cliente só escolhe a fidelização e se paga instalação. O modelo tem 3 linhas de motociclos." })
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
        // Conditions for "carwatch" or "mota".
        get: template => clone(state[template] || {}),
        isTime
    };

})(globalThis);
