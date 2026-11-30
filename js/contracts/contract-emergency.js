/* ============================================================
   CARTRACK — CONTRATOS / CONTACTOS DE EMERGÊNCIA

   Lista editável (nome, relação/posição, contacto) nos Dados
   do Cliente, logo a seguir ao e-mail.

   No contrato PDF, a 1.ª linha é sempre o gerente (primeiro e
   último nome, telefone da empresa, "GERENTE"); estes contactos
   seguem-se nas linhas seguintes (o PDF tem 3 linhas).

   Guardado em contractData.emergencyContacts:
   [{ id, name, relation, phone }]

   Depende de: CTUtils, CTFormat
   Global exposto: CTContractEmergency
   ============================================================ */

(function (root) {
    "use strict";

    const { $, createId, transformInputValue } = root.CTUtils;
    const { toUpperText, toUpperLive, formatPhone } = root.CTFormat;

    // Linhas do PDF (uma é do gerente quando existe).
    const PDF_ROWS = 3;

    const FIELDS = [
        ["name", "Nome", "Nome do contacto", "text"],
        ["relation", "Relação / posição", "Ex.: SÓCIO, ENCARREGADO", "text"],
        ["phone", "Contacto", "Número de telefone", "tel"]
    ];

    let contacts = [];
    let onChange = () => {};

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

    /** Contactos com pelo menos um campo preenchido. */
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

        // Foca o nome do novo contacto.
        const inputs = $("contractEmergencyContacts")?.querySelectorAll(".emergency-contact:last-child input");
        inputs?.[0]?.focus();
    }

    function remove(id) {
        contacts = contacts.filter(contact => contact.id !== id);
        render();
        onChange();
    }

    function render() {
        const host = $("contractEmergencyContacts");
        if (!host) return;

        host.replaceChildren();
        // Desativa o botão quando já existem 2 contactos adicionais.
        const addButton = $("addEmergencyContact");

        if (addButton) {
            addButton.disabled = contacts.length >= 2;
            addButton.textContent = contacts.length >= 2
                ? "Limite de 2 contactos atingido"
                : "＋ Adicionar contacto de emergência";
        }
        contacts.forEach((contact, index) => {
            const row = document.createElement("div");
            row.className = "emergency-contact";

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

                // Ao sair do campo: "913000111" -> "913 000 111".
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
        $("addEmergencyContact")?.addEventListener("click", add);
        render();
    }

    root.CTContractEmergency = {
        PDF_ROWS,
        init,
        load,
        serialize,
        filled,
        clearAll
    };

})(globalThis);
