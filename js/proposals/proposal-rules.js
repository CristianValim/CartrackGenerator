// Proposal business rules, no DOM: client type and cover fields, required
// fields, service validation and automatic row ordering.

(function (root) {
    "use strict";

    const templateOf = state =>
        root.CT.TEMPLATES[state.template] || root.CT.TEMPLATES.standard;

    // Client type and cover

    // Lda, Limitada, Unipessoal, SA, S.A., SGPS or CRL at the end of the name.
    const COMPANY_RE = /(?:^|[\s,])(?:lda|limitada|unipessoal|s\.?\s?a|sgps|crl)\.?\s*$/i;

    const isCompanyName = name => COMPANY_RE.test(String(name || "").trim());

    // fleet = non-Vision templates, company = Vision for companies,
    // person = Vision for private clients and TVDE.
    function coverMode(state) {
        const t = templateOf(state);

        if (t.kind !== "vision") return "fleet";
        if (t.tvde) return "person";

        const type =
            state.clientType === "empresa" || state.clientType === "particular"
                ? state.clientType
                : (isCompanyName(state.company) ? "empresa" : "particular");

        return type === "empresa" ? "company" : "person";
    }

    function coverFields(state) {
        const m = coverMode(state);

        if (m === "person") {
            return [["Nome", state.company], ["Data", state.date]];
        }

        if (m === "company") {
            return [
                ["Empresa", state.company],
                ["Nº Contribuinte", state.nif],
                ["A/c", state.contact],
                ["Data", state.date]
            ];
        }

        return [
            ["Empresa", state.company],
            ["NIF", state.nif],
            ["Contacto", state.contact],
            ["Data", state.date]
        ];
    }

    const requiredMissing = state => requiredMissingFields(state).map(([, label]) => label);

    // Required fields still empty: [[fieldId, label], …]
    function requiredMissingFields(state) {
        const t = templateOf(state);
        const m = coverMode(state);

        const need = [
            ["company", m === "person" ? "nome" : "empresa"],
            ["date", "data"]
        ];

        if (m !== "person") {
            need.push(
                ["nif", "NIF"],
                ["contact", m === "company" ? "a/c" : "contacto"]
            );
        }

        if (!t.tvde) {
            need.push(["vehicleCount", "quantidade"]);
        }

        return need.filter(([k]) => !String(state[k] || "").trim());
    }

    // Proposal date (dd/mm/yyyy)

    function isValidDate(value) {
        const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || "").trim());
        if (!match) return false;

        const [, d, m, y] = match.map(Number);
        const date = new Date(y, m - 1, d);

        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
    }

    // While typing: "3011" -> "30/11", "30112026" -> "30/11/2026".
    function maskDate(value) {
        const digits = String(value || "").replace(/\D/g, "").slice(0, 8);

        return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
            .filter(Boolean)
            .join("/");
    }

    // Service row detection. Ignores accents, case and spacing so it keeps
    // working if a row description is tweaked a little.

    const LINE_RE = Object.freeze({
        roadVision: /road\s*vision/i,
        dualVision: /dual\s*vision(?!\s*a\.?i\b)/i,
        dualVisionAi: /dual\s*vision\s*a\.?i\b/i,
        etacoLite: /e[\s-]?taco/i,
        extraCamera: /c[âa]mara(s)?\s*extra/i,
        doorSensor: /sensor\s*(de\s*)?porta/i
    });

    // Services

    const hasCan = svcs => svcs.some(s => /can[\s-]?bus/i.test(s.description || ""));

    const TRACKFUEL_RE = /trackfuel/i;
    const hasTrackfuel = svcs => (svcs || []).some(s => TRACKFUEL_RE.test(s.description || ""));

    // Trackfuel caps and adapters per truck, from the "Trackfuel – …" rows
    // ("(2 unidades)" in the description, 1 if missing). Returns errors when
    // either goes over CTCatalog.TRACKFUEL.maxPerVehicle.
    function trackfuelQuantityErrors(svcs) {
        const max = root.CTCatalog?.TRACKFUEL?.maxPerVehicle || 4;
        const lines = (svcs || []).filter(s => TRACKFUEL_RE.test(s.description || ""));
        const quantity = re => lines
            .filter(s => re.test(s.description))
            .reduce((sum, s) => sum + (Number.parseInt((/\((\d+)\s*unidades?\)/i.exec(s.description) || [])[1], 10) || 1), 0);

        return [
            [/tampa\s*do\s*dep/i, "tampas do depósito"],
            [/adaptador/i, "adaptadores de tampa Scania"]
        ]
            .map(([re, name]) => [quantity(re), name])
            .filter(([n]) => n > max)
            .map(([n, name]) => `O Trackfuel admite no máximo ${max} ${name} por camião (a tabela tem ${n}).`);
    }

    const trackfuelSiren = svcs => (svcs || []).some(s => TRACKFUEL_RE.test(s.description || "") && /sirene/i.test(s.description || ""));

    // Company add-ons present without the CAN-BUS row. Immobilisation and start
    // inhibition don't need it, and neither does the Driver ID that comes with
    // inhibition.
    function addonsMissingCan(services) {
        const addons = root.CT.FLEET_ADDONS || {};
        if (hasCan(services)) return [];

        const has = re => services.some(s => re.test(s.description || ""));
        const withStarter = has(addons.starter.match);

        return Object.entries(addons)
            .filter(([key, addon]) => addon.needsCan && addon.match && has(addon.match))
            .filter(([key]) => !(key === "driverid" && withStarter))
            .map(([, addon]) => addon.name);
    }

    // Trackfuel (with CAN-BUS) on a company proposal?
    const trackfuelActive = state =>
        templateOf(state).kind !== "vision" && hasTrackfuel(state.services) && hasCan(state.services || []);

    // Fills in missing properties and cleans sub-points.
    const cleanSvcs = svcs =>
        (svcs || []).map(s => ({
            description: s.description || "",
            monthly: s.monthly || "",
            unit: s.unit || "",
            bullets: (s.bullets || []).map(x => String(x).trim()).filter(Boolean)
        }));

    // Service vs template compatibility errors.
    function validate(state) {
        const t = templateOf(state);
        const errs = [];

        if (!state.services || !state.services.length) {
            errs.push("Adiciona pelo menos uma linha de serviço.");
        } else if (t.kind !== "vision") {
            // Add-ons that need CAN-BUS.
            const missing = addonsMissingCan(state.services);
            if (missing.length) {
                errs.push(`${missing.join(", ")} ${missing.length > 1 ? "requerem" : "requer"} a linha «Ligação CAN-BUS» na tabela.`);
            }

            errs.push(...trackfuelQuantityErrors(state.services));
        }

        const services = state.services || [];
        const has = re => services.some(s => re.test(s.description || ""));

        if (!has(LINE_RE.dualVisionAi)) {
            if (has(LINE_RE.extraCamera)) errs.push("A Câmara Extra requer a linha Cartrack Dual Vision AI.");
            if (has(LINE_RE.doorSensor)) errs.push("O Sensor de porta requer a linha Cartrack Dual Vision AI.");
        }

        if (String(state.date || "").trim() && !isValidDate(state.date)) {
            errs.push("A data deve ser uma data válida no formato dd/mm/aaaa.");
        }

        services.forEach((s, index) => {
            if (!String(s.description || "").trim()) {
                errs.push(`A linha ${index + 1} da tabela de serviços não tem descrição.`);
            }
        });

        return errs;
    }

    // Things that are probably typos but may be intended (a foreign NIF, a
    // price written as text). They don't block: the user confirms.
    function warnings(state) {
        const warns = [];

        const nif = String(state.nif || "").replace(/\s/g, "");
        if (nif) {
            const portugueseLike = /^(PT)?\d+$/i.test(nif);
            if (portugueseLike && !root.CTValidators?.isValidPortugueseNif(nif.replace(/^PT/i, ""))) {
                warns.push(`O NIF ${state.nif} não parece válido (deve ter 9 algarismos e o dígito de controlo certo).`);
            }
        }

        const labels = templateOf(state).labels || {};
        (state.services || []).forEach((svc, index) => {
            ["monthly", "unit"].forEach(key => {
                const raw = String(svc[key] || "").trim();
                if (!raw || !/\d/.test(raw)) return;          // empty, OFERTA, N.A or plain text
                if (/ €\**$/.test(root.CT.fmtPrice(raw))) return; // a price it understands
                const name = String(svc.description || "").trim() || `linha ${index + 1}`;
                warns.push(`${labels[key] || "Preço"} de «${name}»: "${raw}" não é um preço reconhecido e sai tal como está.`);
            });
        });

        return warns;
    }

    // Automatic ordering (fleet templates):
    // 0 Instalação / Sistema Base / Ligação CAN-BUS, 1 everything else,
    // 2 Lembretes, 3 Formação da Plataforma.

    function serviceGroup(svc) {
        const description = (svc.description || "")
            .trim()
            .toLocaleLowerCase("pt-PT")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "");

        if (description.startsWith("lembretes")) return 2;

        if (
            description.startsWith("formacao na plataforma") ||
            description.startsWith("formacao da plataforma")
        ) {
            return 3;
        }

        if (
            description === "instalacao" ||
            description.startsWith("sistema base") ||
            description.startsWith("servico base") ||
            description.startsWith("ligacao can-bus")
        ) {
            return 0;
        }

        return 1;
    }

    // Stable sort by group. Vision proposals keep their order.
    function sortServices(services, templateKey) {
        if (root.CT.TEMPLATES[templateKey]?.kind === "vision") {
            return services;
        }

        return services
            .map((svc, index) => ({ svc, index, group: serviceGroup(svc) }))
            .sort((a, b) => a.group - b.group || a.index - b.index)
            .map(item => item.svc);
    }

    root.CT = Object.assign(root.CT || {}, {
        isCompanyName,
        coverMode,
        coverFields,
        requiredMissing,
        requiredMissingFields,
        isValidDate,
        maskDate,
        LINE_RE,
        hasCan,
        hasTrackfuel,
        trackfuelSiren,
        trackfuelActive,
        cleanSvcs,
        validate,
        warnings,
        serviceGroup,
        sortServices
    });

})(globalThis);
