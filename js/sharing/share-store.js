/*
 * Saved message templates and share settings.
 *
 * chrome.storage.local:
 *   shareTemplates = {
 *     overrides: { <built-in id>: { changed fields } },
 *     custom:    [{ id: "custom_…", name, category, subject, email, whatsapp, attachment }]
 *   }
 *   shareSettings = { whatsappSignature, whatsappMode: "app" | "web" }
 *   shareFixedDocs: old versions only, removed on start
 *
 * Built-in templates live in share-templates.js and only the user's edits
 * are stored, so a new version can improve the defaults without wiping
 * anyone's changes. "Repor" just drops the override.
 */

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

    // Built-ins (with overrides applied) + user templates.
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

    // Built-in -> stored as an override; custom -> replaced.
    async function save(id, fields) {
        const data = await readTemplatesData();
        const clean = normalize(fields);
        const builtIn = Templates.DEFAULTS.find(template => template.id === id);

        if (builtIn) {
            // Only store fields that differ from the built-in.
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

    async function reset(id) {
        const data = await readTemplatesData();
        delete data.overrides[id];
        await writeTemplatesData(data);
    }

    // Built-ins can't be deleted.
    async function remove(id) {
        const data = await readTemplatesData();
        data.custom = data.custom.filter(template => template.id !== id);
        await writeTemplatesData(data);
    }

    // Settings

    async function getSettings() {
        const settings = await root.CTStorage.getValue(KEYS.SHARE_SETTINGS, {});
        return settings && typeof settings === "object" ? settings : {};
    }

    async function saveSettings(patch) {
        const settings = { ...(await getSettings()), ...patch };
        await root.CTStorage.set({ [KEYS.SHARE_SETTINGS]: settings });
        return settings;
    }

    // "Cristian Silva – Cartrack", from the signature name.
    function defaultSignature(profileName) {
        const parts = String(profileName || "").trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return "Cartrack";
        const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
        return `${short} – Cartrack`;
    }

    // "app" (desktop WhatsApp, default) or "web".
    async function whatsappMode() {
        return (await getSettings()).whatsappMode === "web" ? "web" : "app";
    }

    // User-defined signature, or one built from the name.
    async function whatsappSignature() {
        const settings = await getSettings();
        if (typeof settings.whatsappSignature === "string") return settings.whatsappSignature;

        const profile = await root.CTSettings?.getProfile?.();
        return defaultSignature(profile?.name);
    }

    // Old versions stored fixed PDFs; attachments are manual now.
    async function cleanupLegacy() {
        try {
            await root.CTStorage.remove(KEYS.SHARE_FIXED_DOCS);
        } catch (error) {
            console.warn("[Cartrack] Could not clear shareFixedDocs:", error);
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
