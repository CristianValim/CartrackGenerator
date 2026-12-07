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

    root.CTDialog = { confirm };

})(globalThis);
