/* ============================================================
   CARTRACK — CORE / AVISO TEMPORÁRIO COM "DESFAZER"

   Mensagem curta no fundo do painel, com uma ação opcional
   (ex.: "Viatura removida · Desfazer"). Usada em vez de pedir
   confirmação para remoções simples: a ação é imediata e pode
   ser anulada durante alguns segundos.

   Só existe um aviso de cada vez: um novo substitui o anterior
   (e o anterior deixa de poder ser desfeito).

   Depende de: nada (cria o seu próprio elemento)
   Global exposto: CTToast
   ============================================================ */

(function (root) {
    "use strict";

    let element = null;
    let timer = null;

    function host() {
        if (element) return element;

        element = document.createElement("div");
        element.id = "ctToast";
        element.className = "ct-toast";
        element.setAttribute("role", "status");
        element.setAttribute("aria-live", "polite");
        element.hidden = true;
        document.body.appendChild(element);

        return element;
    }

    function hide() {
        clearTimeout(timer);
        if (element) element.hidden = true;
    }

    /**
     * show({ message, actionLabel, onAction, duration })
     * actionLabel/onAction: botão opcional (ex.: "Desfazer").
     */
    function show({ message, actionLabel = "", onAction = null, duration = 7000 }) {
        const toast = host();
        clearTimeout(timer);

        const text = document.createElement("span");
        text.className = "ct-toast-text";
        text.textContent = message;

        toast.replaceChildren(text);

        if (actionLabel && onAction) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "ct-toast-action";
            button.textContent = actionLabel;
            button.addEventListener("click", () => {
                hide();
                onAction();
            });
            toast.appendChild(button);
        }

        const close = document.createElement("button");
        close.type = "button";
        close.className = "ct-toast-close";
        close.textContent = "×";
        close.setAttribute("aria-label", "Fechar aviso");
        close.addEventListener("click", hide);
        toast.appendChild(close);

        toast.hidden = false;
        timer = setTimeout(hide, duration);
    }

    /** Remoção com "Desfazer": message + função que repõe o que foi removido. */
    const undoable = (message, undo) => show({ message, actionLabel: "Desfazer", onAction: undo });

    root.CTToast = { show, hide, undoable };

})(globalThis);
