/* ============================================================
   CARTRACK — ENVIO / MODELOS GUARDADOS E DEFINIÇÕES

   chrome.storage.local:
     shareTemplates = {
       overrides: { <id predefinido>: { campos alterados } },
       custom:    [ { id: "custom_…", name, category, subject,
                      email, whatsapp, attachment } ]
     }
     shareSettings  = { whatsappSignature, whatsappMode: "app"|"web" }
     shareFixedDocs (versões antigas: PDF fixo guardado) -> apagado no arranque

   Os modelos predefinidos vivem no código (share-templates.js);
   só as alterações do utilizador são gravadas. Assim, uma nova
   versão da extensão pode melhorar os predefinidos sem apagar
   nada do que o utilizador editou, e "Repor" é só apagar a
   alteração.

   Depende de: CTStorage, CTShareTemplates, CTUtils
   Global exposto: CTShareStore
   ============================================================ */

(function (root) {
    "use strict";

    const { KEYS } = root.CTStorage;
    const Templates = root.CTShareTemplates;

    const EDITABLE = ["name", "category", "subject", "email", "whatsapp", "attachment"];

    async function readTemplatesData() {
        const data = await root.CTStorage.getValue(KEYS.SHARE_TEMPLATES, {});

        return {
            overrides: data && typeof data.overrides === "object" && data.overrides ? data.overrides : {},
            custom: Array.isArray(data?.custom) ? data.custom : []
        };
    }

    const writeTemplatesData = data => root.CTStorage.set({ [KEYS.SHARE_TEMPLATES]: data });

    /** Lista completa: predefinidos (com alterações) + modelos do utilizador. */
    async function list() {
        const { overrides, custom } = await readTemplatesData();

        const defaults = Templates.DEFAULTS.map(template => {
            const override = overrides[template.id];
            return {
                ...template,
                ...(override ? pick(override) : {}),
                id: template.id,
                builtIn: true,
                modified: Boolean(override && Object.keys(pick(override)).length)
            };
        });

        const own = custom
            .filter(template => template && template.id)
            .map(template => ({
                ...normalize(template),
                id: template.id,
                builtIn: false,
                modified: false
            }));

        return [...defaults, ...own];
    }

    async function get(id) {
        return (await list()).find(template => template.id === id) || null;
    }

    function pick(source) {
        const result = {};
        EDITABLE.forEach(key => {
            if (source[key] !== undefined) result[key] = source[key];
        });
        return result;
    }

    function normalize(template) {
        return {
            name: String(template.name || "Modelo sem nome").trim() || "Modelo sem nome",
            category: Templates.CATEGORIES[template.category] ? template.category : "proposta",
            subject: Templates.sanitize(template.subject || ""),
            email: Templates.sanitize(template.email || ""),
            whatsapp: Templates.sanitize(template.whatsapp || ""),
            attachment: Boolean(template.attachment)
        };
    }

    /** Guarda um modelo (predefinido -> alteração; do utilizador -> substitui). */
    async function save(id, fields) {
        const data = await readTemplatesData();
        const clean = normalize(fields);
        const builtIn = Templates.DEFAULTS.find(template => template.id === id);

        if (builtIn) {
            // Só ficam gravados os campos diferentes do predefinido.
            const diff = {};
            EDITABLE.forEach(key => {
                if (clean[key] !== builtIn[key]) diff[key] = clean[key];
            });

            if (Object.keys(diff).length) data.overrides[id] = diff;
            else delete data.overrides[id];

        } else {
            const index = data.custom.findIndex(template => template.id === id);
            const entry = { id, ...clean };

            if (index >= 0) data.custom[index] = entry;
            else data.custom.push(entry);
        }

        await writeTemplatesData(data);
        return id;
    }

    async function create(fields) {
        const id = root.CTUtils.createId("custom");
        await save(id, fields);
        return id;
    }

    /** Repõe um predefinido (apaga as alterações). */
    async function reset(id) {
        const data = await readTemplatesData();
        delete data.overrides[id];
        await writeTemplatesData(data);
    }

    /** Apaga um modelo do utilizador (os predefinidos não se apagam). */
    async function remove(id) {
        const data = await readTemplatesData();
        data.custom = data.custom.filter(template => template.id !== id);
        await writeTemplatesData(data);
    }

    /* ------------------------------------------------------------
       DEFINIÇÕES
       ------------------------------------------------------------ */

    async function getSettings() {
        const settings = await root.CTStorage.getValue(KEYS.SHARE_SETTINGS, {});
        return settings && typeof settings === "object" ? settings : {};
    }

    async function saveSettings(patch) {
        const settings = { ...(await getSettings()), ...patch };
        await root.CTStorage.set({ [KEYS.SHARE_SETTINGS]: settings });
        return settings;
    }

    /** "Cristian Silva – Cartrack" a partir do nome da assinatura (Config.). */
    function defaultSignature(profileName) {
        const parts = String(profileName || "").trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return "Cartrack";
        const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
        return `${short} – Cartrack`;
    }

    /** "app" (WhatsApp instalado no computador, por defeito) ou "web" (WhatsApp Web). */
    async function whatsappMode() {
        return (await getSettings()).whatsappMode === "web" ? "web" : "app";
    }

    /** Assinatura do WhatsApp: a definida pelo utilizador ou a gerada pelo nome. */
    async function whatsappSignature() {
        const settings = await getSettings();
        if (typeof settings.whatsappSignature === "string") return settings.whatsappSignature;

        const profile = await root.CTSettings?.getProfile?.();
        return defaultSignature(profile?.name);
    }

    /** Apaga os PDFs fixos guardados por versões anteriores (o anexo agora é manual). */
    async function cleanupLegacy() {
        try {
            await root.CTStorage.remove(KEYS.SHARE_FIXED_DOCS);
        } catch (error) {
            console.warn("[Cartrack] Não foi possível limpar shareFixedDocs:", error);
        }
    }

    root.CTShareStore = {
        list,
        get,
        save,
        create,
        reset,
        remove,
        cleanupLegacy,
        whatsappMode,
        getSettings,
        saveSettings,
        defaultSignature,
        whatsappSignature
    };

})(globalThis);
