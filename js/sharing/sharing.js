/* ============================================================
   CARTRACK — ENVIO / CONTROLADOR DO MÓDULO

   - Janela "Enviar" (#shareSheet): modelo sugerido, nome do
     contacto, Sr./Sra., pré-visualização editável do assunto e
     do texto, e os botões:
       · "Preencher email no MiCRM" (share-crm.js)
       · "Abrir WhatsApp"           (share-whatsapp.js)
   - O documento (proposta / contrato) é anexado à mão pelo
     utilizador: a janela só lembra quando o modelo leva anexo.
   - Propostas fechadas (Carro / Moto particular): botões na vista
     Propostas abrem a janela já com o modelo escolhido.
   - Editor dos modelos e "Nome para assinatura WhatsApp" na
     vista Config. (#shareTemplatesEditor).

   A extensão NUNCA envia nada: o utilizador carrega em
   "Save and Send" no MiCRM e em enviar no WhatsApp.

   Os dados do cliente são lidos do chrome.storage.local (as
   mesmas chaves das propostas e dos contratos) e, se faltar
   alguma coisa, da ficha aberta no CRM (CTCrm). Este módulo
   não chama os módulos de propostas nem de contratos.

   Depende de: CTUtils, CTStorage, CTDialog, CTCrm,
               CTNavigation, CTSettings, CT (guessTitle, opcional),
               CTShareTemplates, CTShareStore, CTShareCrm,
               CTShareWhatsApp
   Global exposto: CTSharing
   ============================================================ */

