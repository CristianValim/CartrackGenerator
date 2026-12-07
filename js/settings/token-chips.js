// Message template editor (Settings): the variable chips insert their token at
// the caret of the last text field used (assunto, email or WhatsApp; email by
// default). Conditions ({?can}…) go at the start of the current line, and the
// "se não tiver" box turns them into {?!can}. The editor sees the change as
// typing (an "input" event), so it is saved like any other edit.

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    const TARGETS = ["shareEditSubject", "shareEditEmail", "shareEditWhatsapp"];
    let lastTarget = "shareEditEmail";

    function insert(field, token, { lineStart = false } = {}) {
        const value = field.value;
        let start = field.selectionStart ?? value.length;
        let end = field.selectionEnd ?? start;

        if (lineStart) {
            start = end = value.lastIndexOf("\n", start - 1) + 1;
        }

        field.focus();
        field.setRangeText(token, start, end, "end");
        field.dispatchEvent(new Event("input", { bubbles: true }));
    }

    function init() {
        const host = $("shareTokens");
        if (!host) return;

        TARGETS.forEach(id => {
            $(id)?.addEventListener("focus", () => { lastTarget = id; });
        });

        // Keep the caret in the text field when a chip is pressed.
        host.addEventListener("mousedown", event => {
            if (event.target.closest(".token-chip")) event.preventDefault();
        });

        host.addEventListener("click", event => {
            const chip = event.target.closest(".token-chip");
            if (!chip) return;

            const field = $(lastTarget);
            if (!field) return;

            let token = chip.dataset.token;
            const condition = chip.hasAttribute("data-line-start");
            if (condition && $("shareTokenNegate")?.checked) token = token.replace("{?", "{?!");

            insert(field, token, { lineStart: condition });
        });
    }

    // Field the chips write to (also used by the template preview).
    root.CTTokenChips = { init, lastTarget: () => lastTarget };

    init();

})(globalThis);
