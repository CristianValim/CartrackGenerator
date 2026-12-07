// Confirmation dialog using our own modal (#ctConfirmModal at the bottom of
// sidepanel.html) instead of window.confirm().

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    /**
     * Resolves true on confirm, false on cancel / Escape / backdrop click.
     * options: { title, message, confirmLabel, cancelLabel, danger }
     * danger: true for actions that lose data (red button and icon).
     */
    function confirm({ title, message, confirmLabel = "Confirmar", cancelLabel = "Cancelar", danger = false }) {
        const modal = $("ctConfirmModal");
        const confirmButton = $("ctConfirmOk");
        const cancelButton = $("ctConfirmCancel");

        // Modal markup missing: fall back to the native confirm.
        if (!modal || !confirmButton || !cancelButton) {
            return Promise.resolve(root.confirm(`${title}\n\n${message}`));
        }

        $("ctConfirmTitle").textContent = title;
        $("ctConfirmText").textContent = message;
        confirmButton.textContent = confirmLabel;
        cancelButton.textContent = cancelLabel;
        modal.dataset.tone = danger ? "danger" : "default";

        const previousFocus = document.activeElement;

        return new Promise(resolve => {
            function close(result) {
                modal.hidden = true;
                syncModals();
                confirmButton.removeEventListener("click", onConfirm);
                cancelButton.removeEventListener("click", onCancel);
                modal.removeEventListener("click", onBackdrop);
                document.removeEventListener("keydown", onKey);
                previousFocus?.focus?.();
                resolve(result);
            }

            const onConfirm = () => close(true);
            const onCancel = () => close(false);
            const onBackdrop = event => { if (event.target === modal) close(false); };
            const onKey = event => { if (event.key === "Escape") close(false); };

            confirmButton.addEventListener("click", onConfirm);
            cancelButton.addEventListener("click", onCancel);
            modal.addEventListener("click", onBackdrop);
            document.addEventListener("keydown", onKey);

            modal.hidden = false;
            cancelButton.focus();
        });
    }

    // Keyboard and screen readers stay inside an open window (send sheet,
    // confirmation): the header and the panel behind become inert while any
    // .ct-modal-backdrop is showing. The toast (Desfazer, Reabrir) lives
    // outside them, so it stays reachable.
    //
    // syncModals() is also called right after hiding a window, so focus can
    // go back to the panel at once (the observer only runs a moment later).
    function syncModals() {
        const open = [...document.querySelectorAll(".ct-modal-backdrop")].some(backdrop => !backdrop.hidden);
        document.querySelectorAll("body > header, body > main").forEach(element => { element.inert = open; });
    }

    function watchModals() {
        const backdrops = [...document.querySelectorAll(".ct-modal-backdrop")];
        const sync = syncModals;

        const observer = new MutationObserver(sync);
        backdrops.forEach(backdrop => observer.observe(backdrop, { attributes: true, attributeFilter: ["hidden"] }));
        sync();

        // Tab at the last control goes back to the first one of the window on
        // top (and the other way round), instead of leaving it.
        document.addEventListener("keydown", event => {
            if (event.key !== "Tab") return;

            const top = backdrops.filter(backdrop => !backdrop.hidden).pop();
            if (!top) return;

            const focusables = [...top.querySelectorAll("button, input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])")]
                .filter(element => !element.disabled && element.getClientRects().length);
            if (!focusables.length) return;

            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            const inside = top.contains(document.activeElement);

            if (!inside || (event.shiftKey && document.activeElement === first)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
    }

    // Scripts load at the end of <body>, so the windows are already there.
    watchModals();

    root.CTDialog = { confirm, syncModals };

})(globalThis);
