/* ============================================================
   CARTRACK — PROPOSTAS / REGRAS DE NEGÓCIO

   Funções puras (sem DOM) que decidem:
   - tipo de cliente e campos da capa (empresa / particular / fleet);
   - campos obrigatórios e validação dos serviços;
   - ordenação automática das linhas de serviço.

   Depende de: proposal-templates.js (CT.TEMPLATES)
   Parte do namespace CT.
   ============================================================ */

(function (root) {
    "use strict";

    const templateOf = state =>
        root.CT.TEMPLATES[state.template] || root.CT.TEMPLATES.standard;

    /* ------------------------------------------------------------
       TIPO DE CLIENTE E CAPA
       ------------------------------------------------------------ */

    // Lda, Limitada, Unipessoal, SA, S.A., SGPS ou CRL no fim do nome.
    const COMPANY_RE = /(?:^|[\s,])(?:lda|limitada|unipessoal|s\.?\s?a|sgps|crl)\.?\s*$/i;

    const isCompanyName = name => COMPANY_RE.test(String(name || "").trim());

    /**
     * fleet   = modelos que não são Vision
     * company = Vision para empresas
     * person  = Vision para particulares e TVDE
     */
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

    /** Nomes dos campos obrigatórios ainda vazios. */
    const requiredMissing = state => requiredMissingFields(state).map(([, label]) => label);

    /** Campos obrigatórios ainda vazios: [[id do campo, nome], …]. */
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

    /* ------------------------------------------------------------
       DATA DA PROPOSTA (dd/mm/aaaa)
       ------------------------------------------------------------ */

    /** "30/11/2026" é uma data real? */
    function isValidDate(value) {
        const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || "").trim());
        if (!match) return false;

        const [, d, m, y] = match.map(Number);
        const date = new Date(y, m - 1, d);

        return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
    }

    /** Enquanto se escreve: "3011" -> "30/11", "30112026" -> "30/11/2026". */
    function maskDate(value) {
        const digits = String(value || "").replace(/\D/g, "").slice(0, 8);

        return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
            .filter(Boolean)
            .join("/");
    }

    /* ------------------------------------------------------------
       DETEÇÃO DAS LINHAS DE SERVIÇO
       Tolerante a acentos, maiúsculas e espaços, para continuar a
       funcionar se a descrição da linha for ligeiramente alterada.
       ------------------------------------------------------------ */

    const LINE_RE = Object.freeze({
        dualVisionAi: /dual\s*vision\s*a\.?i\b/i,
        extraCamera: /c[âa]mara(s)?\s*extra/i,
        doorSensor: /sensor\s*(de\s*)?porta/i
    });

    /* ------------------------------------------------------------
       SERVIÇOS
       ------------------------------------------------------------ */

    const hasCan = svcs => svcs.some(s => /can[\s-]?bus/i.test(s.description || ""));

    // Linhas do Trackfuel na tabela de serviços.
    const TRACKFUEL_RE = /trackfuel/i;
    const hasTrackfuel = svcs => (svcs || []).some(s => TRACKFUEL_RE.test(s.description || ""));

    /**
     * Trackfuel: quantidade de tampas e de adaptadores por camião, a partir das
     * linhas "Trackfuel – …" ("(2 unidades)" na descrição; sem indicação = 1).
     * Devolve os erros (máximo de CTCatalog.TRACKFUEL.maxPerVehicle de cada).
     */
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

    /** A tabela tem a linha da sirene do Trackfuel? */
    const trackfuelSiren = svcs => (svcs || []).some(s => TRACKFUEL_RE.test(s.description || "") && /sirene/i.test(s.description || ""));

    /**
     * Serviços adicionais (empresas) que estão na tabela sem a Ligação CAN-BUS.
     * Exceções: imobilização remota e inibição de arranque. O Driver ID que
     * acompanha a inibição de arranque também não a exige.
     */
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

    /** O Trackfuel está na tabela (com a CAN-BUS) de uma proposta de empresas? */
    const trackfuelActive = state =>
        templateOf(state).kind !== "vision" && hasTrackfuel(state.services) && hasCan(state.services || []);

    /** Garante todas as propriedades e sub-pontos limpos. */
    const cleanSvcs = svcs =>
        (svcs || []).map(s => ({
            description: s.description || "",
            monthly: s.monthly || "",
            unit: s.unit || "",
            bullets: (s.bullets || []).map(x => String(x).trim()).filter(Boolean)
        }));

    /** Erros de compatibilidade entre serviços e modelo. */
    function validate(state) {
        const t = templateOf(state);
        const errs = [];

        if (!state.services || !state.services.length) {
            errs.push("Adiciona pelo menos uma linha de serviço.");
        } else if (t.kind !== "vision") {
            // Serviços adicionais que exigem a Ligação CAN-BUS.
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

    /* ------------------------------------------------------------
       ORDENAÇÃO AUTOMÁTICA (modelos Fleet)
       0 = Instalação / Sistema Base / Ligação CAN-BUS
       1 = restantes serviços
       2 = Lembretes
       3 = Formação da Plataforma
       ------------------------------------------------------------ */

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

    /** Ordena por grupo, preservando a ordem relativa. Vision não é ordenado. */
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
        serviceGroup,
        sortServices
    });

})(globalThis);
