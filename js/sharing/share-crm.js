/*
 * Prepares (never sends) an email on the lead page open in MiCRM:
 *   1. "Email" -> "Send an email" opens the Send Email panel
 *   2. subject (controlled React input)
 *   3. body (TinyMCE, text goes above the signature)
 *   4. recipient ("To" -> "Add" -> the client's contact)
 * The attachment is added by hand through the "(Max 20MB)" button.
 *
 * Never clicks "Save and Send", "Cancel" or anything in the phone bar;
 * sending is always the user's call.
 *
 * micrmFill() runs in the page's main world (world: "MAIN") because that's
 * the only place window.tinymce exists. It must be self-contained and only
 * gets serialisable arguments.
 */

(function (root) {
    "use strict";

    const CRM_ORIGIN = "https://crm-pt.karooooo.com/";

    // Injected into the CRM page.
    // Returns { steps: [{ key, ok, message }], contacts: [] }.
    async function micrmFill(payload) {
        const steps = [];
        const report = (key, ok, message) => steps.push({ key, ok, message });
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

        // Never click these (send, discard, phone system).
        const FORBIDDEN = /save\s*and\s*send|discard|cancel|ringing|answering|hang\s*up|\bcall\b|chamada|dial/i;

        const textOf = element => (element?.innerText || element?.textContent || "").replace(/\s+/g, " ").trim();
        const visible = element => Boolean(element && element.getClientRects().length &&
            getComputedStyle(element).visibility !== "hidden");

        async function waitFor(check, timeout = 6000, interval = 150) {
            const end = Date.now() + timeout;
            for (;;) {
                let value = null;
                try { value = check(); } catch (_) { value = null; }
                if (value) return value;
                if (Date.now() > end) return null;
                await sleep(interval);
            }
        }

        // Visible elements whose text matches, innermost only.
        function byText(pattern, scope = document, selector = "button,[role='button'],[role='menuitem'],a,li") {
            const found = [...scope.querySelectorAll(selector)]
                .filter(element => visible(element) && pattern.test(textOf(element)));
            return found.filter(element => !found.some(other => other !== element && element.contains(other)));
        }

        const clickable = element =>
            element.closest("button,[role='button'],[role='menuitem'],[role='option'],a,li") || element;

        function safeClick(element) {
            if (!element) return false;
            if (FORBIDDEN.test(textOf(element))) throw new Error("Elemento recusado por segurança: " + textOf(element));
            element.click();
            return true;
        }

        function pressFully(element) {
            if (FORBIDDEN.test(textOf(element))) return;
            ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach(type =>
                element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window })));
            element.click();
        }

        const SUBJECT = 'input[placeholder="Enter email title"]';
        const findSubject = () => [...document.querySelectorAll(SUBJECT)].find(visible) || null;

        /* 1. Open the "Send Email" panel */

        let subject = findSubject();

        if (!subject) {
            try {
                // "Email" button in the action bar (next to Note, Call, Meeting, Task).
                let candidates = byText(/^email$/i, document, "button,[role='button']");
                if (!candidates.length) candidates = byText(/^email$/i, document, "div,span").map(clickable);

                const inActionBar = button => {
                    let parent = button.parentElement;
                    for (let i = 0; i < 5 && parent; i++, parent = parent.parentElement) {
                        const text = textOf(parent);
                        if (/\bnote\b/i.test(text) && /\b(task|meeting)\b/i.test(text)) return true;
                    }
                    return false;
                };

                const emailButton = candidates.find(inActionBar) || (candidates.length === 1 ? candidates[0] : null);

                if (!emailButton) {
                    report("open", false, "Não encontrei o botão Email — abre a ficha do lead no MiCRM.");
                    return { steps, contacts: [] };
                }

                safeClick(emailButton);

                const findSendItem = () => byText(/^send an email$/i, document,
                    "button,[role='button'],[role='menuitem'],li,a,div,span,p")[0] || null;

                let sendItem = await waitFor(findSendItem, 2000);

                if (!sendItem) {
                    // Some menus only open with the full mouse event sequence.
                    pressFully(emailButton);
                    sendItem = await waitFor(findSendItem, 2500);
                }

                if (!sendItem) {
                    report("open", false, "Abri o botão Email mas não encontrei \"Send an email\".");
                    return { steps, contacts: [] };
                }

                safeClick(clickable(sendItem));
                subject = await waitFor(findSubject, 8000);

                if (!subject) {
                    report("open", false, "O painel \"Send Email\" não abriu (não encontrei o campo do assunto).");
                    return { steps, contacts: [] };
                }

                report("open", true, "Painel \"Send Email\" aberto.");
            } catch (error) {
                report("open", false, "Erro ao abrir o email: " + error.message);
                return { steps, contacts: [] };
            }
        } else {
            report("open", true, "O painel \"Send Email\" já estava aberto.");
        }

        // Panel container: the subject's ancestor that also holds the editor.
        let panel = subject.parentElement;
        while (panel && panel !== document.body && !panel.querySelector(".tox-tinymce, .tox-edit-area__iframe")) {
            panel = panel.parentElement;
        }
        if (!panel || panel === document.body) panel = null;

        /* 2. Subject */

        try {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
            subject.focus();
            setter.call(subject, payload.subject);
            subject.dispatchEvent(new Event("input", { bubbles: true }));
            subject.dispatchEvent(new Event("change", { bubbles: true }));
            subject.blur();
            report("subject", subject.value === payload.subject, subject.value === payload.subject
                ? "Assunto preenchido."
                : "O assunto não ficou preenchido.");
        } catch (error) {
            report("subject", false, "Erro no assunto: " + error.message);
        }

        /* 3. Body (TinyMCE) */

        try {
            const normalize = value => String(value || "").replace(/[\s ]+/g, " ").trim();
            const wanted = normalize(payload.firstLine);

            // Looked up again on every attempt, the CRM may recreate the editor.
            const findEditor = () => {
                const tinymce = window.tinymce;
                if (!tinymce) return null;

                const all = typeof tinymce.get === "function" ? [].concat(tinymce.get() || []) : [];
                const usable = ed => ed && ed.initialized !== false && !ed.removed && ed.getBody?.();
                const inPanel = all.find(ed => {
                    const container = ed?.getContainer?.();
                    return usable(ed) && container && panel && panel.contains(container) && visible(container);
                });
                const ed = inPanel || all.filter(usable).find(e => visible(e.getContainer?.())) || tinymce.activeEditor;

                return usable(ed) ? ed : null;
            };

            const hasText = ed => Boolean(ed) && (!wanted || normalize(ed.getBody()?.textContent).includes(wanted));

            const notify = ed => {
                ed.setDirty?.(true);
                ed.nodeChanged?.();
                ed.fire("change");
                ed.fire("input");
                ed.fire("keyup");
            };

            // Insert strategies in order (the first one is what worked when tested by hand).
            const METHODS = [
                ed => {
                    const first = ed.getBody().firstChild;
                    // Signature starting with a table would leave the caret in its first cell.
                    if (first && /^(TABLE|TBODY|TR|TD)$/.test(first.nodeName)) throw new Error("assinatura começa por tabela");
                    ed.focus();
                    ed.selection.setCursorLocation(first || ed.getBody(), 0);
                    ed.insertContent(payload.html + "<p>&nbsp;</p>");
                },
                ed => {
                    // New paragraph at the top (the signature may start with a table).
                    ed.focus();
                    const body = ed.getBody();
                    const holder = ed.dom.create("p", {}, '<br data-mce-bogus="1">');
                    body.insertBefore(holder, body.firstChild);
                    ed.selection.setCursorLocation(holder, 0);
                    ed.insertContent(payload.html + "<p>&nbsp;</p>");
                },
                ed => {
                    ed.setContent(payload.html + "<p>&nbsp;</p>" + ed.getContent());
                }
            ];

            let editor = await waitFor(findEditor, 8000);

            if (!editor) {
                const tinymce = window.tinymce;
                report("body", false, "Não encontrei o editor do email (TinyMCE " +
                    (tinymce ? `presente, ${[].concat(tinymce.get?.() || []).length} editor(es)` : "não encontrado na página") + ").");
            } else {
                // Wait for the auto signature to finish loading: text inserted before
                // that gets wiped when the CRM replaces the content.
                await waitFor(() => textOf(findEditor()?.getBody()).length > 0, 6000);
                let last = null;
                let stableSince = Date.now();
                await waitFor(() => {
                    const current = findEditor()?.getContent?.() ?? "";
                    if (current !== last) {
                        last = current;
                        stableSince = Date.now();
                    }
                    return Date.now() - stableSince >= 1000;
                }, 6000, 200);

                editor = findEditor() || editor;

                if (wanted && hasText(editor)) {
                    report("body", true, "O texto já estava no email (não foi inserido de novo).");
                } else {
                    let ok = false;
                    const errors = [];

                    for (let i = 0; i < METHODS.length && !ok; i++) {
                        editor = findEditor() || editor;

                        try {
                            METHODS[i](editor);
                            notify(editor);
                        } catch (error) {
                            errors.push(`método ${i + 1}: ${error.message}`);
                            continue;
                        }

                        // Make sure the text is still there (the CRM can rewrite the editor).
                        await sleep(1500);
                        ok = hasText(findEditor() || editor);
                        if (!ok) errors.push(`método ${i + 1}: o texto desapareceu`);
                    }

                    report("body", ok, ok
                        ? "Texto inserido por cima da assinatura."
                        : "O texto não ficou no email (" + errors.join("; ") + "). Usa \"Copiar texto do email\" e cola-o no início do email.");
                }
            }
        } catch (error) {
            report("body", false, "Erro no texto do email: " + error.message);
        }

        /* 4. Recipient */

        const contacts = [];

        try {
            const scope = panel || document;

            // "Add" button on the "To" row.
            const toLabel = byText(/^to:?$/i, scope, "label,span,div,p,td,th")[0];
            let addButton = null;

            if (toLabel) {
                let parent = toLabel.parentElement;
                for (let i = 0; i < 4 && parent && !addButton; i++, parent = parent.parentElement) {
                    addButton = byText(/^\+?\s*add$/i, parent, "button,[role='button'],span,div,a")
                        .map(clickable)[0] || null;
                }
            }

            if (!addButton) {
                const all = byText(/^\+?\s*add$/i, scope, "button,[role='button']");
                if (all.length === 1) addButton = all[0];
            }

            if (!addButton) {
                report("recipient", false, "Não encontrei o botão \"Add\" do destinatário — escolhe-o à mão.");
            } else {
                safeClick(addButton);

                const customerHeader = await waitFor(() =>
                    byText(/^customer['’]?s?\s+contacts?$/i, document, "div,span,p,li,h1,h2,h3,h4,h5,h6,label")[0], 4000);

                if (!customerHeader) {
                    report("recipient", false, "Abri \"Add\" mas não encontrei a secção \"CUSTOMER'S CONTACT\".");
                } else {
                    const usersHeader = byText(/^users$/i, document, "div,span,p,li,h1,h2,h3,h4,h5,h6,label")
                        .find(element => customerHeader.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING);

                    const after = element => customerHeader.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING;
                    const before = element => !usersHeader ||
                        (usersHeader.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING);

                    const boxes = [...document.querySelectorAll('input[type="checkbox"]')]
                        .filter(box => after(box) && before(box));

                    const rowText = box => {
                        let element = box.parentElement;
                        for (let i = 0; i < 5 && element; i++, element = element.parentElement) {
                            const text = textOf(element);
                            if (text.includes("@") || i === 4) return text;
                        }
                        return textOf(box.parentElement);
                    };

                    const rows = boxes.map(box => ({ box, text: rowText(box) }));
                    rows.forEach(row => contacts.push(row.text));

                    const wantedEmail = String(payload.recipient?.email || "").toLowerCase().trim();
                    const wantedName = String(payload.recipient?.name || "").toLowerCase().trim();

                    let chosen = null;
                    if (rows.length === 1) chosen = rows[0];
                    if (!chosen && wantedEmail) chosen = rows.find(row => row.text.toLowerCase().includes(wantedEmail)) || null;
                    if (!chosen && wantedName) chosen = rows.find(row => row.text.toLowerCase().includes(wantedName)) || null;

                    if (!rows.length) {
                        report("recipient", false, "Não há contactos do cliente na lista — escolhe o destinatário à mão.");
                    } else if (!chosen) {
                        report("recipient", false, `Há ${rows.length} contactos do cliente: escolhe o destinatário à mão.`);
                    } else {
                        if (!chosen.box.checked) chosen.box.click();
                        await sleep(300);

                        if (!chosen.box.checked) {
                            const label = chosen.box.closest("label") || chosen.box.parentElement;
                            label?.click();
                            await sleep(300);
                        }

                        report("recipient", chosen.box.checked, chosen.box.checked
                            ? "Destinatário assinalado: " + chosen.text
                            : "Não consegui assinalar o contacto do cliente — fá-lo à mão.");
                    }

                    // Close the list (Escape on the list element itself).
                    const target = (rows[0]?.box) || customerHeader;
                    target.dispatchEvent(new KeyboardEvent("keydown", {
                        key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true
                    }));
                }
            }
        } catch (error) {
            report("recipient", false, "Erro no destinatário: " + error.message);
        }

        return { steps, contacts };
    }

    // Extension side

    async function activeTab() {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        return tab || null;
    }

    const isCrmUrl = url => String(url || "").startsWith(CRM_ORIGIN);

    /**
     * Fills the email on the CRM lead in the active tab (attachment is manual).
     * options: { subject, html, firstLine, recipient: { email, name } }
     * Returns { ok, notOnCrm, steps, contacts }.
     */
    async function fillEmail({ subject, html, firstLine, recipient }) {
        const tab = await activeTab();

        if (!tab || !isCrmUrl(tab.url)) {
            return { ok: false, notOnCrm: true, steps: [], contacts: [] };
        }

        const [{ result } = {}] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: "MAIN",
            func: micrmFill,
            args: [{ subject, html, firstLine, recipient: recipient || {} }]
        });

        const steps = result?.steps || [];

        return {
            ok: steps.length > 0 && steps.every(step => step.ok),
            notOnCrm: false,
            steps,
            contacts: result?.contacts || []
        };
    }

    root.CTShareCrm = {
        isCrmUrl,
        activeTab,
        fillEmail
    };

})(globalThis);
