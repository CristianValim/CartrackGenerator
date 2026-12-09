// Service table editor for the active proposal: one card per row
// (description, labelled prices, actions), sub-points, ▲ ▼ reordering,
// removal with undo, custom rows and ready-made services.
// Template switching and saving happen in proposal-form.js via onChange.

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;
    const CT = root.CT;

    let services = [];
    let templateKey = "standard";
    let onChange = () => {};
    let onRender = () => {};

    // Not a copy: it's the same array stored per template.
    function set(list, key) {
        services = list;
        templateKey = key;

        // Company proposals always carry Instalação, Lembretes and Formação with
        // their usual values.
        if (CT.TEMPLATES[key]?.kind !== "vision" && CT.normalizeFleet) CT.normalizeFleet(services);
    }

    const isFixed = i => CT.TEMPLATES[templateKey]?.kind !== "vision" && CT.isFixedLine?.(services[i]);

    const get = () => services;

    function sort() {
        services = CT.sortServices(services, templateKey);
    }

    // Adds a row and re-applies the automatic order.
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

    // Row that marks each ready-made service as already in the table.
    const PRESET_MATCH = {
        road: () => CT.LINE_RE.roadVision,
        dual: () => CT.LINE_RE.dualVision,
        dualai: () => CT.LINE_RE.dualVisionAi,
        extracam: () => CT.LINE_RE.extraCamera,
        doorsensor: () => CT.LINE_RE.doorSensor,
        etacolite: () => CT.LINE_RE.etacoLite
    };

    // Is this ready-made service already in the table? (The menu hides it.)
    function presetAdded(key) {
        if (key === "can") return CT.hasCan(services);
        const regex = CT.FLEET_ADDONS?.[key]?.match || PRESET_MATCH[key]?.();
        return regex ? hasLine(regex) : false;
    }

    // Vision camera rows go back to their usual place (Base, Road, Dual, Dual AI,
    // then the rest, E-Taco Lite last on TVDE) instead of the end of the table.
    const VISION_ORDER = ["road", "dual", "dualai"];

    function insertVision(key, line) {
        const later = VISION_ORDER.slice(VISION_ORDER.indexOf(key) + 1)
            .map(next => PRESET_MATCH[next]())
            .concat([CT.LINE_RE.extraCamera, CT.LINE_RE.doorSensor, CT.LINE_RE.etacoLite]);
        const index = services.findIndex(svc => later.some(re => re.test(svc.description || "")));

        if (index === -1) services.push(line);
        else services.splice(index, 0, line);
    }

    /**
     * Adds a ready-made service and whatever it depends on.
     * Returns { added, message }: when added is false, message says why;
     * when true, message may mention an extra row that came with it.
     */
    function addPreset(key) {
        const lines = key ? CT.presetLines(key) : [];
        if (!lines.length) return { added: false, message: "" };

        let message = "";

        // Vision cameras and E-Taco Lite: no duplicates, back in their usual place.
        if (VISION_ORDER.includes(key) || key === "etacolite") {
            if (presetAdded(key)) {
                return { added: false, message: `A linha ${lines[0].description} já existe.` };
            }

            if (key === "etacolite") services.push(lines[0]);
            else insertVision(key, lines[0]);

            sort();
            render();
            return { added: true, message: "" };
        }

        // Extra camera and door sensor: no duplicates, and they pull in Dual Vision AI.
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
                insertVision("dualai", CT.presetService("dualai"));
                message = `Adicionei também a linha Cartrack Dual Vision AI (obrigatória para ${name === "Câmara Extra" ? "a Câmara Extra" : "o Sensor de porta"}).`;
            }
        }

        // Company add-ons.
        const addon = CT.FLEET_ADDONS?.[key];

        if (addon) {
            // CAN-BUS on its own (location-only proposal) gets its own row (2,00 €),
            // separate from Sistema Base (9,00 €).
            if (key === "can" && CT.hasCan(services)) {
                return { added: false, message: "A Ligação CAN-BUS já está na tabela." };
            }

            if (addon.match && hasLine(addon.match)) {
                return { added: false, message: `A linha ${addon.name} já existe.` };
            }

            const added = [];

            // Start inhibition pulls in Driver ID.
            if (key === "starter" && !hasLine(CT.FLEET_ADDONS.driverid.match)) {
                insert(CT.presetService("driverid"));
                added.push("Driver ID (obrigatório para a inibição de arranque)");
            }

            // Every add-on except immobilisation and inhibition needs CAN-BUS, so the
            // Sistema Base row becomes a single "Serviço Base + Ligação CAN-BUS" row.
            // This also merges the split rows from old proposals.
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

    // Rendering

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

    // Rows without a description (validation error).
    function markInvalid(indexes) {
        // One card per row (fixed rows have no description input).
        const inputs = [...($("services")?.querySelectorAll(".service") || [])]
            .map(card => card.querySelector(".service-description input"));
        inputs.forEach((input, index) => {
            if (!input) return;
            const invalid = indexes.includes(index);
            if (root.CTFieldError) root.CTFieldError.set(input, invalid ? "Escreve a descrição do serviço." : "");
            else input.setAttribute("aria-invalid", String(invalid));
        });
        return inputs[indexes[0]] || null;
    }

    // direction: "up" | "down", the button that was pressed.
    function swap(a, b, direction) {
        [services[a], services[b]] = [services[b], services[a]];

        // Manual order now, stop auto-sorting. services[a] is the row being moved.
        render({ lead: services[a] });
        onChange();

        // The row is redrawn: keep the keyboard on the same button of the moved
        // row (or the other arrow when that one is now disabled), so ▲▲▲ works.
        const card = $("services")?.querySelectorAll(".service")[a];
        const [up, down] = card ? card.querySelectorAll(".service-move") : [];
        const target = direction === "up" ? (up?.disabled ? down : up) : (down?.disabled ? up : down);
        target?.focus();
    }

    // Removes the row; can be undone for a few seconds.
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

    // Row input with a visible label (also read by screen readers).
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
            // Re-sort once the description is done.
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

    function render(motion) {
        const host = $("services");
        if (!host) return;

        if (root.CTMotion) root.CTMotion.list(host, () => draw(host), motion);
        else draw(host);
    }

    function draw(host) {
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
            wrap.ctKey = svc;

            // Fixed rows (Instalação, Lembretes, Formação): compact, read-only.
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

            // first line: number and description
            const head = document.createElement("div");
            head.className = "service-head";

            const number = document.createElement("span");
            number.className = "service-number";
            number.textContent = String(i + 1);
            number.setAttribute("aria-hidden", "true");

            head.append(number, lineField(i, "description", `Serviço ${i + 1}`, "service-description"));
            wrap.appendChild(head);

            // second line: prices and actions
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
                    if (i > 0) swap(i - 1, i, "up");
                }),
                makeButton("service-move", "▼", "Mover para baixo", i === services.length - 1 || isFixed(i + 1), () => {
                    if (i < services.length - 1) swap(i + 1, i, "down");
                }),
                makeButton("remove", "×", "Remover linha", false, () => removeAt(i))
            );

            // Which row, for screen readers: "Mover para cima: Sistema Base (linha 3 de 7)".
            const rowName = `${String(svc.description || "").trim() || "sem descrição"} (linha ${i + 1} de ${services.length})`;
            [...actions.children].forEach(button => button.setAttribute("aria-label", `${button.title}: ${rowName}`));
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

        // Lets the ready-made menu leave out the rows now in the table.
        onRender();
    }

    root.CTProposalServices = {
        // onChange runs after any change (schedules a save).
        configure: options => {
            onChange = options.onChange || onChange;
            onRender = options.onRender || onRender;
        },
        set,
        get,
        render,
        addEmptyRow,
        addPreset,
        presetAdded,
        markInvalid
    };

})(globalThis);
