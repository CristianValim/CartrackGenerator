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
    }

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
        if (!key || !CT.SERVICE_PRESETS[key]) return { added: false, message: "" };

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

        // Inibição de arranque: garante o Driver ID e evita duplicados.
        if (key === "starter") {
            if (!hasLine(/driver\s*id/i)) {
                insert(CT.presetService("driverid"));
            }

            if (hasLine(/inibição de arranque/i)) {
                return { added: false, message: "A linha Inibição de Arranque já existe." };
            }
        }

        if (key === "driverid" && hasLine(/driver\s*id/i)) {
            return { added: false, message: "A linha Driver ID já existe." };
        }

        insert(CT.presetService(key));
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
        const inputs = $("services")?.querySelectorAll(".service-description input") || [];
        inputs.forEach((input, index) => {
            input.setAttribute("aria-invalid", String(indexes.includes(index)));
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
                makeButton("service-move", "▲", "Mover para cima", i === 0, () => {
                    if (i > 0) swap(i - 1, i);
                }),
                makeButton("service-move", "▼", "Mover para baixo", i === services.length - 1, () => {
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