(function (root) {
    "use strict";

    const { $, showStatus } = root.CTUtils;
    const Templates = root.CTShareTemplates;
    const Store = root.CTShareStore;

    const SOURCES = { proposal: "proposal", contract: "contract", none: "none" };

    // Ícone do WhatsApp (balão verde com auscultador), desenhado aqui: sem ficheiros externos.
    const WA_ICON = '<svg class="wa-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">' +
        '<path fill="#25D366" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2z"/>' +
        '<path fill="#fff" d="M8.7 6.9c.3 0 .6 0 .8.5l1 2.3c.1.3 0 .5-.1.7l-.6.8c-.1.2-.2.4 0 .6.8 1.4 1.9 2.5 3.4 3.2.2.1.4.1.6-.1l.8-1c.2-.2.4-.3.7-.2l2.2 1c.3.1.5.3.4.7-.1 1.2-1.2 2.2-2.4 2.3-1 .1-2.3-.2-4.3-1.5-2-1.4-3.5-3.4-4-4.9-.6-1.6-.2-3 .6-3.8.3-.4.6-.5.9-.6z"/>' +
        '</svg>';

    /** Põe o ícone do WhatsApp antes do texto do elemento (texto opcional). */
    function setWaLabel(element, label) {
        if (!element) return;
        if (label !== undefined) element.textContent = label;
        if (!element.querySelector(".wa-icon")) element.insertAdjacentHTML("afterbegin", WA_ICON);
    }

    // Estado da janela aberta.
    let session = null;

    /* ------------------------------------------------------------
       UTILITÁRIOS
       ------------------------------------------------------------ */

    const setStatus = (message, state = "info") => showStatus($("shareStatus"), message, state);

    const LOWER_WORDS = new Set(["de", "da", "do", "das", "dos", "e"]);

    /** "SR. JOÃO PEDRO DA SILVA" -> "João Silva" (tratamento fica no Sr./Sra.). */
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

        // Primeiro e último nome (sem partículas).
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

    /* ------------------------------------------------------------
       CONTEXTO: dados do cliente
       ------------------------------------------------------------ */

    async function buildContext(source) {
        const ctx = { source, name: "", company: "", email: "", phone: "", template: "", private: false, contractReady: false };

        if (source === SOURCES.proposal) {
            const saved = await root.CTStorage.get(root.CTStore?.KEYS || ["company", "contact", "template", "clientType"]);
            ctx.company = saved.company || "";
            ctx.template = saved.template || "standard";

            // Linhas de serviço e Trackfuel da proposta (os mesmos do Word gerado).
            try {
                const state = root.CTStore ? root.CTStore.toState(saved) : null;
                ctx.services = state ? state.services : null;
                // Linhas Trackfuel na tabela (com CAN-BUS); a sirene conta se a linha não foi apagada.
                ctx.trackfuel = state && root.CT?.trackfuelActive?.(state)
                    ? { siren: root.CT.trackfuelSiren(state.services) }
                    : null;
            } catch (_) {
                ctx.services = null;
                ctx.trackfuel = null;
            }

            // Vision particular / TVDE: o "Nome" da proposta é a própria pessoa.
            let mode = "fleet";
            try {
                mode = root.CT?.coverMode ? root.CT.coverMode({
                    template: ctx.template,
                    company: saved.company || "",
                    clientType: saved.clientType || "auto"
                }) : "fleet";
            } catch (_) { /* sem regras: usa o contacto */ }

            ctx.name = mode === "person" ? (saved.company || saved.contact || "") : (saved.contact || "");
            ctx.private = mode === "person";
        }

        if (source === SOURCES.contract) {
            const data = await root.CTStorage.getValue(root.CTStorage.KEYS.CONTRACT_DATA, {}) || {};
            ctx.template = data.template || "fleet";
            // Empresa / Frota também pode ser de um particular (ex.: Vision): modo guardado pelo contrato.
            ctx.private = ctx.template !== "fleet" || data.clientMode === "person";
            ctx.company = data.contractCompany || "";
            ctx.name = ctx.private ? (data.contractCompany || "") : (data.contractContact || "");
            ctx.email = (data.contractEmail || "").toLowerCase();
            ctx.phone = data.contractPhone || "";
            // Com NIF e IBAN preenchidos o contrato já está pronto a enviar;
            // sem eles, o mais provável é ainda faltarem os documentos do cliente.
            ctx.contractReady = Boolean(String(data.contractNif || "").trim() && String(data.contractIban || "").trim());
        }

        // Completa com a ficha aberta no CRM (se for do mesmo cliente).
        try {
            const { data } = await root.CTCrm.readActiveLead();
            if (data && sameCompany(ctx.company, data.company)) {
                if (!ctx.name) ctx.name = data.contact || "";
                if (!ctx.company) ctx.company = data.company || "";
                if (!ctx.email) ctx.email = (data.email || "").toLowerCase();
                if (!ctx.phone) ctx.phone = data.phone || "";
            }
        } catch (error) {
            console.warn("[Cartrack] Não foi possível ler o CRM para o envio:", error);
        }

        return ctx;
    }

    /**
     * Serviços que adaptam o texto: os da proposta, se for do tipo deste
     * modelo; senão, os serviços por defeito do tipo de proposta do modelo.
     * Devolve { flags, vars, label }.
     */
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
            // Serviços de exemplo do tipo de proposta (ex.: Tacógrafos = localização + CAN-BUS + tacógrafo).
            services = root.CT.sampleServices(template.proposal);
        }

        if (!services) return {};

        const result = Templates.serviceFlags(services);

        // Trackfuel: o ponto da sirene só aparece se a proposta a tiver (sem Trackfuel na proposta, aparece).
        result.flags.sirene = ctx.trackfuel ? Boolean(ctx.trackfuel.siren) : true;
        const names = template.proposal === "vision" || template.proposal === "tvde"
            ? result.vars.vision_nomes
            : "";

        result.label = fromProposal
            ? "Texto adaptado aos serviços da proposta" + (names ? `: ${names}.` : ".")
            : "Sem proposta deste tipo preenchida: o texto usa os serviços por defeito do modelo" + (names ? ` (${names}).` : ".");

        return result;
    }

    /* ------------------------------------------------------------
       JANELA "ENVIAR"
       ------------------------------------------------------------ */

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

    /** Lembrete do anexo manual (só nos modelos que levam documento). */
    function renderAttachReminder() {
        const reminder = $("shareAttachReminder");
        if (!reminder) return;

        const template = currentTemplate();
        reminder.hidden = !template?.attachment;
        reminder.textContent = session?.channel === "whatsapp"
            ? "📎 Este modelo leva o documento: arrasta-o para a conversa do WhatsApp antes de enviar."
            : "📎 Este modelo leva o documento: anexa-o à mão no MiCRM (botão \"(Max 20MB)\") antes de enviar.";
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
            vars: services.vars
        };
    }

    /** Nome e Sr./Sra. só aparecem nos modelos que os usam (a prospeção fria não usa). */
    function applyNameVisibility() {
        const template = currentTemplate();
        $("shareNameRow").hidden = Boolean(template) && !Templates.usesName(template);
    }

    /** Volta a escrever os textos a partir do modelo (force: também os editados). */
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
            $(id).value = Templates.render(template[key] || "", ctx);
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
              (web ? "" : " Para usar o WhatsApp Web: Config. → Modelos de mensagem.");

        renderAttachReminder();
    }

    /**
     * Abre a janela de envio.
     * source: "proposal" | "contract" | "none"; channel: "crm" | "whatsapp".
     * options.templateId escolhe logo o modelo (ex.: "carro", "moto");
     * options.heading muda o título da janela.
     */
    async function open(source, channel, options = {}) {
        const [templates, ctx, waMode] = await Promise.all([Store.list(), buildContext(source), Store.whatsappMode()]);

        session = {
            source,
            channel,
            templates,
            ctx,
            waMode,
            dirty: {},
            previousTemplate: ""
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
            proposal: "Enviar proposta",
            contract: "Enviar mensagem (contrato)",
            none: "Enviar mensagem"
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
        $("shareSheet").hidden = true;
        session = null;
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

    /* ------------------------------------------------------------
       ENVIO
       ------------------------------------------------------------ */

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
        if (opened && needsAttachment) lines.push("📎 Anexa o documento no botão \"(Max 20MB)\".");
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
        const attachLine = currentTemplate()?.attachment ? "\n📎 Arrasta o documento para a conversa." : "";

        // O Chrome só abre a aplicação logo a seguir ao clique: nada de esperas antes.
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

    /** Copia o texto do email como HTML (listas, negrito e links) para colar no MiCRM à mão. */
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
            console.warn("[Cartrack] Não foi possível copiar:", error);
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
            console.error("[Cartrack] Erro no envio:", error);
            setStatus("Erro: " + error.message, "error");
        } finally {
            button.disabled = false;
        }
    }

    /* ------------------------------------------------------------
       EDITOR DE MODELOS (Config.)
       ------------------------------------------------------------ */

    let editorTemplates = [];

    const editStatus = (message, state = "info") => showStatus($("shareEditStatus"), message, state);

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

        editStatus("As alterações ao texto só ficam guardadas ao carregar em \"Guardar modelo\".");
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

        await Store.save(id, editorFields());
        await loadEditor(id);
        editStatus("Modelo guardado.", "success");
    }

    async function resetEditor() {
        const id = $("shareEditSelect").value;
        const confirmed = await root.CTDialog.confirm({
            title: "Repor o modelo predefinido?",
            message: "As tuas alterações a este modelo vão ser apagadas.",
            confirmLabel: "Repor"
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
            confirmLabel: "Eliminar"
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
        editStatus("Modelo criado. Escreve o texto e carrega em \"Guardar modelo\".", "success");
    }

    let signatureTimer = null;

    function onSignatureInput() {
        clearTimeout(signatureTimer);
        signatureTimer = setTimeout(async () => {
            await Store.saveSettings({ whatsappSignature: $("shareSignature").value.trim() });
            editStatus("Assinatura do WhatsApp guardada.", "success");
        }, 400);
    }

    /* ------------------------------------------------------------
       INICIALIZAÇÃO
       ------------------------------------------------------------ */

    function bind(id, event, handler) {
        $(id)?.addEventListener(event, handler);
    }

    function init() {
        // Versões anteriores guardavam PDFs fixos: liberta esse espaço.
        Store.cleanupLegacy();

        // Ícone do WhatsApp nos botões marcados no HTML.
        document.querySelectorAll("[data-wa-icon]").forEach(element => setWaLabel(element));

        // Botões de abertura.
        bind("shareProposalCrm", "click", () => open(SOURCES.proposal, "crm"));
        bind("shareProposalWhatsapp", "click", () => open(SOURCES.proposal, "whatsapp"));
        bind("shareContractCrm", "click", () => open(SOURCES.contract, "crm"));
        bind("shareContractWhatsapp", "click", () => open(SOURCES.contract, "whatsapp"));
        bind("startMessage", "click", () => open(SOURCES.none, "crm"));

        // Propostas fechadas (documento sempre igual): vista Propostas.
        document.querySelectorAll("[data-fixed-proposal]").forEach(button => {
            button.addEventListener("click", () => open(SOURCES.none, button.dataset.channel || "crm", {
                templateId: button.dataset.fixedProposal,
                heading: button.dataset.heading || "Enviar proposta"
            }));
        });

        // Janela.
        bind("shareClose", "click", close);
        bind("shareSheet", "click", event => { if (event.target === $("shareSheet")) close(); });
        document.addEventListener("keydown", event => {
            if (event.key !== "Escape" || $("shareSheet")?.hidden) return;
            if (!$("ctConfirmModal")?.hidden) return; // a confirmação trata do seu Escape
            close();
        });

        bind("shareChannelCrm", "click", () => setChannel("crm"));
        bind("shareChannelWhatsapp", "click", () => setChannel("whatsapp"));
        bind("shareTemplate", "change", onTemplateChange);
        bind("shareName", "input", () => renderTexts());
        bind("shareSalutation", "change", () => renderTexts());
        bind("shareResetText", "click", async () => {
            await renderTexts({ force: true });
            setStatus("Texto reposto a partir do modelo.");
        });
        bind("shareSend", "click", send);
        bind("shareCopyEmail", "click", copyEmail);

        ["shareSubject", "shareEmailText", "shareWhatsappText"].forEach(id =>
            bind(id, "input", () => { if (session) session.dirty[id] = true; }));

        // Nome: atualiza também o Sr./Sra. sugerido, se o utilizador não o mudou.
        bind("shareName", "change", () => {
            if (!session || session.titleTouched) return;
            $("shareSalutation").value = guessTitle($("shareName").value);
            renderTexts();
        });
        bind("shareSalutation", "change", () => { if (session) session.titleTouched = true; });

        // Editor de modelos (Config.).
        bind("shareEditSelect", "change", showEditorTemplate);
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
            console.error("[Cartrack] Erro ao carregar os modelos de mensagem:", error)));
    }

    root.CTSharing = { init, open };

})(globalThis);
