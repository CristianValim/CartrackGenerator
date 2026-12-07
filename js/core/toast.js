// Short message at the bottom of the panel with an optional action, e.g.
// "Viatura removida · Desfazer". Used instead of asking for confirmation on
// simple removals. Only one toast at a time; a new one replaces the old one.
//
// - The countdown pauses while the pointer or the keyboard focus is on the
//   toast, so "Desfazer" can't disappear under the cursor.
// - Screen readers hear it through a live region that is always in the page
//   (a region created or unhidden together with its text is often skipped).
// - It sits above the sticky action bar (or the send sheet's buttons) instead
//   of covering them.

(function (root) {
    "use strict";

    const UNDO_DURATION = 10000;

    let element = null;
    let live = null;
    let timer = null;
    let remaining = 0;
    let startedAt = 0;
    let paused = false;

    // Permanent, visually hidden live region.
    function liveRegion() {
        if (live) return live;

        live = document.createElement("div");
        live.id = "ctToastLive";
        live.className = "sr-only";
        live.setAttribute("role", "status");
        live.setAttribute("aria-live", "polite");
        document.body.appendChild(live);

        return live;
    }

    function announce(message) {
        const region = liveRegion();
        region.textContent = "";
        // A separate change, so the same message twice is still read.
        setTimeout(() => { region.textContent = message; }, 50);
    }

    function host() {
        if (element) return element;

        element = document.createElement("div");
        element.id = "ctToast";
        element.className = "ct-toast";
        element.hidden = true;
        document.body.appendChild(element);

        const pause = () => {
            if (paused || element.hidden) return;
            paused = true;
            clearTimeout(timer);
            remaining = Math.max(1500, remaining - (Date.now() - startedAt));
        };
        const resume = () => {
            if (!paused || element.hidden) return;
            if (element.matches(":hover") || element.contains(document.activeElement)) return;
            paused = false;
            run(remaining);
        };

        element.addEventListener("mouseenter", pause);
        element.addEventListener("focusin", pause);
        element.addEventListener("mouseleave", resume);
        element.addEventListener("focusout", () => setTimeout(resume, 0));

        return element;
    }

    function run(duration) {
        clearTimeout(timer);
        remaining = duration;
        startedAt = Date.now();
        timer = setTimeout(hide, duration);
    }

    // Distance from the bottom of the window to the top of the visible bottom
    // bar (Proposals/Contracts action bar, send sheet buttons).
    function bottomOffset() {
        const viewport = root.innerHeight || document.documentElement.clientHeight;
        let offset = 0;

        document.querySelectorAll(".action-bar, .share-actions").forEach(bar => {
            if (!bar.getClientRects().length) return;
            const rect = bar.getBoundingClientRect();
            // Only bars at the bottom of the window (the send sheet keeps a small margin).
            if (rect.height && rect.bottom >= viewport - 32 && rect.top < viewport) {
                offset = Math.max(offset, viewport - rect.top);
            }
        });

        return offset;
    }

    function hide() {
        clearTimeout(timer);
        paused = false;
        if (element) element.hidden = true;
    }

    // show({ message, actionLabel, onAction, duration }) or show("message")
    function show(options) {
        const { message = "", actionLabel = "", onAction = null, duration = 7000 } =
            typeof options === "string" ? { message: options } : (options || {});
        const toast = host();
        clearTimeout(timer);
        paused = false;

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

        const offset = bottomOffset();
        toast.style.bottom = offset ? `${Math.round(offset + 8)}px` : "";

        toast.hidden = false;
        announce(actionLabel && onAction ? `${message}. ${actionLabel} disponível.` : message);
        run(duration);
    }

    // Removal with undo: message + a function that puts things back.
    const undoable = (message, undo) => show({
        message,
        actionLabel: "Desfazer",
        onAction: undo,
        duration: UNDO_DURATION
    });

    root.CTToast = { show, hide, undoable };

})(globalThis);
