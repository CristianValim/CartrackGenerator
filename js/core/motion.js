// List movement for the views that redraw all their rows at once (services,
// vehicles, emergency contacts, history). The CSS side is assets/css/motion.css.
//
// Each row carries element.ctKey (the object or id it stands for). list() notes
// where the rows were, lets the caller redraw, then slides the ones that stayed
// from the old place to the new one and fades in the new ones. It only runs on
// top of the finished DOM: nothing waits for it.

(function (root) {
    "use strict";

    const EASE_OUT = "cubic-bezier(.16, 1, .3, 1)";

    const calm = () => Boolean(root.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

    const rows = host => [...host.children].filter(row => row.ctKey !== undefined);

    // Relative to the list, so scrolling between the two readings doesn't count.
    const topIn = (host, row) => row.getBoundingClientRect().top - host.getBoundingClientRect().top;

    // New content in place: a short fade from a still readable opacity.
    function fade(element, from = .4) {
        element?.animate?.([{ opacity: from }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
    }

    // lead: key of the row the user moved; it passes on top and keeps an orange
    // outline for a moment, so it can be followed.
    function list(host, draw, { lead } = {}) {
        const old = host.getClientRects().length ? rows(host) : [];
        const before = new Map(old.map(row => [row.ctKey, topIn(host, row)]));
        const oldOrder = old.map(row => row.ctKey);

        draw();

        const now = rows(host);

        // Same rows in the same order (a field was edited, a card collapsed):
        // nothing moved places. No row in common: it's another list.
        const unchanged = now.length === oldOrder.length && now.every((row, i) => row.ctKey === oldOrder[i]);
        if (unchanged || !now.some(row => before.has(row.ctKey))) return;

        const still = calm();

        now.forEach(row => {
            if (!row.animate) return;

            if (!before.has(row.ctKey)) {
                row.animate(
                    [{ opacity: 0, transform: still ? "none" : "translateY(-6px)" }, { opacity: 1, transform: "none" }],
                    { duration: 220, easing: EASE_OUT }
                );
                return;
            }

            const delta = before.get(row.ctKey) - topIn(host, row);

            if (!still && Math.abs(delta) >= 1) {
                const isLead = row.ctKey === lead;
                // z-index only while it moves.
                row.animate(
                    [
                        { transform: `translateY(${delta}px)`, position: "relative", zIndex: isLead ? 2 : 1 },
                        { transform: "none", position: "relative", zIndex: isLead ? 2 : 1 }
                    ],
                    { duration: 260, easing: EASE_OUT }
                );
            }

            if (row.ctKey === lead) {
                row.animate(
                    [
                        { boxShadow: "0 0 0 2px var(--ct-orange)", offset: 0 },
                        { boxShadow: "0 0 0 2px var(--ct-orange)", offset: .5 },
                        { boxShadow: "0 0 0 2px transparent", offset: 1 }
                    ],
                    { duration: 700, easing: "ease-out" }
                );
            }
        });
    }

    root.CTMotion = { list, fade };

})(globalThis);
