// Small shared interface behaviours, wired once on start:
//  - line icons ([data-icon], js/core/icons.js);
//  - help texts: a short sentence plus an "ⓘ" button that shows the rest
//    (.help-toggle with aria-controls -> .help-more);
//  - "Mais" menus in the action bars (.action-menu): open/close, keyboard,
//    closes on an outside click, Escape or after picking an item;
//  - action bar status on one line; a click shows the whole message.

(function (root) {
    "use strict";

    // Help texts

    function initHelp() {
        document.addEventListener("click", event => {
            const toggle = event.target.closest?.(".help-toggle");
            if (!toggle) return;

            const more = document.getElementById(toggle.getAttribute("aria-controls"));
            if (!more) return;

            const open = more.hidden;
            more.hidden = !open;
            toggle.setAttribute("aria-expanded", String(open));
            toggle.title = open ? "Esconder informação" : "Mais informação";
        });
    }

    // "Mais" menus

    function initMenus() {
        const menus = [...document.querySelectorAll(".action-menu")];

        const parts = menu => ({
            toggle: menu.querySelector(".action-menu-toggle"),
            list: menu.querySelector(".action-menu-list")
        });

        const items = list => [...list.querySelectorAll(".action-menu-item")]
            .filter(item => !item.disabled && !item.hidden);

        function close(menu, { focusToggle = false } = {}) {
            const { toggle, list } = parts(menu);
            if (!list || list.hidden) return;
            list.hidden = true;
            toggle.setAttribute("aria-expanded", "false");
            if (focusToggle) toggle.focus();
        }

        function open(menu, { focusLast = false } = {}) {
            menus.filter(other => other !== menu).forEach(other => close(other));
            const { toggle, list } = parts(menu);
            list.hidden = false;
            toggle.setAttribute("aria-expanded", "true");
            const available = items(list);
            (focusLast ? available[available.length - 1] : available[0])?.focus();
        }

        menus.forEach(menu => {
            const { toggle, list } = parts(menu);
            if (!toggle || !list) return;

            toggle.addEventListener("click", () => (list.hidden ? open(menu) : close(menu)));

            toggle.addEventListener("keydown", event => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    open(menu, { focusLast: event.key === "ArrowUp" });
                }
            });

            // Picking an item closes the menu; the item's own handler still runs.
            list.addEventListener("click", event => {
                if (event.target.closest(".action-menu-item")) close(menu);
            });

            list.addEventListener("keydown", event => {
                const available = items(list);
                const index = available.indexOf(document.activeElement);

                if (event.key === "Escape") {
                    event.preventDefault();
                    close(menu, { focusToggle: true });
                } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const step = event.key === "ArrowDown" ? 1 : -1;
                    available[(index + step + available.length) % available.length]?.focus();
                } else if (event.key === "Home" || event.key === "End") {
                    event.preventDefault();
                    available[event.key === "Home" ? 0 : available.length - 1]?.focus();
                } else if (event.key === "Tab") {
                    close(menu);
                }
            });
        });

        document.addEventListener("click", event => {
            menus.forEach(menu => { if (!menu.contains(event.target)) close(menu); });
        });

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") menus.forEach(menu => close(menu));
        });
    }

    // One-line status in the action bars

    function initCompactStatus() {
        document.querySelectorAll(".action-bar .status").forEach(status => {
            const refresh = () => {
                // A new message starts collapsed again.
                status.dataset.expanded = "false";
                requestAnimationFrame(() => {
                    // Cut on the right, or a message with several lines.
                    status.dataset.overflow = String(
                        status.scrollWidth > status.clientWidth + 1 ||
                        status.textContent.trim().includes("\n")
                    );
                });
            };

            const flip = () => {
                if (status.dataset.overflow !== "true" && status.dataset.expanded !== "true") return;
                status.dataset.expanded = String(status.dataset.expanded !== "true");
            };

            status.tabIndex = 0;
            status.addEventListener("click", flip);
            status.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); flip(); }
            });

            // A new message fades in, so the result of an action is noticed even
            // when the line was already filled.
            new MutationObserver(() => { root.CTMotion?.fade(status); refresh(); })
                .observe(status, { childList: true, characterData: true, subtree: true });
            refresh();
        });
    }

    // Keyboard shortcuts (only generate or save locally; nothing is ever sent):
    //  Ctrl+Enter  main button of the open view (Gerar documento Word / Gerar PDF final)
    //  Ctrl+S      save the message template being edited (Definições)
    //  /           search the history (Início)

    const SHORTCUTS = {
        primary: { proposals: "generate", contracts: "generateContract" },
        save: { settings: "shareEditSave" },
        search: { dashboard: "historySearch" }
    };

    const visible = element => Boolean(element && !element.disabled && element.offsetParent !== null);

    function overlayOpen() {
        return [document.getElementById("ctConfirmModal"), document.getElementById("shareSheet")]
            .some(element => element && !element.hidden);
    }

    function initShortcuts() {
        const hint = (id, keys) => {
            const element = document.getElementById(id);
            if (!element) return;
            element.title = element.title ? `${element.title} (${keys})` : keys;
            element.setAttribute("aria-keyshortcuts", keys.replace(/\s/g, ""));
        };
        Object.values(SHORTCUTS.primary).forEach(id => hint(id, "Ctrl+Enter"));
        hint("shareEditSave", "Ctrl+S");
        const search = document.getElementById("historySearch");
        if (search) search.setAttribute("aria-keyshortcuts", "/");

        document.addEventListener("keydown", event => {
            if (event.defaultPrevented || overlayOpen()) return;
            const view = root.CTNavigation?.current?.();
            const ctrl = event.ctrlKey || event.metaKey;

            if (ctrl && event.key === "Enter") {
                const button = document.getElementById(SHORTCUTS.primary[view]);
                if (!visible(button)) return;
                event.preventDefault();
                button.click();
            } else if (ctrl && (event.key === "s" || event.key === "S")) {
                const button = document.getElementById(SHORTCUTS.save[view]);
                if (!visible(button)) return;
                event.preventDefault();
                button.click();
            } else if (event.key === "/" && !ctrl && !event.altKey) {
                const target = event.target;
                if (target.closest?.("input, textarea, select, [contenteditable]")) return;
                const field = document.getElementById(SHORTCUTS.search[view]);
                if (!visible(field)) return;
                event.preventDefault();
                field.focus();
            }
        });
    }

    function init() {
        root.CTIcons?.apply();
        initHelp();
        initMenus();
        initCompactStatus();
        initShortcuts();
    }

    root.CTUI = { init };

    // Scripts load at the end of <body>, so the markup is already there.
    init();

})(globalThis);
