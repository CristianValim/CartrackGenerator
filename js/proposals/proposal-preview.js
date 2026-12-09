// Proposal preview page (preview.html). Builds the same Word document as the
// side panel and turns it into rough HTML. Re-renders whenever the saved
// proposal changes in chrome.storage, i.e. while editing in the panel.

(function () {
"use strict";

    const { $ } = CTUtils;

    const { W, kids, cellsOf, rowsOf, isTxbx } = CTDoc;

    // Escape before inserting document text into the page.
    const esc = s =>
        String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

    const wval = (el, name) => {
        const e = el && kids(el, name)[0];

        return e
            ? (e.getAttributeNS(W, "val") ?? e.getAttribute("w:val"))
            : undefined;
    };

    const on = (rPr, name) => {
        if (!rPr) return false;

        const e = kids(rPr, name)[0];
        if (!e) return false;

        const v = e.getAttributeNS(W, "val") ?? e.getAttribute("w:val");

        return v !== "0" && v !== "false";
    };

    // Runs of a Word paragraph -> HTML, keeping bold, italic and white text.
    function runsHtml(p) {
        return [...p.getElementsByTagNameNS(W, "r")]
            .filter(r => !isTxbx(r))
            .map(r => {
                const t = [...r.children]
                    .map(c =>
                        c.localName === "t"
                            ? c.textContent
                            : c.localName === "tab"
                                ? "\u00A0\u00A0"
                                : ""
                    )
                    .join("");

                if (!t) return "";

                const rPr = kids(r, "rPr")[0];
                let h = esc(t);

                if (on(rPr, "b")) {
                    h = "<b>" + h + "</b>";
                }

                if (on(rPr, "i")) {
                    h = "<i>" + h + "</i>";
                }

                const col = wval(rPr, "color");

                if (col && col !== "auto" && col.toUpperCase() === "FFFFFF") {
                    h = '<span style="color:#fff">' + h + "</span>";
                }

                return h;
            })
            .join("");
    }

    const isList = p => !!kids(kids(p, "pPr")[0] || p, "numPr").length;

    const styleOf = p => wval(kids(p, "pPr")[0], "pStyle");

    function cellHtml(c) {
        return kids(c, "p")
            .map(p => {
                const h = runsHtml(p);

                if (!h.trim()) return "";

                return isList(p)
                    ? '<div class="li">• ' + h + "</div>"
                    : "<div>" + h + "</div>";
            })
            .join("") || "&nbsp;";
    }

    // Word table -> HTML table, keeping widths, merged cells, alignment and colours.
    function tableHtml(tbl) {
        const rows = rowsOf(tbl);

        const grid = rows.map(r =>
            cellsOf(r).map(c => {
                const tcPr = kids(c, "tcPr")[0];
                const vm = tcPr && kids(tcPr, "vMerge")[0];

                return {
                    c,
                    tcPr,
                    span: +(wval(tcPr, "gridSpan") || 1),

                    // vertical merges
                    vm: vm
                        ? (
                            (vm.getAttributeNS(W, "val") ??
                                vm.getAttribute("w:val")) === "restart"
                                ? "restart"
                                : "cont"
                        )
                        : null
                };
            })
        );

        const widths = (
            kids(tbl, "tblGrid")[0]
                ? kids(kids(tbl, "tblGrid")[0], "gridCol")
                : []
        ).map(g =>
            +(g.getAttributeNS(W, "w") || g.getAttribute("w:w") || 0)
        );

        const total = widths.reduce((a, b) => a + b, 0);

        const cols = total
            ? "<colgroup>" +
                widths.map(w =>
                    '<col style="width:' + (w / total * 100).toFixed(1) + '%">'
                ).join("") +
                "</colgroup>"
            : "";

        const body = rows.map((r, ri) => {
            let tds = "";

            grid[ri].forEach((cell, ci) => {
                // continuation of a vertical merge
                if (cell.vm === "cont") return;

                let rs = 1;

                if (cell.vm === "restart") {
                    for (
                        let j = ri + 1;
                        j < grid.length && grid[j][ci] && grid[j][ci].vm === "cont";
                        j++
                    ) {
                        rs++;
                    }
                }

                const shd = cell.tcPr && kids(cell.tcPr, "shd")[0];

                const fill = shd && (
                    shd.getAttributeNS(W, "fill") ||
                    shd.getAttribute("w:fill")
                );

                const p = kids(cell.c, "p")[0];
                const pPr = p && kids(p, "pPr")[0];

                const centered = !!pPr && wval(pPr, "jc") === "center";
                const va = wval(cell.tcPr, "vAlign") === "center";

                tds += "<td" +
                    (cell.span > 1 ? ' colspan="' + cell.span + '"' : "") +
                    (rs > 1 ? ' rowspan="' + rs + '"' : "") +
                    ' class="' +
                        (centered ? "c " : "") +
                        (va || ri === 0 ? "m" : "") +
                    '"' +
                    (
                        fill && fill !== "auto"
                            ? ' style="background:#' + fill + '"'
                            : ""
                    ) +
                    ">" +
                    cellHtml(cell.c) +
                    "</td>";
            });

            return "<tr>" + tds + "</tr>";
        }).join("");

        return "<table>" + cols + body + "</table>";
    }

    // Document body -> HTML (headings, lists, notes).
    function bodyHtml(doc) {
        const body = doc.getElementsByTagNameNS(W, "body")[0];

        let out = "";
        let inList = false;

        const closeList = () => {
            if (inList) {
                out += "</ul>";
                inList = false;
            }
        };

        kids(body).forEach(el => {

            if (el.localName === "tbl") {
                closeList();
                out += tableHtml(el);
                return;
            }

            if (el.localName !== "p") return;

            const h = runsHtml(el);

            if (!h.trim()) return;

            if (isList(el)) {
                if (!inList) {
                    out += "<ul>";
                    inList = true;
                }

                out += "<li>" + h + "</li>";
                return;
            }

            closeList();

            out += (
                styleOf(el) === "Subtituloslaranja" ||
                styleOf(el) === "Ttulo1"
            )
                ? "<h2>" + h + "</h2>"
                : (
                    styleOf(el) === "Ttulo2"
                        ? "<h3>" + h + "</h3>"
                        : (
                            styleOf(el) === "ExternalNote"
                                ? '<p class="external-note">' + h + "</p>"
                                : (
                                    /^\\s*<i>.*Nota/.test(h) ||
                                    /^<b>\\*?<i>/.test(h) ||
                                    /^<i><b>\\*Nota/.test(h)
                                )
                                    ? '<p class="note-i">' + h + "</p>"
                                    : "<p>" + h + "</p>"
                        )
                );
        });

        closeList();

        return out;
    }

    function coverHtml(st) {
        const en = st.language === "en";
        const label = k => (en && root.CTI18n && root.CTI18n.translateText(k)) || k;
        return (
            '<section class="sheet cover">' +
                "<h1>CARTRACK</h1>" +
                '<div class="tag">' + (en ? "SERVICES PROPOSAL" : "PROPOSTA DE SERVIÇOS") + '</div>' +
                "<dl>" +
                    CT.coverFields(st)
                        .map(([k, v]) =>
                            "<dt>" + esc(label(k)) + "</dt><dd>" + esc(v) + "</dd>"
                        )
                        .join("") +
                "</dl>" +
            "</section>"
        );
    }

    // One render at a time; a change during a render queues another one.
    let busy = false;

    let again = false;

    async function render() {

        if (busy) {
            again = true;
            return;
        }

        busy = true;

        try {
            const saved = await CTStorage.get(CTStore.KEYS);

            const { userProfile } = await CTStorage.get(CTStorage.KEYS.USER_PROFILE);

            // placeholders on, so empty fields show "[Nome da empresa]" etc.
            const st = CTStore.toState(saved, { placeholders: true });

            st.userProfile = userProfile || {};

            $("tplName").textContent = "— " + CT.TEMPLATES[st.template].label;

            const errs = CT.validate(st);

            $("warn").hidden = !errs.length;
            $("warn").textContent = errs.join(" ");

            const { doc } = await CTDoc.renderDocument(st);

            $("out").innerHTML =
                coverHtml(st) +
                '<section class="sheet">' +
                    bodyHtml(doc) +
                "</section>";

            $("live").textContent =
                "Atualizado às " +
                new Date().toLocaleTimeString("pt-PT", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit"
                }) +
                " · atualiza sozinho quando editas no painel";

        } catch (e) {

            $("live").textContent = "Erro: " + e.message;
            console.error(e);

        } finally {

            busy = false;

            // Something changed while rendering: render again with the latest data.
            if (again) {
                again = false;
                render();
            }
        }
    }

    let t;

    // Re-render 200 ms after the stored data changes.
    CTStorage.onChanged(() => {
        clearTimeout(t);
        t = setTimeout(render, 200);
    });

    // Theme follows the system and the panel toggle.
    globalThis.CTTheme?.init();

    render();

})();
