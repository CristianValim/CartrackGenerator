// Proposal storage keys and conversion of saved data into the state the
// Word generator uses. Shared by the side panel and the preview page.

(function (root) {
    "use strict";

    // Client fields (input ids are the storage keys).
    const FIELDS = ["company", "nif", "contact", "date", "vehicleCount"];

    // Every key a proposal saves.
    const KEYS = [
        ...FIELDS,
        "template",
        "greeting",
        "clientType",
        "term",
        "servicesByTpl",
        "trackfuel",
        "services", // v1.2: single service list
        "leadId",
        "dateManual", // 2.26.0: date typed by the user (otherwise today)
        "language", // 2.30.0: "en" = proposal in English
        "offerInstall" // 2.31.0: Vision: installation offered (struck through)
    ];

    /**
     * Builds a full state from the saved data.
     * placeholders: fill empty fields with "[Nome da empresa]" etc.
     */
    // Trackfuel from the old panel (up to v2.11): appended to a copy of the list.
    // Also puts back the fixed rows (Instalação, Lembretes, Formação) on company proposals.
    function withTrackfuel(svcs, trackfuel, template) {
        if (template !== "standard") return svcs;
        const copy = svcs.map(svc => ({ ...svc, bullets: [...(svc.bullets || [])] }));
        if (trackfuel?.enabled && root.CT.migrateTrackfuel) root.CT.migrateTrackfuel(copy, trackfuel);
        if (root.CT.normalizeFleet) root.CT.normalizeFleet(copy);
        return copy;
    }

    function toState(saved, { placeholders = false } = {}) {
        const CT = root.CT;

        // Old company templates (CN5, Tacógrafos, Máquinas) were merged into one.
        const template = CT.resolveTemplate ? CT.resolveTemplate(saved.template) : (CT.TEMPLATES[saved.template] ? saved.template : "standard");
        const legacyKey = CT.LEGACY_TEMPLATES?.[saved.template] ? saved.template : null;

        let byTpl = saved.servicesByTpl;

        // v1.2 compatibility: single service list.
        if (!byTpl && Array.isArray(saved.services)) {
            byTpl = { standard: saved.services };
        }

        // Saved with an old template: use that template's service list.
        const svcs = (byTpl && legacyKey && byTpl[legacyKey]) || (byTpl && byTpl[template]) || CT.TEMPLATES[template].defaults();

        const ph = (v, p) => (v && String(v).trim()) || (placeholders ? p : "");

        return {
            template,

            company: ph(saved.company, "[Nome da empresa]"),
            nif: ph(saved.nif, "[NIF]"),
            contact: ph(saved.contact, "[Contacto]"),
            date: ph(saved.date, "[Data]"),
            vehicleCount: ph(saved.vehicleCount, "[N]"),

            greeting: saved.greeting || "auto",
            clientType: saved.clientType || "auto",
            term: saved.term || "36",
            language: saved.language === "en" ? "en" : "pt",
            offerInstall: saved.offerInstall === true,

            services: CT.cleanSvcs(withTrackfuel(svcs, saved.trackfuel, template))
        };
    }

    root.CTStore = { FIELDS, KEYS, toState };

})(globalThis);
