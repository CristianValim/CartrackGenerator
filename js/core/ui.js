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

            new MutationObserver(refresh).observe(status, { childList: true, characterData: true, subtree: true });
            refresh();
        });
    }

    function init() {
        root.CTIcons?.apply();
        initHelp();
        initMenus();
        initCompactStatus();
    }

    root.CTUI = { init };

    // Scripts load at the end of <body>, so the markup is already there.
    init();

})(globalThis);
