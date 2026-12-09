/*
 * Share sheet controller (#shareSheet): suggested template, contact name,
 * Sr./Sra., editable subject/body preview, and the two actions:
 *   "Preencher email no MiCRM" (share-crm.js) and "Abrir WhatsApp"
 *   (share-whatsapp.js).
 * The document is always attached by hand; the sheet only reminds the user
 * when the template expects one. Fixed private proposals (car / motorbike)
 * open the sheet with the template preselected. The template editor and the
 * WhatsApp signature live under Settings (#shareTemplatesEditor).
 *
 * Nothing is ever sent by the extension: the user clicks "Save and Send" in
 * MiCRM and send in WhatsApp.
 *
 * Client data comes from chrome.storage.local (same keys as proposals and
 * contracts) and, for anything missing, from the open CRM lead. This module
 * doesn't call the proposal or contract modules.
 */

(function (root) {
    "use strict";

    const { $, showStatus } = root.CTUtils;
    const Templates = root.CTShareTemplates;
    const Store = root.CTShareStore;

    const SOURCES = { proposal: "proposal", contract: "contract", none: "none" };

    // WhatsApp icon drawn inline, no external files.
    const WA_ICON = '<svg class="wa-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">' +
        '<path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2z"/>' +
        '<path fill="#fff" d="M8.7 6.9c.3 0 .6 0 .8.5l1 2.3c.1.3 0 .5-.1.7l-.6.8c-.1.2-.2.4 0 .6.8 1.4 1.9 2.5 3.4 3.2.2.1.4.1.6-.1l.8-1c.2-.2.4-.3.7-.2l2.2 1c.3.1.5.3.4.7-.1 1.2-1.2 2.2-2.4 2.3-1 .1-2.3-.2-4.3-1.5-2-1.4-3.5-3.4-4-4.9-.6-1.6-.2-3 .6-3.8.3-.4.6-.5.9-.6z"/>' +
        '</svg>';

    // Puts the WhatsApp icon before the element's text.
    function setWaLabel(element, label) {
        if (!element) return;
        if (label !== undefined) element.textContent = label;
        if (!element.querySelector(".wa-icon")) element.insertAdjacentHTML("afterbegin", WA_ICON);
    }

    // Open sheet state.
    let session = null;

    // Sheet closed with edited text: kept (the fields stay filled) until
    // another sheet is opened, so "Reabrir" brings it back as it was.
    let closedSession = null;

    const TEXT_FIELDS = ["shareSubject", "shareEmailText", "shareWhatsappText"];

    // Helpers

    const setStatus = (message, state = "info") => showStatus($("shareStatus"), message, state);

    const LOWER_WORDS = new Set(["de", "da", "do", "das", "dos", "e"]);

    // "SR. JOÃO PEDRO DA SILVA" -> "João Silva" (the title goes into Sr./Sra.).
    function displayName(value) {
        let parts = String(value || "").trim().split(/\s+/).filter(Boolean);

        while (parts.length > 1 && /^(exm[oa]\.?|sr\.?|sra\.?|d\.?|dona)$/i.test(parts[0])) parts.shift();

        const upper = parts.join(" ") === parts.join(" ").toLocaleUpperCase("pt-PT");
        if (upper) {
            parts = parts.map((word, index) => {
                const lower = word.toLocaleLowerCase("pt-PT");
                if (index > 0 && LOWER_WORDS.has(lower)) return lower;
                return lower.charAt(0).toLocaleUpperCase("pt-PT") + lower.slice(1);
            });
        }

        // First and last name, no particles.
        const named = parts.filter(word => !LOWER_WORDS.has(word.toLocaleLowerCase("pt-PT")));
        if (named.length > 2) return `${named[0]} ${named[named.length - 1]}`;

        return parts.join(" ");
    }

    function guessTitle(name) {
        try {
            return root.CT?.guessTitle ? root.CT.guessTitle(name) : "Sr.";
        } catch (_) {
            return "Sr.";
        }
    }

    const firstWord = value => String(value || "").trim().split(/\s+/)[0] || "";

    const sameCompany = (a, b) => {
        const clean = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const x = clean(a);
        const y = clean(b);
        return !x || !y || x.includes(y) || y.includes(x);
    };

    // Context: client data

    async function buildContext(source) {
        const ctx = { source, name: "", company: "", email: "", phone: "", template: "", private: false, contractReady: false };

        if (source === SOURCES.proposal) {
            const saved = await root.CTStorage.get(root.CTStore?.KEYS || ["company", "contact", "template", "clientType"]);
            ctx.company = saved.company || "";
            ctx.template = saved.template || "standard";
            ctx.language = saved.language === "en" ? "en" : "pt";

            // Proposal service rows and Trackfuel (same as the generated Word file).
            try {
                const state = root.CTStore ? root.CTStore.toState(saved) : null;
                ctx.services = state ? state.services : null;
                // Trackfuel rows in the table (with CAN-BUS); the siren counts unless its row was deleted.
                ctx.trackfuel = state && root.CT?.trackfuelActive?.(state)
                    ? { siren: root.CT.trackfuelSiren(state.services) }
                    : null;
            } catch (_) {
                ctx.services = null;
                ctx.trackfuel = null;
            }

            // Vision particular / TVDE: the proposal "Nome" is the person.
            let mode = "fleet";
            try {
                mode = root.CT?.coverMode ? root.CT.coverMode({
                    template: ctx.template,
                    company: saved.company || "",
                    clientType: saved.clientType || "auto"
                }) : "fleet";
            } catch (_) { /* no rules: use the contact */ }

            ctx.name = mode === "person" ? (saved.company || saved.contact || "") : (saved.contact || "");
            ctx.private = mode === "person";
        }

        if (source === SOURCES.contract) {
            const data = await root.CTStorage.getValue(root.CTStorage.KEYS.CONTRACT_DATA, {}) || {};
            ctx.template = data.template || "fleet";
            // Empresa / Frota can also be a person (e.g. Vision); the contract stores the mode.
            ctx.private = ctx.template !== "fleet" || data.clientMode === "person";
            ctx.company = data.contractCompany || "";
            ctx.name = ctx.private ? (data.contractCompany || "") : (data.contractContact || "");
            ctx.email = (data.contractEmail || "").toLowerCase();
            ctx.phone = data.contractPhone || "";
            // NIF and IBAN filled means the contract is ready to send; without them the
            // client documents are most likely still missing.
            ctx.contractReady = Boolean(String(data.contractNif || "").trim() && String(data.contractIban || "").trim());
        }

        // Fill the gaps from the open CRM lead (if it's the same client).
        try {
            const { data } = await root.CTCrm.readActiveLead();
            if (data && sameCompany(ctx.company, data.company)) {
                if (!ctx.name) ctx.name = data.contact || "";
                if (!ctx.company) ctx.company = data.company || "";
                if (!ctx.email) ctx.email = (data.email || "").toLowerCase();
                if (!ctx.phone) ctx.phone = data.phone || "";
            }
        } catch (error) {
            console.warn("[Cartrack] Could not read the CRM for sharing:", error);
        }

        return ctx;
    }

    // Services that shape the text: the proposal's own when it matches this
    // template's type, otherwise that type's defaults.
    // Returns { flags, vars, label }.
    function serviceContext(template) {
        if (!template) return {};

        const ctx = session.ctx;
        const ownProposal = ctx.services && (
            Templates.matchesProposal(template.id, ctx.template) ||
            (template.id === "trackfuel" && Boolean(ctx.trackfuel)) ||
            (!template.builtIn && session.source === SOURCES.proposal)
        );

        let services = null;
        let fromProposal = false;

        if (ownProposal) {
            services = ctx.services;
            fromProposal = true;
        } else if (template.proposal && root.CT?.sampleServices) {
            // Sample services for the proposal type (e.g. Tacógrafos = location + CAN-BUS + tachograph).
            services = root.CT.sampleServices(template.proposal);
        }

        if (!services) return {};

        const result = Templates.serviceFlags(services, ctx.language);

        // Trackfuel: the siren bullet shows if the proposal has one (or has no Trackfuel at all).
        result.flags.sirene = ctx.trackfuel ? Boolean(ctx.trackfuel.siren) : true;
        const names = template.proposal === "vision" || template.proposal === "tvde"
            ? result.vars.vision_nomes
            : "";

        result.label = fromProposal
            ? "Texto adaptado aos serviços da proposta" + (names ? `: ${names}.` : ".")
            : "Sem proposta deste tipo preenchida: o texto usa os serviços por defeito do modelo" + (names ? ` (${names}).` : ".");

        return result;
    }

    // Share sheet

    function fillTemplateSelect(select, templates, suggestedId) {
        select.replaceChildren();

        Object.entries(Templates.CATEGORIES).forEach(([category, label]) => {
            const group = document.createElement("optgroup");
            group.label = label;

            templates
                .filter(template => template.category === category)
                .forEach(template => {
                    const suffix = template.id === suggestedId ? " (sugerido)" : "";
                    group.appendChild(new Option(template.name + suffix, template.id));
                });

            if (group.children.length) select.appendChild(group);
        });
    }

    const currentTemplate = () => session?.templates.find(template => template.id === $("shareTemplate").value) || null;

    // Manual attachment reminder (only for templates that carry a document).
    function renderAttachReminder() {
        const reminder = $("shareAttachReminder");
        if (!reminder) return;

        const template = currentTemplate();
        reminder.hidden = !template?.attachment;
        reminder.textContent = session?.channel === "whatsapp"
            ? "Anexo: este modelo leva o documento: arrasta-o para a conversa do WhatsApp antes de enviar."
            : "Anexo: este modelo leva o documento: anexa-o à mão no MiCRM (botão \"(Max 20MB)\") antes de enviar.";
    }

    // English proposal ("Mandar em inglês"): built-in templates use their English text.
    function textFor(template, key) {
        const english = session?.ctx?.language === "en" && template.builtIn
            ? root.CTShareTemplatesEn?.[template.id]?.[key]
            : null;

        return english || template[key] || "";
    }

    async function renderContext(template) {
        const signature = await Store.whatsappSignature();
        const profile = await root.CTSettings.getProfile();
        const services = serviceContext(template);

        const hint = $("shareServicesHint");
        hint.textContent = services.label || "";
        hint.hidden = !services.label;

        return {
            name: $("shareName").value.trim(),
            title: $("shareSalutation").value,
            firstName: firstWord(profile?.name),
            signature,
            flags: services.flags,
            vars: services.vars,
            lang: session.ctx.language
        };
    }

    // Name and Sr./Sra. only for templates that use them (cold prospecting doesn't).
    function applyNameVisibility() {
        const template = currentTemplate();
        $("shareNameRow").hidden = Boolean(template) && !Templates.usesName(template);
    }

    // Rewrites the texts from the template (force: also the ones the user edited).
    async function renderTexts({ force = false } = {}) {
        const template = currentTemplate();
        if (!template) return;

        const ctx = await renderContext(template);
        const fields = [
            ["shareSubject", "subject"],
            ["shareEmailText", "email"],
            ["shareWhatsappText", "whatsapp"]
        ];

        let kept = 0;

        fields.forEach(([id, key]) => {
            if (session.dirty[id] && !force) {
                kept++;
                return;
            }
            $(id).value = Templates.render(textFor(template, key), ctx);
            session.dirty[id] = false;
        });

        $("shareKeptHint").hidden = !kept;
    }

    function setChannel(channel) {
        session.channel = channel;

        document.querySelectorAll("#shareSheet [data-channel]").forEach(element => {
            element.hidden = element.dataset.channel !== channel;
        });

        $("shareChannelCrm").setAttribute("aria-selected", String(channel === "crm"));
        $("shareChannelWhatsapp").setAttribute("aria-selected", String(channel === "whatsapp"));

        const web = session.waMode === "web";
        if (channel === "crm") $("shareSend").textContent = "Preencher email no MiCRM";
        else setWaLabel($("shareSend"), web ? "Abrir WhatsApp Web" : "Abrir WhatsApp");

        $("shareFootnote").textContent = channel === "crm"
            ? "A extensão não envia nada: revês o email no MiCRM e carregas tu em \"Save and Send\"."
            : "A extensão não envia nada: carregas tu em enviar no WhatsApp." +
              (web ? "" : " Para usar o WhatsApp Web: Definições → Modelos de mensagem.");

        renderAttachReminder();
        updateCrmNotice();
    }

    // Says before the click (not after) that the lead must be open in MiCRM.
    async function updateCrmNotice() {
        const notice = $("shareCrmNotice");
        if (!notice) return;

        if (!session || session.channel !== "crm") {
            notice.hidden = true;
            return;
        }

        try {
            const tab = await root.CTShareCrm.activeTab();
            notice.hidden = root.CTShareCrm.isCrmUrl(tab?.url);
        } catch {
            notice.hidden = true;   // can't tell: the click still explains it
        }
    }

    /**
     * source: "proposal" | "contract" | "none"; channel: "crm" | "whatsapp".
     * options.templateId preselects a template (e.g. "carro", "moto");
     * options.heading changes the sheet title.
     */
    async function open(source, channel, options = {}) {
        closedSession = null;
        hideNext("proposals");
        hideNext("contracts");
        // Focus goes back to the button that opened the sheet when it closes.
        const opener = document.activeElement;
        const [templates, ctx, waMode] = await Promise.all([Store.list(), buildContext(source), Store.whatsappMode()]);

        session = {
            source,
            channel,
            templates,
            ctx,
            waMode,
            dirty: {},
            previousTemplate: "",
            opener
        };

        const suggested = options.templateId && templates.some(t => t.id === options.templateId)
            ? options.templateId
            : Templates.suggest({
                source,
                template: ctx.template,
                hasDocument: ctx.contractReady,
                private: ctx.private,
                trackfuel: Boolean(ctx.trackfuel),
                services: ctx.services || []
            });

        fillTemplateSelect($("shareTemplate"), templates, suggested);
        $("shareTemplate").value = templates.some(t => t.id === suggested) ? suggested : templates[0]?.id;
        session.previousTemplate = $("shareTemplate").value;

        const name = displayName(ctx.name);
        $("shareName").value = name;
        $("shareSalutation").value = guessTitle(name);
        $("sharePhone").value = ctx.phone || "";
        $("shareEmailTo").textContent = ctx.email ? `Destinatário esperado: ${ctx.email}` : "";

        $("shareHeading").textContent = options.heading || {
            proposal: "Preparar envio da proposta",
            contract: "Preparar mensagem (contrato)",
            none: "Preparar mensagem"
        }[source];

        const template = currentTemplate();

        applyNameVisibility();
        await renderTexts({ force: true });
        setChannel(channel);

        const needsName = Templates.usesName(template) && !name;
        setStatus(needsName ? "Preenche o nome do contacto." : "Revê o texto antes de enviar.", needsName ? "warning" : "info");

        $("shareSheet").hidden = false;
        (needsName ? $("shareName") : $("shareTemplate")).focus();
    }

    function close() {
        const edited = Boolean(session) && Object.values(session.dirty).some(Boolean);

        $("shareSheet").hidden = true;
        root.CTDialog?.syncModals?.();
        const opener = session?.opener;
        closedSession = edited ? session : null;
        session = null;

        if (opener?.isConnected && opener !== document.body) opener.focus();

        if (edited) {
            root.CTToast?.show({
                message: "Mensagem fechada. O texto editado fica guardado até abrires outra.",
                actionLabel: "Reabrir",
                onAction: reopen,
                duration: 10000
            });
        }
    }

    // Shows the sheet that was closed with edited text, as it was.
    function reopen() {
        if (!closedSession || !$("shareSheet").hidden) return;

        session = closedSession;
        closedSession = null;

        setChannel(session.channel);
        setStatus("Texto recuperado. Revê-o antes de enviar.");
        $("shareSheet").hidden = false;
        $(session.channel === "whatsapp" ? "shareWhatsappText" : "shareEmailText").focus();
    }

    // "Repor texto do modelo" with undo: the edited texts come back as they were.
    async function resetTexts() {
        if (!session) return;

        const before = {
            values: Object.fromEntries(TEXT_FIELDS.map(id => [id, $(id).value])),
            dirty: { ...session.dirty },
            keptHidden: $("shareKeptHint").hidden
        };
        const changed = Object.values(before.dirty).some(Boolean);

        await renderTexts({ force: true });

        if (!changed) {
            setStatus("O texto já é o do modelo.");
            return;
        }

        root.CTToast?.undoable("Texto reposto a partir do modelo.", () => {
            if (!session) return;
            TEXT_FIELDS.forEach(id => { $(id).value = before.values[id]; });
            session.dirty = before.dirty;
            $("shareKeptHint").hidden = before.keptHidden;
            setStatus("Texto editado reposto.");
        });
    }

    async function onTemplateChange() {
        const dirty = Object.values(session.dirty).some(Boolean);

        if (dirty) {
            const confirmed = await root.CTDialog.confirm({
                title: "Trocar de modelo?",
                message: "Editaste o texto. Ao trocar de modelo, o assunto e os textos são substituídos pelos do novo modelo.",
                confirmLabel: "Trocar modelo"
            });

            if (!confirmed) {
                $("shareTemplate").value = session.previousTemplate;
                return;
            }
        }

        session.previousTemplate = $("shareTemplate").value;

        applyNameVisibility();
        await renderTexts({ force: true });
        renderAttachReminder();
        setStatus("Modelo aplicado. Revê o texto antes de enviar.");
    }

    // Sending

    function checkBeforeSend() {
        const template = currentTemplate();
        const name = $("shareName").value.trim();

        if (template && Templates.usesName(template) && !name) {
            setStatus("Preenche o nome do contacto (é usado na saudação).", "error");
            $("shareName").focus();
            return false;
        }

        const text = session.channel === "crm" ? $("shareEmailText").value : $("shareWhatsappText").value;

        if (!text.trim()) {
            setStatus("O texto está vazio.", "error");
            return false;
        }

        if (/\{\??!?[\w-]+\}/.test(text + "\n" + $("shareSubject").value)) {
            setStatus("O texto ainda tem marcadores por substituir (ex.: {cursor}). Usa \"Repor texto do modelo\" ou corrige-o.", "error");
            return false;
        }

        if (session.channel === "crm" && !$("shareSubject").value.trim()) {
            setStatus("Preenche o assunto do email.", "error");
            $("shareSubject").focus();
            return false;
        }

        return true;
    }

    async function sendCrm() {
        const text = $("shareEmailText").value;
        const needsAttachment = Boolean(currentTemplate()?.attachment);

        const firstLine = (text.split("\n").find(line => line.trim()) || "")
            .replace(/[*_]/g, "")
            .trim()
            .slice(0, 40);

        setStatus("A preparar o email no MiCRM… (não mexas na página do CRM)");

        const result = await root.CTShareCrm.fillEmail({
            subject: $("shareSubject").value.trim(),
            html: Templates.toEmailHtml(text),
            firstLine,
            recipient: { email: session.ctx.email, name: $("shareName").value.trim() }
        });

        if (result.notOnCrm) {
            setStatus("Abre primeiro a ficha do lead no MiCRM (crm-pt.karooooo.com) neste separador e volta a carregar no botão.", "warning");
            return;
        }

        const lines = result.steps.map(step => `${step.ok ? "✓" : "✗"} ${step.message}`);
        const recipientStep = result.steps.find(step => step.key === "recipient");

        if (recipientStep && !recipientStep.ok && result.contacts.length > 1) {
            lines.push("Contactos do cliente no CRM:\n" + result.contacts.map(contact => `• ${contact}`).join("\n"));
        }

        const opened = result.steps.find(step => step.key === "open")?.ok;
        if (opened && needsAttachment) lines.push("Anexo: anexa o documento no botão \"(Max 20MB)\".");
        if (opened) lines.push("Revê o email no MiCRM e carrega tu em \"Save and Send\".");

        setStatus(lines.join("\n"), result.ok ? "success" : (opened ? "warning" : "error"));
    }

    async function sendWhatsApp() {
        const { phone, valid, landline } = root.CTShareWhatsApp.normalizePhone($("sharePhone").value);

        if (!phone) {
            setStatus("Indica o telemóvel do contacto.", "error");
            $("sharePhone").focus();
            return;
        }

        if (!valid) {
            setStatus("O número não parece válido. Usa 9 dígitos (ex.: 912 345 678) ou o indicativo do país.", "error");
            $("sharePhone").focus();
            return;
        }

        if (landline) {
            const confirmed = await root.CTDialog.confirm({
                title: "Número fixo?",
                message: `O número ${phone.slice(3)} não começa por 9 e pode não ter WhatsApp. Abrir na mesma?`,
                confirmLabel: "Abrir na mesma"
            });
            if (!confirmed) return;
        }

        const mode = session.waMode;
        const attachLine = currentTemplate()?.attachment ? "\nAnexo: arrasta o documento para a conversa." : "";

        // Chrome only opens the app right after the click, so no awaits before this.
        await root.CTShareWhatsApp.open(phone, $("shareWhatsappText").value, mode);

        setStatus(
            (mode === "web"
                ? "WhatsApp Web aberto com a mensagem escrita. Carrega tu em enviar."
                : "A abrir o WhatsApp com a mensagem escrita. Carrega tu em enviar." +
                  "\nSe o Chrome perguntar \"Abrir WhatsApp?\", confirma (podes marcar \"Permitir sempre\").") +
            attachLine,
            "success"
        );
    }

    // Copies the email as HTML (lists, bold, links) to paste into MiCRM by hand.
    async function copyEmail() {
        const text = $("shareEmailText").value;
        const html = Templates.toEmailHtml(text);

        try {
            if (root.ClipboardItem) {
                await navigator.clipboard.write([new ClipboardItem({
                    "text/html": new Blob([html], { type: "text/html" }),
                    "text/plain": new Blob([text], { type: "text/plain" })
                })]);
            } else {
                await navigator.clipboard.writeText(text);
            }
            setStatus("Texto copiado. No MiCRM, clica no início do email (antes da assinatura) e cola com Ctrl+V.", "success");
        } catch (error) {
            console.warn("[Cartrack] Copy failed:", error);
            $("shareEmailText").select();
            setStatus("Não consegui copiar automaticamente: o texto ficou selecionado, carrega em Ctrl+C.", "warning");
        }
    }

    async function send() {
        if (!session || !checkBeforeSend()) return;

        const button = $("shareSend");
        button.disabled = true;

        try {
            if (session.channel === "crm") await sendCrm();
            else await sendWhatsApp();
        } catch (error) {
            console.error("[Cartrack] Sharing failed:", error);
            setStatus("Erro: " + error.message, "error");
        } finally {
            button.disabled = false;
        }
    }

    // Template editor (Settings)

    let editorTemplates = [];

    const editStatus = (message, state = "info") => showStatus($("shareEditStatus"), message, state);

    // Quiet save state next to "Guardar já": pending while typing, saved after.
    function savedIndicator(state) {
        const element = $("shareEditSaved");
        if (!element) return;
        element.dataset.state = state;
        element.textContent = state === "pending" ? "Por guardar…" : "Guardado automaticamente";
    }

    async function loadEditor(selectId) {
        if (!$("shareTemplatesEditor")) return;

        editorTemplates = await Store.list();

        const select = $("shareEditSelect");
        const previous = selectId || select.value;
        fillTemplateSelect(select, editorTemplates.map(template => ({
            ...template,
            name: template.name + (template.modified ? " • alterado" : "") + (template.builtIn ? "" : " • teu")
        })), null);

        select.value = editorTemplates.some(t => t.id === previous) ? previous : editorTemplates[0]?.id;
        showEditorTemplate();

        const settings = await Store.getSettings();
        const profile = await root.CTSettings.getProfile();
        const fallback = Store.defaultSignature(profile?.name);
        $("shareSignature").value = typeof settings.whatsappSignature === "string" ? settings.whatsappSignature : fallback;
        $("shareSignatureHint").textContent = `Por defeito: "${fallback}". Vazio = sem assinatura.`;
        $("shareWhatsappMode").value = await Store.whatsappMode();
    }

    function showEditorTemplate() {
        const template = editorTemplates.find(t => t.id === $("shareEditSelect").value);
        if (!template) return;

        $("shareEditName").value = template.name;
        $("shareEditCategory").value = template.category;
        $("shareEditAttachment").checked = Boolean(template.attachment);
        $("shareEditSubject").value = template.subject;
        $("shareEditEmail").value = template.email;
        $("shareEditWhatsapp").value = template.whatsapp;

        $("shareEditReset").hidden = !(template.builtIn && template.modified);
        $("shareEditDelete").hidden = template.builtIn;
        $("shareEditKind").textContent = template.builtIn
            ? (template.modified ? "Modelo predefinido, com alterações tuas." : "Modelo predefinido.")
            : "Modelo criado por ti.";

        // The indicator next to "Guardar já" says it; the status line stays for results.
        const status = $("shareEditStatus");
        if (status) { status.textContent = ""; delete status.dataset.state; }
        savedIndicator("saved");
        renderEditorPreview();
    }

    // Autosave: like the rest of the panel, edits are saved while typing
    // (built-ins keep only the differences, so "Repor predefinido" still works).

    let editorTimer = null;
    let editorPending = null;   // { id, fields } not yet written

    function scheduleEditorSave() {
        const id = $("shareEditSelect").value;
        if (!id) return;
        editorPending = { id, fields: editorFields() };
        savedIndicator("pending");
        clearTimeout(editorTimer);
        editorTimer = setTimeout(() => flushEditor(), 500);
    }

    // Writes the pending edit now (before switching template, leaving or "Guardar").
    async function flushEditor({ quiet = false } = {}) {
        clearTimeout(editorTimer);
        const pending = editorPending;
        editorPending = null;
        if (!pending) return false;

        await Store.save(pending.id, pending.fields);
        await refreshEditorList(pending.id);
        savedIndicator("saved");
        return true;
    }

    // Preview of the template being edited, filled with an example contact
    // (João Silva, Sr.) and the default services of the template's proposal type.

    const PREVIEW_FIELDS = {
        shareEditSubject: ["shareEditSubject", "Assunto"],
        shareEditEmail: ["shareEditEmail", "Email"],
        shareEditWhatsapp: ["shareEditWhatsapp", "WhatsApp"]
    };

    async function renderEditorPreview() {
        const box = $("shareEditPreview");
        if (!box || box.hidden) return;

        const template = editorTemplates.find(t => t.id === $("shareEditSelect").value) || {};
        const target = root.CTTokenChips?.lastTarget?.() || "shareEditEmail";
        const [fieldId, label] = PREVIEW_FIELDS[target] || PREVIEW_FIELDS.shareEditEmail;

        let flags = {};
        let vars = {};
        if (template.proposal && root.CT?.sampleServices) {
            const result = Templates.serviceFlags(root.CT.sampleServices(template.proposal), session?.ctx?.language);
            flags = { ...result.flags, sirene: true };
            vars = result.vars;
        }

        const profile = await root.CTSettings.getProfile();
        const text = Templates.render($(fieldId).value, {
            name: "João Silva",
            title: "Sr.",
            firstName: firstWord(profile?.name) || "Ana",
            signature: await Store.whatsappSignature(),
            flags,
            vars
        });

        $("shareEditPreviewNote").textContent = `${label} com um contacto de exemplo (Sr. João Silva)` +
            (template.proposal ? " e os serviços por defeito deste tipo de proposta." : ".");
        $("shareEditPreviewText").textContent = text || "(vazio)";
    }

    function toggleEditorPreview() {
        const box = $("shareEditPreview");
        const open = box.hidden;
        box.hidden = !open;
        $("shareEditPreviewToggle").setAttribute("aria-expanded", String(open));
        renderEditorPreview();
    }

    // Updates the list labels ("• alterado") and buttons without touching the
    // fields being edited.
    async function refreshEditorList(id) {
        editorTemplates = await Store.list();
        const select = $("shareEditSelect");
        const current = select.value;
        fillTemplateSelect(select, editorTemplates.map(template => ({
            ...template,
            name: template.name + (template.modified ? " • alterado" : "") + (template.builtIn ? "" : " • teu")
        })), null);
        select.value = current;

        if (current !== id) return;
        const template = editorTemplates.find(t => t.id === id);
        if (!template) return;
        $("shareEditReset").hidden = !(template.builtIn && template.modified);
        $("shareEditKind").textContent = template.builtIn
            ? (template.modified ? "Modelo predefinido, com alterações tuas." : "Modelo predefinido.")
            : "Modelo criado por ti.";
    }

    const editorFields = () => ({
        name: $("shareEditName").value,
        category: $("shareEditCategory").value,
        attachment: $("shareEditAttachment").checked,
        subject: $("shareEditSubject").value,
        email: $("shareEditEmail").value,
        whatsapp: $("shareEditWhatsapp").value
    });

    async function saveEditor() {
        const id = $("shareEditSelect").value;
        if (!id) return;

        if (!$("shareEditName").value.trim()) {
            editStatus("Dá um nome ao modelo.", "error");
            return;
        }

        editorPending = null;
        clearTimeout(editorTimer);
        await Store.save(id, editorFields());
        await loadEditor(id);
        editStatus("Modelo guardado.", "success");
        savedIndicator("saved");
    }

    async function resetEditor() {
        const id = $("shareEditSelect").value;
        const confirmed = await root.CTDialog.confirm({
            title: "Repor o modelo predefinido?",
            message: "As tuas alterações a este modelo vão ser apagadas.",
            confirmLabel: "Repor",
            danger: true
        });
        if (!confirmed) return;

        await Store.reset(id);
        await loadEditor(id);
        editStatus("Modelo reposto.", "success");
    }

    async function deleteEditor() {
        const id = $("shareEditSelect").value;
        const confirmed = await root.CTDialog.confirm({
            title: "Eliminar o modelo?",
            message: "Este modelo criado por ti vai ser apagado.",
            confirmLabel: "Eliminar",
            danger: true
        });
        if (!confirmed) return;

        await Store.remove(id);
        await loadEditor();
        editStatus("Modelo eliminado.", "success");
    }

    async function newEditor() {
        const id = await Store.create({
            name: "Novo modelo",
            category: "proposta",
            attachment: true,
            subject: "",
            email: "{saudacao}, {Sr} {cursor},\n\n\n\nCom os melhores cumprimentos,",
            whatsapp: "{saudacao}, {Sr} {cursor}!\n\n{assinatura}"
        });
        await loadEditor(id);
        $("shareEditName").focus();
        $("shareEditName").select();
        editStatus("Modelo criado. Escreve o texto: fica guardado automaticamente.", "success");
    }

    let signatureTimer = null;

    function onSignatureInput() {
        clearTimeout(signatureTimer);
        signatureTimer = setTimeout(async () => {
            await Store.saveSettings({ whatsappSignature: $("shareSignature").value.trim() });
            editStatus("Assinatura do WhatsApp guardada.", "success");
        }, 400);
    }

    // Init

    function bind(id, event, handler) {
        $(id)?.addEventListener(event, handler);
    }

    function init() {
        // Old versions stored fixed PDFs; free that space.
        Store.cleanupLegacy();

        // WhatsApp icon on the buttons flagged in the HTML.
        document.querySelectorAll("[data-wa-icon]").forEach(element => setWaLabel(element));

        bind("shareProposalCrm", "click", () => open(SOURCES.proposal, "crm"));
        bind("shareProposalWhatsapp", "click", () => open(SOURCES.proposal, "whatsapp"));
        bind("shareContractCrm", "click", () => open(SOURCES.contract, "crm"));
        bind("shareContractWhatsapp", "click", () => open(SOURCES.contract, "whatsapp"));
        bind("startMessage", "click", () => open(SOURCES.none, "crm"));

        // Fixed proposals (always the same document), in the Proposals view.
        document.querySelectorAll("[data-fixed-proposal]").forEach(button => {
            button.addEventListener("click", () => open(SOURCES.none, button.dataset.channel || "crm", {
                templateId: button.dataset.fixedProposal,
                heading: button.dataset.heading || "Preparar envio da proposta"
            }));
        });

        bind("shareClose", "click", close);
        bind("shareSheet", "click", event => { if (event.target === $("shareSheet")) close(); });
        document.addEventListener("keydown", event => {
            if (event.key !== "Escape" || $("shareSheet")?.hidden) return;
            if (!$("ctConfirmModal")?.hidden) return; // the confirm dialog handles its own Escape
            close();
        });

        // The rep switches browser tabs while the sheet is open: check again.
        const recheck = () => { if (!$("shareSheet")?.hidden) updateCrmNotice(); };
        chrome.tabs?.onActivated?.addListener(recheck);
        chrome.tabs?.onUpdated?.addListener((tabId, change) => { if (change.url || change.status === "complete") recheck(); });
        window.addEventListener("focus", recheck);

        bind("shareChannelCrm", "click", () => setChannel("crm"));
        bind("shareChannelWhatsapp", "click", () => setChannel("whatsapp"));
        bind("shareTemplate", "change", onTemplateChange);
        bind("shareName", "input", () => renderTexts());
        bind("shareSalutation", "change", () => renderTexts());
        bind("shareResetText", "click", resetTexts);
        bind("shareSend", "click", send);
        bind("shareCopyEmail", "click", copyEmail);

        TEXT_FIELDS.forEach(id =>
            bind(id, "input", () => { if (session) session.dirty[id] = true; }));

        // Name also updates the suggested Sr./Sra. unless the user changed it.
        bind("shareName", "change", () => {
            if (!session || session.titleTouched) return;
            $("shareSalutation").value = guessTitle($("shareName").value);
            renderTexts();
        });
        bind("shareSalutation", "change", () => { if (session) session.titleTouched = true; });

        // The pending edit belongs to the template that was showing: save it
        // before the fields are replaced by the new one.
        bind("shareEditSelect", "change", async () => {
            await flushEditor({ quiet: true });
            showEditorTemplate();
        });
        ["shareEditName", "shareEditSubject", "shareEditEmail", "shareEditWhatsapp"].forEach(id =>
            bind(id, "input", scheduleEditorSave));
        // Live preview of the field being edited.
        bind("shareEditPreviewToggle", "click", toggleEditorPreview);
        ["shareEditSubject", "shareEditEmail", "shareEditWhatsapp"].forEach(id => {
            bind(id, "input", renderEditorPreview);
            bind(id, "focus", () => setTimeout(renderEditorPreview, 0));
        });
        ["shareEditCategory", "shareEditAttachment"].forEach(id =>
            bind(id, "change", scheduleEditorSave));
        // Leaving Config or closing the panel never loses a pending edit.
        document.addEventListener("visibilitychange", () => { if (document.hidden) flushEditor({ quiet: true }); });
        window.addEventListener("pagehide", () => flushEditor({ quiet: true }));
        document.querySelectorAll(".main-tab").forEach(tab =>
            tab.addEventListener("click", () => flushEditor({ quiet: true })));
        bind("shareEditSave", "click", saveEditor);
        bind("shareEditReset", "click", resetEditor);
        bind("shareEditDelete", "click", deleteEditor);
        bind("shareEditNew", "click", newEditor);
        bind("shareSignature", "input", onSignatureInput);
        bind("shareWhatsappMode", "change", async () => {
            await Store.saveSettings({ whatsappMode: $("shareWhatsappMode").value });
            editStatus("Preferência do WhatsApp guardada.", "success");
        });

        root.CTNavigation.onEnter("settings", () => loadEditor().catch(error =>
            console.error("[Cartrack] Could not load the message templates:", error)));
    }

    // After a document is generated, the natural next step (sending it) shows
    // in the action bar instead of only under "Mais". It goes away as soon as
    // the form changes, the data is cleared or the sheet is opened.
    // view: "proposals" | "contracts".
    const NEXT_STEP = {
        proposals: { panel: "proposalsPanel", bar: "proposalActions", source: SOURCES.proposal, what: "Proposta descarregada" },
        contracts: { panel: "contractsPanel", bar: "contractActions", source: SOURCES.contract, what: "Contrato descarregado" }
    };

    function hideNext(view) {
        const element = $(`${view}NextStep`);
        if (element) element.hidden = true;
    }

    function offerNext(view) {
        const config = NEXT_STEP[view];
        const bar = config && $(config.bar);
        if (!bar) return;

        let element = $(`${view}NextStep`);

        if (!element) {
            element = document.createElement("div");
            element.id = `${view}NextStep`;
            element.className = "next-step";
            element.setAttribute("role", "group");
            element.setAttribute("aria-label", "Próximo passo");

            const label = document.createElement("span");
            label.className = "next-step-label";

            const crm = document.createElement("button");
            crm.type = "button";
            crm.className = "secondary";
            crm.dataset.channel = "crm";
            crm.innerHTML = '<span class="ct-icon" data-icon="mail" aria-hidden="true"></span> Preparar email (MiCRM)';
            root.CTIcons?.apply?.(crm);

            const wa = document.createElement("button");
            wa.type = "button";
            wa.className = "secondary";
            wa.dataset.channel = "whatsapp";
            setWaLabel(wa, "WhatsApp");

            element.append(label, crm, wa);
            element.addEventListener("click", event => {
                const button = event.target.closest("button[data-channel]");
                if (!button) return;
                hideNext(view);
                open(config.source, button.dataset.channel);
            });

            bar.insertBefore(element, bar.querySelector(".action-main"));

            // Anything changed: the downloaded document is no longer what's on screen.
            const panel = $(config.panel);
            ["input", "change"].forEach(type => panel?.addEventListener(type, event => {
                if (!bar.contains(event.target)) hideNext(view);
            }));
        }

        element.querySelector(".next-step-label").textContent = `${config.what}. Próximo passo:`;
        element.hidden = false;
    }

    root.CTSharing = { init, open, offerNext, hideNext };

})(globalThis);
