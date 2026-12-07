/*
 * Live review while the contract is being filled in:
 *  - each [data-section] gets a "✓ / 1 aviso / 2 erros" badge and a
 *    collapse toggle;
 *  - the sticky action bar shows the pending count and opens the list
 *    (each item jumps to its field, section or vehicle);
 *  - the "Resumo do contrato" shows what goes into the PDF.
 * Uses the same check as "Gerar contrato" (CTContractValidation.checkContract),
 * debounced through schedule().
 */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    let buildValues = async () => null;
    let check = () => ({ errors: [], warnings: [], issues: [] });
    let describe = () => [];

    let timer = null;
    let running = Promise.resolve();
    let last = { issues: [] };

    // Until the first "Gerar" the pending items are just "Faltam N campos" in a
    // neutral tone; after a try they show as errors.
    let attempted = false;

    const SECTION_LABELS = {
        client: "Dados do cliente",
        conditions: "Condições",
        vehicles: "Viaturas"
    };

    // Collapsible sections

    function setCollapsed(section, collapsed) {
        section.dataset.collapsed = String(collapsed);
        const toggle = section.querySelector(":scope > h2 .section-toggle");
        toggle?.setAttribute("aria-expanded", String(!collapsed));
    }

    // Turns each section h2 into a collapse button with a badge.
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
            // Keep the template-dependent texts (data-text-*) on the h2 itself.
            title.append(...heading.childNodes);

            toggle.append(chevron, title);

            const badge = document.createElement("span");
            badge.className = "section-badge";
            badge.hidden = true;
            // Not part of the heading text for screen readers: it describes the toggle.
            badge.id = `${body.id}-badge`;
            badge.setAttribute("aria-hidden", "true");
            toggle.setAttribute("aria-describedby", badge.id);

            heading.replaceChildren(toggle, badge);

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

    // "vehicle:…" targets live in the vehicles section.
    function sectionOf(target) {
        if (!target) return null;
        if (target.startsWith("vehicle:")) return $("contractVehicles")?.closest("[data-section]") || null;
        return $(target)?.closest("[data-section]") || null;
    }

    // Jump to a pending item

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

        const calm = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        element.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });

        const focusable = element.matches("input, select, textarea, button")
            ? element
            : element.querySelector("input, select, textarea, button");
        focusable?.focus({ preventScroll: true });

        element.classList.remove("is-target");
        void element.offsetWidth;
        element.classList.add("is-target");
    }

    // Rendering

    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    // Before the first try: "Faltam 6 campos" (· 4 avisos).
    function pendingText(errors, warnings) {
        const parts = [errors === 1 ? "Falta 1 campo" : `Faltam ${errors} campos`];
        if (warnings) parts.push(plural(warnings, "aviso", "avisos"));
        return parts.join(" · ");
    }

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
            const pending = errors && !attempted;
            badge.dataset.state = pending ? "pending" : errors ? "error" : warnings ? "warning" : "ok";
            // Same words before and after a try ("faltam N"); only the colour changes.
            badge.textContent = errors
                ? (errors === 1 ? "falta 1" : `faltam ${errors}`) + (warnings ? ` · ${plural(warnings, "aviso", "avisos")}` : "")
                : warnings ? plural(warnings, "aviso", "avisos") : "✓";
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

        const pending = errors && !attempted;
        toggle.dataset.state = pending ? "pending" : errors ? "error" : warnings ? "warning" : "ok";
        toggle.textContent = !issues.length
            ? "✓ Pronto a gerar"
            : errors
                ? pendingText(errors, warnings)
                : `${plural(warnings, "aviso", "avisos")} por rever`;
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

        renderFieldErrors(issues);
    }

    // After the first "Gerar": each field with an error shows the message
    // under it (not only the red outline); the rest are cleared.
    let markedFields = [];

    function fieldFor(target) {
        if (!target) return null;
        if (target.startsWith("vehicle:")) {
            const [, id, field] = target.split(":");
            return document.querySelector(`[data-vehicle-id="${CSS.escape(id)}"] [data-field="${CSS.escape(field)}"]`);
        }
        return $(target);
    }

    function renderFieldErrors(issues) {
        if (!root.CTFieldError) return;

        const next = attempted
            ? issues
                .filter(issue => issue.level === "error")
                .map(issue => [fieldFor(issue.target), issue.message])
                .filter(([field]) => field && field.matches("input, select, textarea"))
            : [];

        const keep = new Set(next.map(([field]) => field));
        markedFields.forEach(field => { if (!keep.has(field)) root.CTFieldError.clear(field); });

        // First message wins when one field has several.
        const seen = new Set();
        next.forEach(([field, message]) => {
            if (seen.has(field)) return;
            seen.add(field);
            root.CTFieldError.set(field, message);
        });

        markedFields = [...seen];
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

    // Checking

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
            console.error("[Cartrack Contracts] Contract review failed:", error);
        }
    }

    // Debounced: a burst of changes runs one check.
    function schedule(delay = 300) {
        clearTimeout(timer);
        timer = setTimeout(() => { running = running.then(run); }, delay);
    }

    // Check right away (e.g. before opening the list).
    function now() {
        clearTimeout(timer);
        running = running.then(run);
        return running;
    }

    // "Gerar" was pressed: from now on missing fields show as errors.
    function markAttempted() {
        if (attempted) return;
        attempted = true;
        renderBadges(last.issues || []);
        renderIssues(last.issues || []);
    }

    // Cleared or another contract opened: back to "Faltam N campos".
    function resetAttempted() {
        attempted = false;
        renderBadges(last.issues || []);
        renderIssues(last.issues || []);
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

        // Any change in the panel triggers a new check.
        $("contractsPanel")?.addEventListener("input", () => schedule());
        $("contractsPanel")?.addEventListener("change", () => schedule());
    }

    root.CTContractReview = {
        init,
        schedule,
        now,
        reveal,
        markAttempted,
        resetAttempted,
        last: () => last
    };

})(globalThis);
