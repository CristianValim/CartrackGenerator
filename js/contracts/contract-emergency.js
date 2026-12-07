// Emergency contacts (name, relation, phone) in the client section.
// The PDF has 3 rows: the first is filled automatically (manager, or the
// holder for private clients), these contacts take the rest.
// Saved in contractData.emergencyContacts: [{ id, name, relation, phone }]

(function (root) {
    "use strict";

    const { $, createId, transformInputValue } = root.CTUtils;
    const { toUpperText, toUpperLive, formatPhone } = root.CTFormat;

    // PDF rows, one of them taken by the manager when there is one.
    const PDF_ROWS = 3;

    const FIELDS = [
        ["name", "Nome", "Nome do contacto", "text"],
        ["relation", "Relação / posição", "Ex.: SÓCIO, ENCARREGADO", "text"],
        ["phone", "Contacto", "Número de telefone", "tel"]
    ];

    let contacts = [];
    let onChange = () => {};
    // Automatic first PDF row (manager or holder): { name, relation, phone } or null.
    let getPrimary = () => null;

    const createEmpty = () => ({ id: createId("contact"), name: "", relation: "", phone: "" });

    function load(list) {
        contacts = Array.isArray(list)
            ? list.map(contact => ({
                id: contact.id || createId("contact"),
                name: toUpperText(contact.name),
                relation: toUpperText(contact.relation),
                phone: formatPhone(contact.phone)
            }))
            : [];

        render();
    }

    const serialize = () => contacts.map(contact => ({ ...contact }));

    const filled = () => serialize().filter(contact => contact.name || contact.relation || contact.phone);

    function clearAll() {
        contacts = [];
        render();
    }

    function add() {
        if (contacts.length >= 2) return;

        contacts.push(createEmpty());
        render();
        onChange();

        const inputs = $("contractEmergencyContacts")?.querySelectorAll(".emergency-contact:last-child input");
        inputs?.[0]?.focus();
    }

    // Removes the contact; can be undone for a few seconds.
    function remove(id) {
        const index = contacts.findIndex(contact => contact.id === id);
        if (index < 0) return;

        const [removed] = contacts.splice(index, 1);
        render();
        onChange();

        root.CTToast?.undoable(`Contacto de emergência${removed.name ? ` ${removed.name}` : ""} removido.`, () => {
            contacts.splice(Math.min(index, contacts.length), 0, removed);
            render();
            onChange();
        });
    }

    // Automatic first row, read-only.
    function renderPrimary(host) {
        const primary = getPrimary();

        const row = document.createElement("div");
        row.className = "emergency-contact emergency-contact-auto";
        row.ctKey = "primary";

        const title = document.createElement("strong");
        title.textContent = "1.º contacto (automático)";

        const text = document.createElement("span");
        text.className = "emergency-contact-auto-text";
        text.textContent = primary?.name
            ? [primary.name, primary.relation, primary.phone || "sem telefone"].join(" · ")
            : primary?.missing || "Preenche o nome para aparecer aqui.";

        row.append(title, text);
        host.appendChild(row);
    }

    function render() {
        const host = $("contractEmergencyContacts");
        if (!host) return;

        if (root.CTMotion) root.CTMotion.list(host, () => draw(host));
        else draw(host);
    }

    function draw(host) {
        host.replaceChildren();
        renderPrimary(host);

        // Only 2 extra contacts fit.
        const addButton = $("addEmergencyContact");

        if (addButton) {
            addButton.disabled = contacts.length >= 2;
            addButton.replaceChildren(...(contacts.length >= 2
                ? ["Limite de 2 contactos atingido"]
                : [root.CTIcons ? root.CTIcons.element("plus") : "＋", " Adicionar contacto de emergência"]));
        }
        contacts.forEach((contact, index) => {
            const row = document.createElement("div");
            row.className = "emergency-contact";
            row.ctKey = contact.id;

            const header = document.createElement("div");
            header.className = "emergency-contact-header";

            const title = document.createElement("strong");
            title.textContent = `Contacto adicional ${index + 1}`;

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "emergency-contact-remove";
            removeButton.textContent = "Remover";
            removeButton.addEventListener("click", () => remove(contact.id));

            header.append(title, removeButton);
            row.appendChild(header);

            const grid = document.createElement("div");
            grid.className = "emergency-contact-fields";

            FIELDS.forEach(([key, labelText, placeholder, type]) => {
                const label = document.createElement("label");
                label.textContent = labelText;

                const input = document.createElement("input");
                input.type = type;
                input.placeholder = placeholder;
                input.autocomplete = "off";
                input.value = contact[key] || "";

                input.addEventListener("input", () => {
                    transformInputValue(input, toUpperLive);
                    contact[key] = toUpperText(input.value);
                    onChange();
                });

                // On blur: "913000111" -> "913 000 111".
                if (key === "phone") {
                    input.addEventListener("change", () => {
                        input.value = contact.phone = formatPhone(input.value);
                        onChange();
                    });
                }

                label.appendChild(input);
                grid.appendChild(label);
            });

            row.appendChild(grid);
            host.appendChild(row);
        });
    }

    function init(options = {}) {
        onChange = options.onChange || onChange;
        getPrimary = options.getPrimary || getPrimary;
        $("addEmergencyContact")?.addEventListener("click", add);
        render();
    }

    root.CTContractEmergency = {
        PDF_ROWS,
        init,
        load,
        serialize,
        filled,
        clearAll,
        render
    };

})(globalThis);
