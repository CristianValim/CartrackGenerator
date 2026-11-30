/* ============================================================
   CARTRACK — CORE / JANELA DE CONFIRMAÇÃO

   Usa o modal interno da extensão (identidade Cartrack) em vez
   do confirm() nativo do Chrome. O HTML do modal está no fim
   do sidepanel.html (#ctConfirmModal); título, texto e botão
   são definidos em cada chamada.

   Global exposto: CTDialog
   ============================================================ */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;

    /**
     * Mostra o modal e resolve com true (confirmar) ou false
     * (cancelar, Escape ou clique fora da caixa).
     *
     * options: { title, message, confirmLabel, cancelLabel }
     */
    function confirm({ title, message, confirmLabel = "Confirmar", cancelLabel = "Cancelar" }) {
        const modal = $("ctConfirmModal");
        const confirmButton = $("ctConfirmOk");
        const cancelButton = $("ctConfirmCancel");

        // Sem o HTML do modal, recorre à confirmação nativa.
        if (!modal || !confirmButton || !cancelButton) {
            return Promise.resolve(root.confirm(`${title}\n\n${message}`));
        }

        $("ctConfirmTitle").textContent = title;
        $("ctConfirmText").textContent = message;
        confirmButton.textContent = confirmLabel;
        cancelButton.textContent = cancelLabel;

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
