/* ============================================================
   CARTRACK — PROPOSTAS / DADOS GUARDADOS

   Chaves da proposta no chrome.storage.local e conversão dos
   dados guardados para o "estado" usado pelo gerador Word.
   Partilhado pelo painel lateral e pela pré-visualização.

   Global exposto: CTStore
   ============================================================ */

(function (root) {
    "use strict";

    // Campos do cliente (IDs dos inputs = chaves no storage).
    const FIELDS = ["company", "nif", "contact", "date", "vehicleCount"];

    // Todas as chaves guardadas por uma proposta.
    const KEYS = [
        ...FIELDS,
        "template",
        "greeting",
        "clientType",
        "term",
        "servicesByTpl",
        "trackfuel",
        "services", // legado v1.2 (lista única de serviços)
        "leadId"
    ];

    /**
     * Converte os dados guardados num estado completo.
     * placeholders: true preenche campos vazios com "[Nome da empresa]", etc.
     */
    /** Trackfuel do antigo painel (até à v2.11): acrescenta as linhas a uma cópia da lista. */
    // Também repõe as linhas fixas (Instalação, Lembretes, Formação) das propostas de empresas.
    function withTrackfuel(svcs, trackfuel, template) {
        if (template !== "standard") return svcs;
        const copy = svcs.map(svc => ({ ...svc, bullets: [...(svc.bullets || [])] }));
        if (trackfuel?.enabled && root.CT.migrateTrackfuel) root.CT.migrateTrackfuel(copy, trackfuel);
        if (root.CT.normalizeFleet) root.CT.normalizeFleet(copy);
        return copy;
    }

    function toState(saved, { placeholders = false } = {}) {
        const CT = root.CT;

        // Modelos antigos de empresas (CN5, Tacógrafos, Máquinas) -> modelo único.
        const template = CT.resolveTemplate ? CT.resolveTemplate(saved.template) : (CT.TEMPLATES[saved.template] ? saved.template : "standard");
        const legacyKey = CT.LEGACY_TEMPLATES?.[saved.template] ? saved.template : null;

        let byTpl = saved.servicesByTpl;

        // Compatibilidade com v1.2: lista única de serviços.
        if (!byTpl && Array.isArray(saved.services)) {
            byTpl = { standard: saved.services };
        }

        // Proposta guardada num modelo antigo: usa a lista de serviços desse modelo.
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

            services: CT.cleanSvcs(withTrackfuel(svcs, saved.trackfuel, template))
        };
    }

    root.CTStore = { FIELDS, KEYS, toState };

})(globalThis);
