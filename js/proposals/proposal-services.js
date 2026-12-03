/* ============================================================
   CARTRACK — PROPOSTAS / EDITOR DA TABELA DE SERVIÇOS

   Desenha e edita as linhas de serviço da proposta ativa, em
   cartões (descrição; preços com etiqueta; ações): sub-pontos,
   reordenação (▲ ▼), remoção com "Desfazer", linhas
   personalizadas e serviços prontos.

   Guarda a lista do modelo ativo; a troca de modelo e a
   gravação são feitas por proposal-form.js (via onChange).

   Depende de: CT (templates, rules, pricing), CTUtils, CTToast
   Global exposto: CTProposalServices
   ============================================================ */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;
    const CT = root.CT;

    let services = [];
    let templateKey = "standard";
    let onChange = () => {};

    /** Define a lista ativa (sem copiar: é a mesma referência guardada por modelo). */
    function set(list, key) {
        services = list;
        templateKey = key;

        // Empresas: Instalação, Lembretes e Formação sempre presentes e com os valores de sempre.
        if (CT.TEMPLATES[key]?.kind !== "vision" && CT.normalizeFleet) CT.normalizeFleet(services);
    }

    const isFixed = i => CT.TEMPLATES[templateKey]?.kind !== "vision" && CT.isFixedLine?.(services[i]);

    const get = () => services;

    function sort() {
        services = CT.sortServices(services, templateKey);
    }

    /** Acrescenta uma linha e reaplica a ordenação automática. */
    function insert(svc) {
        services.push(svc);
        sort();
    }

    function addEmptyRow() {
        insert({ description: "", monthly: "", unit: "", bullets: [] });
        render();
        onChange();
    }

    const hasLine = regex => services.some(svc => regex.test(svc.description || ""));

    /**
     * Adiciona um serviço pronto, com as respetivas dependências.
     * Devolve { added, message }:
     *   added=false -> message explica porque não foi adicionado;
     *   added=true  -> message (opcional) informa de uma linha extra.
     */
    function addPreset(key) {
        const lines = key ? CT.presetLines(key) : [];
        if (!lines.length) return { added: false, message: "" };

        let message = "";

        // Câmara Extra e Sensor de porta: sem duplicados e garantem o Dual Vision AI.
        if (key === "extracam" || key === "doorsensor") {
            const name = key === "extracam" ? "Câmara Extra" : "Sensor de porta";

            if (hasLine(key === "extracam" ? CT.LINE_RE.extraCamera : CT.LINE_RE.doorSensor)) {
                return {
                    added: false,
                    message: key === "extracam"
                        ? "A linha Câmara Extra já existe (o preço é por câmara; máximo de 2 por viatura)."
                        : "A linha Sensor de porta já existe."
                };
            }

            if (!hasLine(CT.LINE_RE.dualVisionAi)) {
                insert({ ...CT.SERVICE_PRESETS.dualai, bullets: [] });
                message = `Adicionei também a linha Cartrack Dual Vision AI (obrigatória para ${name === "Câmara Extra" ? "a Câmara Extra" : "o Sensor de porta"}).`;
            }
        }

        // Serviços adicionais das propostas de empresas.
        const addon = CT.FLEET_ADDONS?.[key];

        if (addon) {
            // Ligação CAN-BUS sozinha (proposta só de localização): fica numa linha
            // própria (2,00 €), separada do Sistema Base (9,00 €).
            if (key === "can" && CT.hasCan(services)) {
                return { added: false, message: "A Ligação CAN-BUS já está na tabela." };
            }

            if (addon.match && hasLine(addon.match)) {
                return { added: false, message: `A linha ${addon.name} já existe.` };
            }

            const added = [];

            // Inibição de arranque: garante o Driver ID.
            if (key === "starter" && !hasLine(CT.FLEET_ADDONS.driverid.match)) {
                insert(CT.presetService("driverid"));
                added.push("Driver ID (obrigatório para a inibição de arranque)");
            }

            // Todos os adicionais (exceto imobilização e inibição) exigem a Ligação CAN-BUS:
            // a linha do Sistema Base passa a "Serviço Base + Ligação CAN-BUS" (uma só linha).
            // Também junta as linhas separadas de propostas antigas.
            if (addon.needsCan) {
                const hadCan = CT.hasCan(services);
                if (CT.mergeBaseCan(services)) {
                    sort();
                    if (!hadCan) added.push(`Ligação CAN-BUS (obrigatória para ${addon.name}), junta ao Serviço Base`);
                }
            }

            if (added.length) message = `Adicionei também: ${added.join("; ")}.`;

            if (key === "trackfuel") {
                message = (message ? message + " " : "") + "Apaga as linhas do Trackfuel que não forem necessárias (sirene, adaptador Scania).";
            }
        }

        lines.forEach(line => services.push(line));
        sort();
        render();

        return { added: true, message };
    }

    /* ------------------------------------------------------------
       DESENHO DAS LINHAS
       ------------------------------------------------------------ */

    function makeButton(className, text, title, disabled, onClick) {
        const button = document.createElement("button");

        button.type = "button";
        if (className) button.className = className;
        button.textContent = text;
        if (title) button.title = title;
        button.disabled = Boolean(disabled);
        button.addEventListener("click", onClick);

        return button;
    }

    /** Assinala as linhas sem descrição (erro de validação). */
    function markInvalid(indexes) {
        // Um cartão por linha (as linhas fixas não têm campo de descrição).
        const inputs = [...($("services")?.querySelectorAll(".service") || [])]
            .map(card => card.querySelector(".service-description input"));
        inputs.forEach((input, index) => {
            input?.setAttribute("aria-invalid", String(indexes.includes(index)));
        });
        return inputs[indexes[0]] || null;
    }

    function swap(a, b) {
        [services[a], services[b]] = [services[b], services[a]];

        // Ordem manual: não reaplicar a ordenação automática.
        render();
        onChange();
    }

    /** Remove a linha, com "Desfazer" durante alguns segundos. */
    function removeAt(index) {
        const [removed] = services.splice(index, 1);
        render();
        onChange();

        const name = String(removed?.description || "").trim();

        root.CTToast?.undoable(`Linha removida${name ? `: ${name}` : ""}.`, () => {
            services.splice(Math.min(index, services.length), 0, removed);
            render();
            onChange();
        });
    }

    /** Campo de texto da linha, com etiqueta visível (lida também por leitores de ecrã). */
    function lineField(i, key, labelText, className) {
        const label = document.createElement("label");
        label.className = className;

        const caption = document.createElement("span");
        caption.textContent = labelText;

        const input = document.createElement("input");
        input.value = services[i][key] ?? "";
        input.placeholder = key === "description" ? "Descrição do serviço" : "Ex.: 9,00 € / OFERTA / N.A";


        input.addEventListener("input", () => {
            services[i][key] = input.value;
            onChange();
        });

        if (key === "description") {
            // Ao terminar de editar a descrição, reaplica a ordenação.
            input.addEventListener("change", () => {
                services[i][key] = input.value;
                sort();
                render();
                onChange();
            });
        } else {
            input.addEventListener("change", () => {
                input.value = services[i][key] = CT.fmtPrice(input.value);
                onChange();
            });
        }

        label.append(caption, input);
        return label;
    }

    function render() {
        const host = $("services");
        if (!host) return;

        host.replaceChildren();

        const template = CT.TEMPLATES[templateKey];

        if (!services.length) {
            const empty = document.createElement("p");
            empty.className = "empty-message";
            empty.textContent = "Ainda não há linhas de serviço. Adiciona um serviço pronto ou uma linha personalizada.";
            host.appendChild(empty);
        }

        services.forEach((svc, i) => {
            svc.bullets = svc.bullets || [];

            const wrap = document.createElement("div");
            wrap.className = "service";

            // Linha fixa (Instalação, Lembretes, Formação): uma só linha compacta, só informativa.
            if (isFixed(i)) {
                wrap.classList.add("service-fixed");
                wrap.title = "Linha fixa: aparece sempre na proposta, com estes valores.";

                const number = document.createElement("span");
                number.className = "service-number";
                number.textContent = String(i + 1);
                number.setAttribute("aria-hidden", "true");

                const name = document.createElement("span");
                name.className = "service-fixed-name";
                name.textContent = svc.description;

                const prices = document.createElement("span");
                prices.className = "service-fixed-prices";
                prices.textContent = `${svc.monthly || "—"} · ${svc.unit || "—"}`;
                prices.title = `${template.labels.monthly}: ${svc.monthly || "—"} · ${template.labels.unit}: ${svc.unit || "—"}`;

                const tag = document.createElement("span");
                tag.className = "service-fixed-tag";
                tag.textContent = "Fixo";

                wrap.append(number, name, prices, tag);
                host.appendChild(wrap);
                return;
            }

            // 1.ª linha: número e descrição
            const head = document.createElement("div");
            head.className = "service-head";

            const number = document.createElement("span");
            number.className = "service-number";
            number.textContent = String(i + 1);
            number.setAttribute("aria-hidden", "true");

            head.append(number, lineField(i, "description", `Serviço ${i + 1}`, "service-description"));
            wrap.appendChild(head);

            // 2.ª linha: preços e ações
            const row = document.createElement("div");
            row.className = "service-row";

            row.append(
                lineField(i, "monthly", template.labels.monthly, "service-price"),
                lineField(i, "unit", template.labels.unit, "service-price")
            );

            const actions = document.createElement("div");
            actions.className = "service-actions";
            actions.append(
                makeButton("service-move", "▲", "Mover para cima", i === 0 || isFixed(i - 1), () => {
                    if (i > 0) swap(i - 1, i);
                }),
                makeButton("service-move", "▼", "Mover para baixo", i === services.length - 1 || isFixed(i + 1), () => {
                    if (i < services.length - 1) swap(i + 1, i);
                }),
                makeButton("remove", "×", "Remover linha", false, () => removeAt(i))
            );

            [...actions.children].forEach(button => button.setAttribute("aria-label", button.title));
            row.appendChild(actions);

            wrap.appendChild(row);

            if (svc.bullets.length || svc._open) {
                const textarea = document.createElement("textarea");

                textarea.value = svc.bullets.join("\n");
                textarea.placeholder = "Sub-pontos desta linha (um por linha)";
                textarea.setAttribute("aria-label", "Sub-pontos");

                textarea.addEventListener("input", () => {
                    services[i].bullets = textarea.value.split("\n");
                    onChange();
                });

                wrap.appendChild(textarea);
            } else {
                wrap.appendChild(makeButton("subtoggle", "＋ sub-pontos", "", false, () => {
                    services[i]._open = true;
                    render();
                }));
            }

            host.appendChild(wrap);
        });
    }

    root.CTProposalServices = {
        /** onChange: chamado após qualquer alteração (agenda a gravação). */
        configure: options => { onChange = options.onChange || onChange; },
        set,
        get,
        render,
        addEmptyRow,
        addPreset,
        markInvalid
    };

})(globalThis);
