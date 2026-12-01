/* ============================================================
   CARTRACK — CONTRATOS / REVISÃO CONTÍNUA

   Mostra, enquanto se preenche o contrato:
   - em cada secção ([data-section]): um indicador "✓", "1 aviso"
     ou "2 erros", e um botão para recolher/expandir a secção;
   - na barra fixa de ações: o total de pendentes, que abre a
     lista; cada pendente leva ao campo, à secção ou à viatura;
   - o "Resumo do contrato" (o que vai ser escrito no PDF).

   A verificação é a mesma de "Gerar contrato PDF"
   (CTContractValidation.checkContract), corrida com um pequeno
   atraso depois de cada alteração (schedule()).

   Depende de: CTUtils, CTContractVehicles
   Global exposto: CTContractReview
   ============================================================ */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    let buildValues = async () => null;
    let check = () => ({ errors: [], warnings: [], issues: [] });
    let describe = () => [];

    let timer = null;
    let running = Promise.resolve();
    let last = { issues: [] };

    const SECTION_LABELS = {
        client: "Dados do cliente",
        conditions: "Condições",
        vehicles: "Viaturas"
    };

    /* ------------------------------------------------------------
       SECÇÕES RECOLHÍVEIS
       ------------------------------------------------------------ */

    function setCollapsed(section, collapsed) {
        section.dataset.collapsed = String(collapsed);
        const toggle = section.querySelector(":scope > h2 .section-toggle");
        toggle?.setAttribute("aria-expanded", String(!collapsed));
    }

    /** Transforma o h2 de cada secção num botão de recolher/expandir com indicador. */
    function enhanceSections() {
        $("contractsPanel")?.querySelectorAll("[data-section]").forEach(section => {
            const heading = section.querySelector(":scope > h2");
            if (!heading || heading.querySelector(".section-toggle")) return;

            const body = document.createElement("div");
            body.className = "section-body";
            body.id = `${section.dataset.section}-${Math.random().toString(36).slice(2, 7)}-body`;
            while (heading.nextSibling) body.appendChild(heading.nextSibling);
            section.appendChild(body);

            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "section-toggle";
            toggle.setAttribute("aria-expanded", "true");
            toggle.setAttribute("aria-controls", body.id);

            const chevron = document.createElement("span");
            chevron.className = "section-chevron";
            chevron.setAttribute("aria-hidden", "true");

            const title = document.createElement("span");
            title.className = "section-title";
            // Mantém os textos que mudam com o modelo (data-text-*) no próprio h2.
            title.append(...heading.childNodes);

            toggle.append(chevron, title);

            const badge = document.createElement("span");
            badge.className = "section-badge";
            badge.hidden = true;

            heading.replaceChildren(toggle, badge);

            // O texto variável (data-text-*) passa para o título.
            ["textPrivate", "textCarwatch", "textMota", "textDefault"].forEach(key => {
                if (heading.dataset[key] !== undefined) {
                    title.dataset[key] = heading.dataset[key];
                    delete heading.dataset[key];
                }
            });

            toggle.addEventListener("click", () => {
                setCollapsed(section, section.dataset.collapsed !== "true");
            });

            setCollapsed(section, false);
        });
    }

    /** Secção de um alvo ("vehicle:…" é a secção das viaturas). */
    function sectionOf(target) {
        if (!target) return null;
        if (target.startsWith("vehicle:")) return $("contractVehicles")?.closest("[data-section]") || null;
        return $(target)?.closest("[data-section]") || null;
    }

    /* ------------------------------------------------------------
       IR PARA UM PENDENTE
       ------------------------------------------------------------ */

    function reveal(target) {
        if (!target) return;

        const section = sectionOf(target);
        if (section) setCollapsed(section, false);

        if (target.startsWith("vehicle:")) {
            const [, id, field] = target.split(":");
            if (root.CTContractVehicles.reveal(id, field)) return;
        }

        const element = $(target) || $("contractVehicles");
        if (!element) return;

        element.scrollIntoView({ behavior: "smooth", block: "center" });

        const focusable = element.matches("input, select, textarea, button")
            ? element
            : element.querySelector("input, select, textarea, button");
        focusable?.focus({ preventScroll: true });

        element.classList.remove("is-target");
        void element.offsetWidth;
        element.classList.add("is-target");
    }

    /* ------------------------------------------------------------
       DESENHO
       ------------------------------------------------------------ */

    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    function countText(errors, warnings) {
        const parts = [];
        if (errors) parts.push(plural(errors, "erro", "erros"));
        if (warnings) parts.push(plural(warnings, "aviso", "avisos"));
        return parts.join(" · ");
    }

    function renderBadges(issues) {
        $("contractsPanel")?.querySelectorAll("[data-section]").forEach(section => {
            const badge = section.querySelector(":scope > h2 .section-badge");
            if (!badge) return;

            const key = section.dataset.section;
            if (!SECTION_LABELS[key]) { badge.hidden = true; return; }

            const mine = issues.filter(issue => sectionOf(issue.target) === section);
            const errors = mine.filter(issue => issue.level === "error").length;
            const warnings = mine.length - errors;

            badge.hidden = false;
            badge.dataset.state = errors ? "error" : warnings ? "warning" : "ok";
            badge.textContent = errors || warnings ? countText(errors, warnings) : "✓";
            badge.title = errors || warnings
                ? `${SECTION_LABELS[key]}: ${countText(errors, warnings)}`
                : `${SECTION_LABELS[key]}: completo`;
        });
    }

    function renderIssues(issues) {
        const toggle = $("contractIssuesToggle");
        const list = $("contractIssueList");
        if (!toggle || !list) return;

        const errors = issues.filter(issue => issue.level === "error").length;
        const warnings = issues.length - errors;

        toggle.dataset.state = errors ? "error" : warnings ? "warning" : "ok";
        toggle.textContent = issues.length
            ? `${countText(errors, warnings)} por rever`
            : "✓ Pronto a gerar";
        toggle.disabled = !issues.length;

        if (!issues.length) {
            list.hidden = true;
            toggle.setAttribute("aria-expanded", "false");
        }

        list.replaceChildren(...issues.map(issue => {
            const item = document.createElement("li");
            item.dataset.level = issue.level;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "issue-item";
            button.textContent = issue.message;
            button.title = issue.target ? "Ir para o campo" : "";
            button.disabled = !issue.target;
            button.addEventListener("click", () => reveal(issue.target));

            item.appendChild(button);
            return item;
        }));
    }

    function renderSummary(values) {
        const host = $("contractSummary");
        if (!host) return;

        const rows = values ? describe(values) : [];

        host.replaceChildren(...rows.flatMap(([label, value, options = {}]) => {
            const term = document.createElement("dt");
            term.textContent = label;

            const detail = document.createElement("dd");
            detail.textContent = value || "—";
            if (options.multiline) detail.classList.add("is-multiline");
            if (!value) detail.classList.add("is-empty");

            return [term, detail];
        }));
    }

    /* ------------------------------------------------------------
       VERIFICAÇÃO
       ------------------------------------------------------------ */

    async function run() {
        try {
            const values = await buildValues();
            if (!values) return;

            const result = check(values);
            last = { ...result, values };

            renderBadges(result.issues);
            renderIssues(result.issues);
            renderSummary(values);
        } catch (error) {
            console.error("[Cartrack Contratos] Erro na revisão do contrato:", error);
        }
    }

    /** Agenda uma nova verificação (várias alterações seguidas = uma só). */
    function schedule(delay = 300) {
        clearTimeout(timer);
        timer = setTimeout(() => { running = running.then(run); }, delay);
    }

    /** Verifica já (ex.: antes de mostrar a lista). */
    function now() {
        clearTimeout(timer);
        running = running.then(run);
        return running;
    }

    function init(options = {}) {
        buildValues = options.buildValues || buildValues;
        check = options.check || check;
        describe = options.describe || describe;

        enhanceSections();

        const toggle = $("contractIssuesToggle");
        const list = $("contractIssueList");

        toggle?.addEventListener("click", () => {
            const open = list.hidden;
            list.hidden = !open;
            toggle.setAttribute("aria-expanded", String(open));
        });

        // Qualquer alteração nos campos do painel volta a verificar.
        $("contractsPanel")?.addEventListener("input", () => schedule());
        $("contractsPanel")?.addEventListener("change", () => schedule());
    }

    root.CTContractReview = {
        init,
        schedule,
        now,
        reveal,
        last: () => last
    };

})(globalThis);
