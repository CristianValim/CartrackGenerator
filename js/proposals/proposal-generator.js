// Word (.docx) proposal generator. Fills the templates in templates/proposals/
// with the proposal state: cover, service table, conditions, greeting and
// signature. Used by the side panel and the preview page.

(function (root) {
    "use strict";

    const CT = root.CT;

    // WordprocessingML namespaces.
    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
    const WPS = "http://schemas.microsoft.com/office/word/2010/wordprocessingShape";
    const XML_NS = "http://www.w3.org/XML/1998/namespace";

    // Font sizes in half-points.
    const COVER_SIZE = "28"; // 14 pt (cover)
    const TABLE_SIZE = "20"; // 10 pt (tables)


    // XML helpers

    const kids = (el, name) =>
        [...el.children].filter(x =>
            x.namespaceURI === W && (!name || x.localName === name)
        );

    // Inside a Word text box?
    const isTxbx = n => {
        while (n) {
            if (n.localName === "txbxContent") return true;
            n = n.parentNode;
        }

        return false;
    };

    // Element text, text boxes excluded.
    function textOf(el) {
        return [...el.getElementsByTagNameNS(W, "t")]
            .filter(t => !isTxbx(t))
            .map(t => t.textContent)
            .join("");
    }

    // Elements that must come after the size properties in rPr (schema order).
    const RPR_AFTER_SZ = [
        "highlight", "u", "effect", "bdr", "shd", "fitText",
        "vertAlign", "rtl", "cs", "em", "lang", "eastAsianLayout",
        "specVanish", "oMath"
    ];

    function ensureRPr(doc, run) {
        let rPr = kids(run, "rPr")[0];

        if (!rPr) {
            rPr = doc.createElementNS(W, "w:rPr");
            run.insertBefore(rPr, run.firstChild);
        }

        return rPr;
    }

    function setSize(doc, rPr, size) {
        let prev = null;

        ["sz", "szCs"].forEach(n => {
            let e = kids(rPr, n)[0];

            if (!e) {
                e = doc.createElementNS(W, "w:" + n);

                const ref = prev
                    ? prev.nextSibling
                    : kids(rPr).find(x =>
                        RPR_AFTER_SZ.includes(x.localName)
                    ) || null;

                rPr.insertBefore(e, ref);
            }

            e.setAttributeNS(W, "w:val", size);
            prev = e;
        });
    }

    function setBold(doc, rPr, on) {
        ["b", "bCs"].forEach(n =>
            kids(rPr, n).forEach(x => rPr.removeChild(x))
        );

        let after = null;

        kids(rPr).forEach(ch => {
            if (ch.localName === "rStyle" || ch.localName === "rFonts") {
                after = ch;
            }
        });

        const ref = after ? after.nextSibling : rPr.firstChild;

        ["b", "bCs"].forEach(n => {
            const e = doc.createElementNS(W, "w:" + n);

            if (!on) {
                e.setAttributeNS(W, "w:val", "0");
            }

            rPr.insertBefore(e, ref);
        });
    }

    function setRunText(doc, run, value) {
        let t = run.getElementsByTagNameNS(W, "t")[0];

        if (!t) {
            t = doc.createElementNS(W, "w:t");
            run.appendChild(t);
        }

        t.textContent = value;
        t.setAttributeNS(XML_NS, "xml:space", "preserve");
    }

    // Writes into the first run that has text and empties the others, so the
    // template formatting is kept.
    function setParaText(doc, p, value, { bold = null, size = null } = {}) {
        const inBox = isTxbx(p);

        const runs = [...p.getElementsByTagNameNS(W, "r")]
            .filter(r => inBox || !isTxbx(r));

        let run = runs.find(r =>
            r.getElementsByTagNameNS(W, "t").length
        ) || runs[0];

        if (!run) {
            run = doc.createElementNS(W, "w:r");
            p.appendChild(run);

            const mark = kids(kids(p, "pPr")[0] || p, "rPr")[0];

            if (mark) {
                run.appendChild(mark.cloneNode(true));
            }
        }

        const rPr = ensureRPr(doc, run);

        if (size) setSize(doc, rPr, size);
        if (bold !== null) setBold(doc, rPr, bold);

        setRunText(doc, run, value);

        runs
            .filter(r => r !== run)
            .forEach(r =>
                [...r.getElementsByTagNameNS(W, "t")]
                    .forEach(x => x.textContent = "")
            );
    }

    // options: bold, font size, alignment.
    function setCellText(doc, cell, value, bold = null, size = TABLE_SIZE, align = null) {
        let p = kids(cell, "p")[0];

        if (!p) {
            p = doc.createElementNS(W, "w:p");
            cell.appendChild(p);
        }

        setParaText(doc, p, value, { bold, size });

        if (align) {
            let pPr = kids(p, "pPr")[0];

            if (!pPr) {
                pPr = doc.createElementNS(W, "w:pPr");
                p.insertBefore(pPr, p.firstChild);
            }

            kids(pPr, "jc").forEach(x => pPr.removeChild(x));

            const jc = doc.createElementNS(W, "w:jc");
            jc.setAttributeNS(W, "w:val", align);

            // jc has to follow the schema element order.
            pPr.insertBefore(
                jc,
                kids(pPr).find(x =>
                    [
                        "textDirection", "textAlignment", "textboxTightWrap",
                        "outlineLvl", "divId", "cnfStyle", "rPr",
                        "sectPr", "pPrChange"
                    ].includes(x.localName)
                ) || null
            );
        }
    }


    // Cover

    function setShapeText(doc, shapeName, value, bold = false, size = COVER_SIZE) {
        const shape = [...doc.getElementsByTagNameNS(WP, "docPr")]
            .find(x => x.getAttribute("name") === shapeName);

        if (!shape) {
            throw new Error("Campo não encontrado: " + shapeName);
        }

        // anchor or inline element of the box
        let node = shape;

        while (
            node &&
            node.localName !== "anchor" &&
            node.localName !== "inline"
        ) {
            node = node.parentNode;
        }

        const content = node
            ?.getElementsByTagNameNS(WPS, "txbx")[0]
            ?.getElementsByTagNameNS(W, "txbxContent")[0];

        const p = content?.getElementsByTagNameNS(W, "p")[0];

        if (!p) {
            throw new Error("Não foi possível editar " + shapeName);
        }

        setParaText(doc, p, value, {
            bold: bold ? true : null,
            size
        });
    }

    const shapeAnchor = (doc, name) => {
        const dp = [...doc.getElementsByTagNameNS(WP, "docPr")]
            .find(x => x.getAttribute("name") === name);

        let n = dp;

        while (
            n &&
            n.localName !== "anchor" &&
            n.localName !== "inline"
        ) {
            n = n.parentNode;
        }

        return n;
    };

    function removeShape(doc, name) {
        let n = shapeAnchor(doc, name);

        // The run holding the box, including the VML fallback.
        while (
            n &&
            !(n.namespaceURI === W && n.localName === "r")
        ) {
            n = n.parentNode;
        }

        if (n) {
            n.parentNode.removeChild(n);
        }
    }

    // Long names on the cover

    const EMU_PER_PT = 12700;
    const A = "http://schemas.openxmlformats.org/drawingml/2006/main";

    // Calibri (the templates' body font) advance widths in 1/1000 em. Accented
    // letters use their base letter; anything else counts as 550.
    const CALIBRI_WIDTHS = (() => {
        const table = { " ": 226, "!": 326, "\"": 401, "#": 498, "$": 507, "%": 715, "&": 682, "'": 221,
            "(": 303, ")": 303, "*": 498, "+": 498, ",": 250, "-": 306, ".": 252, "/": 386, ":": 268,
            ";": 268, "?": 463, "@": 894, "º": 350, "ª": 350 };
        const upper = [579, 544, 533, 615, 488, 459, 631, 623, 252, 319, 520, 420, 855, 646, 662, 517, 673, 543, 459, 487, 642, 567, 890, 519, 487, 468];
        const lower = [479, 525, 423, 525, 498, 305, 471, 525, 229, 239, 455, 229, 799, 525, 527, 525, 525, 349, 391, 335, 525, 452, 715, 433, 453, 395];
        for (let i = 0; i < 26; i++) {
            table[String.fromCharCode(65 + i)] = upper[i];
            table[String.fromCharCode(97 + i)] = lower[i];
        }
        for (let d = 0; d < 10; d++) table[String(d)] = 507;
        return table;
    })();

    // Estimated width in points of a line of bold Calibri (bold is ~5% wider).
    function textWidthPt(text, sizePt) {
        const units = [...String(text).normalize("NFD").replace(/[̀-ͯ]/g, "")]
            .reduce((sum, ch) => sum + (CALIBRI_WIDTHS[ch] ?? 550), 0);
        return units / 1000 * sizePt * 1.05;
    }

    // VML fallback (<v:shape style="…">) of a DrawingML text box, if any.
    function vmlShapeOf(anchor) {
        let node = anchor;
        while (node && node.localName !== "AlternateContent") node = node.parentNode;
        if (!node) return null;

        const fallback = [...node.children].find(x => x.localName === "Fallback");
        return fallback
            ? [...fallback.getElementsByTagName("*")].find(x => x.localName === "shape" && x.getAttribute("style")) || null
            : null;
    }

    // Adds points to a VML style property ("height:28.45pt", "margin-top:238.25pt").
    function bumpVmlStyle(shape, property, deltaPt) {
        if (!shape) return;
        const pattern = new RegExp(`(^|;)(${property}:)(-?[\\d.]+)pt`);
        const style = shape.getAttribute("style");
        if (!pattern.test(style)) return;
        shape.setAttribute("style", style.replace(pattern, (_, sep, prop, value) =>
            `${sep}${prop}${Math.round((Number(value) + deltaPt) * 100) / 100}pt`));
    }

    const posV = anchor => anchor
        .getElementsByTagNameNS(WP, "positionV")[0]
        ?.getElementsByTagNameNS(WP, "posOffset")[0] || null;

    // Body paragraph (w:p) an element sits in.
    function parentParagraph(node) {
        let n = node?.parentNode;
        while (n && !(n.namespaceURI === W && n.localName === "p")) n = n.parentNode;
        return n || null;
    }

    // Grows a cover row (the box and the label box at the same height) and moves
    // the cover boxes below it down by the same amount.
    function growCoverRow(doc, anchor, deltaEmu) {
        const top = Number(posV(anchor)?.textContent);
        const paragraph = parentParagraph(anchor);
        const deltaPt = deltaEmu / EMU_PER_PT;

        [...doc.getElementsByTagNameNS(WP, "anchor")].forEach(other => {
            const name = other.getElementsByTagNameNS(WP, "docPr")[0]?.getAttribute("name") || "";
            const offset = posV(other);
            if (!/^Text Box/.test(name) || !offset) return;
            if (paragraph && parentParagraph(other) !== paragraph) return;

            const value = Number(offset.textContent);

            if (value === top) {
                const extent = other.getElementsByTagNameNS(WP, "extent")[0];
                const ext = other.getElementsByTagNameNS(A, "xfrm")[0]?.getElementsByTagNameNS(A, "ext")[0];
                [extent, ext].forEach(el => el?.setAttribute("cy", String(Number(el.getAttribute("cy")) + deltaEmu)));
                bumpVmlStyle(vmlShapeOf(other), "height", deltaPt);
            } else if (value > top) {
                offset.textContent = String(value + deltaEmu);
                bumpVmlStyle(vmlShapeOf(other), "margin-top", deltaPt);
            }
        });
    }

    // Writes a name into a cover box so it is never cut: the font shrinks until
    // the name fits on one line (down to 10 pt); a name that still doesn't fit
    // goes on two lines and the box grows (the boxes below move down).
    // maxSize in half-points (null = the template size).
    function setFittedShapeText(doc, shapeName, value, { bold = false, maxSize = null } = {}) {
        const anchor = shapeAnchor(doc, shapeName);
        const p = anchor
            ?.getElementsByTagNameNS(WPS, "txbx")[0]
            ?.getElementsByTagNameNS(W, "p")[0];

        if (!anchor || !p) {
            setShapeText(doc, shapeName, value, bold, maxSize);
            return;
        }

        const templateSize = Number(p.getElementsByTagNameNS(W, "sz")[0]?.getAttributeNS(W, "val") || 22);
        const max = Number(maxSize || templateSize);

        const extent = anchor.getElementsByTagNameNS(WP, "extent")[0];
        const bodyPr = anchor.getElementsByTagNameNS(WPS, "bodyPr")[0];
        const inset = (key, fallback) => Number(bodyPr?.getAttribute(key) ?? fallback);
        const line = anchor.getElementsByTagNameNS(A, "ln")[0];
        const lineWidth = line && !line.getElementsByTagNameNS(A, "noFill").length
            ? Number(line.getAttribute("w") || 0)
            : 0;

        const width = Number(extent.getAttribute("cx"));
        const height = Number(extent.getAttribute("cy"));
        const usable = (width - inset("lIns", 91440) - inset("rIns", 91440) - lineWidth) / EMU_PER_PT - 4;

        const text = String(value || "");
        const fits = (halfPoints, lines) => textWidthPt(text, halfPoints / 2) <= usable * lines * (lines > 1 ? 0.9 : 1);

        // one line, shrinking down to 10 pt
        for (let size = max; size >= Math.min(max, 20); size--) {
            if (fits(size, 1)) {
                setShapeText(doc, shapeName, text, bold, String(size));
                return;
            }
        }

        // two lines: the largest size that fits (8 to 12 pt), single spacing
        let size = Math.min(max, 24);
        while (size > 16 && !fits(size, 2)) size--;

        setShapeText(doc, shapeName, text, bold, String(size));

        let pPr = kids(p, "pPr")[0];
        if (!pPr) {
            pPr = doc.createElementNS(W, "w:pPr");
            p.insertBefore(pPr, p.firstChild);
        }
        kids(pPr, "spacing").forEach(x => pPr.removeChild(x));
        const spacing = doc.createElementNS(W, "w:spacing");
        spacing.setAttributeNS(W, "w:after", "0");
        spacing.setAttributeNS(W, "w:line", "240");
        spacing.setAttributeNS(W, "w:lineRule", "auto");
        // spacing goes after pStyle/keepNext…/numPr etc. and before ind/jc/rPr
        pPr.insertBefore(spacing, kids(pPr).find(x =>
            ["ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection",
                "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr",
                "sectPr", "pPrChange"].includes(x.localName)) || null);

        const needed = Math.ceil(
            (inset("tIns", 45720) + inset("bIns", 45720) + lineWidth) +
            2 * (size / 2) * 1.22 * EMU_PER_PT + 2 * EMU_PER_PT
        );

        if (needed > height) growCoverRow(doc, anchor, needed - height);
    }

    // Copies one text box's vertical position to another.
    function copyShapeTop(doc, fromName, toName) {
        const a = shapeAnchor(doc, fromName);
        const b = shapeAnchor(doc, toName);

        const va = a
            .getElementsByTagNameNS(WP, "positionV")[0]
            .getElementsByTagNameNS(WP, "posOffset")[0];

        const vb = b
            .getElementsByTagNameNS(WP, "positionV")[0]
            .getElementsByTagNameNS(WP, "posOffset")[0];

        vb.textContent = va.textContent;
    }


    // Body text and signature

    const bodyOf = doc =>
        doc.getElementsByTagNameNS(W, "body")[0];

    function setGreeting(doc, text) {
        const p = kids(bodyOf(doc), "p")
            .find(x => /^\s*Car[oa]\b/i.test(textOf(x)));

        if (!p) {
            throw new Error('Saudação "Caro Sr." não encontrada no modelo.');
        }

        setParaText(doc, p, text);

        // Removes the yellow highlight from the placeholder fields.
        [...p.getElementsByTagNameNS(W, "highlight")]
            .forEach(h => h.parentNode.removeChild(h));
    }

    function setUserSignature(doc, profile) {
        if (!profile) return;

        const paragraphs = kids(bodyOf(doc), "p");

        // paragraph with the GESTOR marker
        for (let i = 0; i < paragraphs.length; i++) {
            const text = textOf(paragraphs[i]).trim();

            if (text === "GESTOR") {
                setParaText(doc, paragraphs[i], profile.name);

                if (paragraphs[i + 1]) {
                    setParaText(
                        doc,
                        paragraphs[i + 1],
                        profile.phone
                    );
                }

                if (paragraphs[i + 2]) {
                    setParaText(
                        doc,
                        paragraphs[i + 2],
                        profile.email
                    );
                }

                return;
            }
        }
    }

    // Cartrack figures (countries, vehicles, clients) from CTCatalog.COMPANY_STATS,
    // so every template says the same. Only the numbers change; the paragraph
    // keeps its first run's formatting (the whole paragraph has one format).
    function setCompanyStats(doc) {
        const stats = root.CTCatalog?.COMPANY_STATS;
        if (!stats) return;

        kids(bodyOf(doc), "p").forEach(p => {
            const text = textOf(p);
            if (!/Está presente em \d+ países/.test(text)) return;

            const next = text
                .replace(/(presente em )\d+( países)/, `$1${stats.countries}$2`)
                .replace(/(sistema ativo em mais de )[\d.]+( viaturas\. Em Portugal)/, `$1${stats.vehiclesWorld}$2`)
                .replace(/(Em Portugal tem o sistema ativo em mais de )[\d.]+( viaturas de mais de )[\d.]+( clientes)/,
                    `$1${stats.vehiclesPortugal}$2${stats.clientsPortugal}$3`);

            if (next !== text) setParaText(doc, p, next);
        });
    }

    // Term and other "N meses" references.
    function setTerm(doc, term) {
        // Vision: "Fidelização: 36 meses | Validade da proposta: 30 dias".
        const fp = kids(bodyOf(doc), "p")
            .find(x => /^\s*Fidelização:/i.test(textOf(x)));

        if (fp) {
            const ts = [...fp.getElementsByTagNameNS(W, "t")];
            let done = false;

            ts.forEach(t => {
                if (!done && /\d+/.test(t.textContent)) {
                    t.textContent = t.textContent.replace(/\d+/, term);
                    done = true;
                }
            });
        }

        // also "mínimo de 36 meses" and similar
        [...doc.getElementsByTagNameNS(W, "t")].forEach(t => {
            if (/mínimo de \d+ meses/.test(t.textContent)) {
                t.textContent = t.textContent.replace(
                    /(mínimo de )\d+( meses)/,
                    "$1" + term + "$2"
                );
            }
        });
    }


    // Fleet template tweaks

    // CN5 (no CAN-BUS row): drop the CAN-BUS section.
    function removeCanSection(doc) {
        const body = bodyOf(doc);
        const list = kids(body);

        const start = list.findIndex(k =>
            k.localName === "p" &&
            /^Funcionalidades principais da liga..o CanBus/i.test(textOf(k).trim())
        );

        const end = list.findIndex((k, i) =>
            i > start &&
            k.localName === "p" &&
            /^Fatura..o e Pagamentos/i.test(textOf(k).trim())
        );

        if (start < 0 || end < 0) {
            throw new Error("Secção CAN-BUS não encontrada no modelo.");
        }

        // empty paragraphs with no drawings and no section break
        const isBlank = k =>
            k.localName === "p" &&
            !textOf(k).trim() &&
            !k.getElementsByTagNameNS(W, "drawing").length &&
            !k.getElementsByTagNameNS(W, "sectPr").length;

        const toRemove = list.slice(start, end);

        // keep the gap before the "Faturação" heading
        if (isBlank(toRemove[toRemove.length - 1])) {
            toRemove.pop();
        }

        // and drop the gap before the section, if any
        if (start > 0 && isBlank(list[start - 1])) {
            toRemove.push(list[start - 1]);
        }

        toRemove.forEach(k => body.removeChild(k));
    }

    // Trackfuel: adds a "Funcionalidades TrackFuel" section right after the
    // "Funcionalidades principais da ligação CanBus (Centralina)" list, cloned
    // from it so the formatting matches. The siren bullet only goes in when the
    // proposal has the siren.
    function addTrackfuelSection(doc, trackfuel) {
        const body = bodyOf(doc);
        const list = kids(body);

        const start = list.findIndex(k =>
            k.localName === "p" &&
            /^Funcionalidades principais da liga..o CanBus/i.test(textOf(k).trim())
        );
        const end = list.findIndex((k, i) =>
            i > start &&
            k.localName === "p" &&
            /^Fatura..o e Pagamentos/i.test(textOf(k).trim())
        );

        if (start < 0 || end < 0) {
            throw new Error("Secção CAN-BUS não encontrada no modelo (necessária para o Trackfuel).");
        }

        const isBullet = k => k.localName === "p" &&
            kids(k, "pPr")[0]?.getElementsByTagNameNS(W, "numPr").length > 0 &&
            textOf(k).trim();

        const section = list.slice(start, end);
        const bullets = section.filter(isBullet);
        const lastBullet = bullets[bullets.length - 1];

        if (!lastBullet) {
            throw new Error("Lista da secção CAN-BUS não encontrada no modelo.");
        }

        const blankBefore = start > 0 && list[start - 1].localName === "p" && !textOf(list[start - 1]).trim()
            ? list[start - 1]
            : null;

        const items = [
            "Monitorização da tampa do depósito: envio de alertas sempre que a tampa do depósito de combustível é aberta;",
            "Recetor: Dispositivo que emparelha à Tampa do depósito para transmissão dos alertas;",
            "Botão de desativação temporária: permite inibir temporariamente os alertas, sempre que necessário;",
            ...(trackfuel?.siren
                ? ["Sirene de segurança: ativação de um alarme sonoro quando a tampa do depósito é aberta numa situação de potencial furto de combustível."]
                : [])
        ];

        const nodes = [];

        // same gap as before the CAN-BUS heading
        if (blankBefore) nodes.push(blankLike(doc, blankBefore));

        const heading = list[start].cloneNode(true);
        setParaText(doc, heading, "Funcionalidades TrackFuel");
        nodes.push(heading);

        items.forEach(text => {
            const p = lastBullet.cloneNode(true);
            setParaText(doc, p, text);
            nodes.push(p);
        });

        let anchor = lastBullet;
        nodes.forEach(node => {
            body.insertBefore(node, anchor.nextSibling);
            anchor = node;
        });
    }

    // Empty paragraph with the template formatting, without copying ids.
    function blankLike(doc, proto) {
        const p = doc.createElementNS(W, "w:p");
        const pPr = kids(proto, "pPr")[0];

        if (pPr) {
            const c = pPr.cloneNode(true);

            [...c.children]
                .filter(x =>
                    x.localName === "sectPr" ||
                    x.localName === "rPr" && false
                )
                .forEach(x => c.removeChild(x));

            p.appendChild(c);
        }

        return p;
    }

    // Blank lines before the base features heading so it starts on the next page.
    function padBeforeBaseHeading(doc, n = 1) {
        const body = bodyOf(doc);
        const list = kids(body);

        const i = list.findIndex(k =>
            k.localName === "p" &&
            /^Funcionalidades principais dos Servi.os Cartrack de Base/i.test(textOf(k).trim())
        );

        if (i < 1) {
            throw new Error("Título das funcionalidades de base não encontrado no modelo.");
        }

        const proto = list[i - 1];

        for (let k = 0; k < n; k++) {
            body.insertBefore(blankLike(doc, proto), list[i]);
        }
    }

    // Keeps the signature block (from the "____" line down to the world map at
    // the end) together: Word moves the whole block to the next page when it
    // doesn't fit, so the signature always ends up on the last page, with the map.
    function keepSignatureWithMap(doc) {
        const list = kids(bodyOf(doc));

        const start = list.findIndex(k =>
            k.localName === "p" &&
            /^_{5,}/.test(textOf(k).trim())
        );

        if (start < 0) {
            throw new Error("Linha de assinatura não encontrada no modelo.");
        }

        let end = list.length - 1;
        while (end > start && !(list[end].localName === "p" &&
            list[end].getElementsByTagNameNS(W, "drawing").length)) end--;

        // the map's paragraph is the last of the chain (no keepNext on it)
        for (let k = start; k < end; k++) {
            const p = list[k];
            if (p.localName !== "p") continue;

            let pPr = kids(p, "pPr")[0];
            if (!pPr) {
                pPr = doc.createElementNS(W, "w:pPr");
                p.insertBefore(pPr, p.firstChild);
            }

            ["keepNext", "keepLines"].forEach(name => {
                if (kids(pPr, name).length) return;

                const el = doc.createElementNS(W, "w:" + name);
                // schema order: pStyle, keepNext, keepLines, pageBreakBefore…
                const after = name === "keepNext"
                    ? kids(pPr, "pStyle")[0]
                    : kids(pPr, "keepNext")[0];

                pPr.insertBefore(el, after ? after.nextSibling : pPr.firstChild);
            });
        }
    }


    // Tables and cells

    const rowsOf = tbl =>
        kids(tbl, "tr");

    const cellsOf = row =>
        kids(row, "tc");

    // Vertical merge and vertical alignment for a cell.
    function setVMerge(doc, cell, mode) {
        let tcPr = kids(cell, "tcPr")[0];

        if (!tcPr) {
            tcPr = doc.createElementNS(W, "w:tcPr");
            cell.insertBefore(tcPr, cell.firstChild);
        }

        kids(tcPr)
            .filter(x =>
                x.localName === "vMerge" ||
                x.localName === "vAlign"
            )
            .forEach(x => tcPr.removeChild(x));

        const vm = doc.createElementNS(W, "w:vMerge");

        if (mode === "restart") {
            vm.setAttributeNS(W, "w:val", "restart");
        }

        let after = null;

        kids(tcPr).forEach(ch => {
            if (["cnfStyle", "tcW", "gridSpan", "hMerge"].includes(ch.localName)) {
                after = ch;
            }
        });

        tcPr.insertBefore(
            vm,
            after ? after.nextSibling : tcPr.firstChild
        );

        const va = doc.createElementNS(W, "w:vAlign");
        va.setAttributeNS(W, "w:val", "center");

        tcPr.insertBefore(
            va,
            kids(tcPr, "hideMark")[0] || null
        );
    }

    const price = v =>
        CT.forDoc(CT.fmtPrice(v));

    // Note right after a table, in the ExternalNote style.
    function appendOutsideTableNote(doc, table, text) {
        const p = doc.createElementNS(W, "w:p");
        const pPr = doc.createElementNS(W, "w:pPr");

        const style = doc.createElementNS(W, "w:pStyle");
        style.setAttributeNS(W, "w:val", "ExternalNote");
        pPr.appendChild(style);

        const spacing = doc.createElementNS(W, "w:spacing");
        spacing.setAttributeNS(W, "w:after", "80");
        pPr.appendChild(spacing);

        p.appendChild(pPr);

        const r = doc.createElementNS(W, "w:r");
        const rPr = doc.createElementNS(W, "w:rPr");

        const sz = doc.createElementNS(W, "w:sz");
        sz.setAttributeNS(W, "w:val", "20");
        rPr.appendChild(sz);

        const szCs = doc.createElementNS(W, "w:szCs");
        szCs.setAttributeNS(W, "w:val", "20");
        rPr.appendChild(szCs);

        r.appendChild(rPr);

        const t = doc.createElementNS(W, "w:t");
        t.textContent = text;
        t.setAttributeNS(XML_NS, "xml:space", "preserve");

        r.appendChild(t);
        p.appendChild(r);

        table.parentNode.insertBefore(p, table.nextSibling);
    }

    // Sub-points in a service description cell, using the template formatting.
    function addBullets(doc, cell, bullets, makeProto) {
        kids(cell, "p").slice(1).forEach(p =>
            cell.removeChild(p)
        );

        bullets.forEach(b => {
            const p = makeProto();

            setParaText(
                doc,
                p,
                b.trim ? b.trim() : b,
                { size: TABLE_SIZE }
            );

            cell.appendChild(p);
        });
    }


    // Internal links: every row of the services table jumps to the section that
    // describes it, in the same document (texts in
    // proposal-service-descriptions.js). No blue/underline: the link is flagged
    // by a small ↗ after the text.
    //
    // Steps: planServiceLinks (before the translation) adds the sections and
    // bookmarks; applyServiceLinks (after it) turns the row names into links,
    // so the translated row text is what gets linked.
    const LINK_ARROW = " ↗";
    const LINK_TIP = { pt: "Ver funcionalidades", en: "View features" };

    // Bookmark ids and names not used yet in the document (ids above the
    // template's _Toc/_GoBack ones; a taken name gets a _2, _3… suffix).
    function bookmarkAllocator(doc) {
        const starts = [...doc.getElementsByTagNameNS(W, "bookmarkStart")];
        const names = new Set(starts.map(b => b.getAttributeNS(W, "name") || b.getAttribute("w:name")));
        let id = Math.max(99, ...starts.map(b => Number(b.getAttributeNS(W, "id") || b.getAttribute("w:id")) || 0));

        return {
            id: () => ++id,
            name: wanted => {
                let name = wanted;
                for (let n = 2; names.has(name); n++) name = wanted + "_" + n;
                names.add(name);
                return name;
            }
        };
    }

    // Bookmark around the whole paragraph content (after its pPr).
    function addBookmark(doc, p, name, id) {
        const start = doc.createElementNS(W, "w:bookmarkStart");
        start.setAttributeNS(W, "w:id", String(id));
        start.setAttributeNS(W, "w:name", name);

        const end = doc.createElementNS(W, "w:bookmarkEnd");
        end.setAttributeNS(W, "w:id", String(id));

        const pPr = kids(p, "pPr")[0];
        p.insertBefore(start, pPr ? pPr.nextSibling : p.firstChild);
        p.appendChild(end);
    }

    function linkRunToBookmark(doc, p, anchor, tooltip = LINK_TIP.pt) {
        const run = [...p.getElementsByTagNameNS(W, "r")].find(r =>
            r.parentNode === p && r.getElementsByTagNameNS(W, "t").length &&
            r.getElementsByTagNameNS(W, "t")[0].textContent
        );

        if (!run) return;

        const link = doc.createElementNS(W, "w:hyperlink");
        link.setAttributeNS(W, "w:anchor", anchor);
        link.setAttributeNS(W, "w:tooltip", tooltip);
        link.setAttributeNS(W, "w:history", "1");

        p.insertBefore(link, run);
        link.appendChild(run);

        // arrow run: same formatting as the text, with a font that has the glyph
        const arrow = run.cloneNode(true);
        [...arrow.children].filter(x => x.localName !== "rPr").forEach(x => arrow.removeChild(x));

        const rPr = ensureRPr(doc, arrow);
        kids(rPr, "rFonts").forEach(x => rPr.removeChild(x));

        const fonts = doc.createElementNS(W, "w:rFonts");
        ["ascii", "eastAsia", "hAnsi", "cs"].forEach(a =>
            fonts.setAttributeNS(W, "w:" + a, "Segoe UI Symbol")
        );
        rPr.insertBefore(fonts, rPr.firstChild);

        const t = doc.createElementNS(W, "w:t");
        t.setAttributeNS(XML_NS, "xml:space", "preserve");
        t.textContent = LINK_ARROW;
        arrow.appendChild(t);

        link.appendChild(arrow);
    }

    // XML text: & < > and quotes escaped.
    const xmlEsc = s => String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    // Paragraphs from an XML string (same markup as the reference proposals).
    function paragraphsFromXml(doc, xml) {
        const frag = new DOMParser().parseFromString(
            `<w:body xmlns:w="${W}">${xml}</w:body>`,
            "application/xml"
        );

        if (frag.getElementsByTagName("parsererror").length) {
            throw new Error("Não foi possível criar a descrição de um serviço.");
        }

        return [...frag.documentElement.childNodes]
            .filter(n => n.nodeType === 1)
            .map(n => doc.importNode(n, true));
    }

    const bookmarkXml = (name, id, inner) =>
        `<w:bookmarkStart w:id="${id}" w:name="${xmlEsc(name)}"/>${inner}<w:bookmarkEnd w:id="${id}"/>`;

    // Fleet template: "Subtituloslaranja" heading, "SemEspaamento" text and
    // the bullets of the existing lists (numId).
    function fleetSectionXml(text, name, id, numId) {
        const hRPr = `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>`;
        const bRPr = `<w:rPr><w:rFonts w:cstheme="minorHAnsi"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>`;

        // keepNext/keepLines: Word keeps the whole section on one page (moves
        // it to the next page instead of leaving the title alone at the bottom).
        const KEEP = `<w:keepNext/><w:keepLines/>`;
        const para = (value, numbered, keep = true) =>
            `<w:p><w:pPr><w:pStyle w:val="SemEspaamento"/>${keep ? KEEP : ""}` +
            (numbered ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr>` : "") +
            `<w:jc w:val="both"/>${bRPr}</w:pPr>` +
            (value ? `<w:r>${bRPr}<w:t xml:space="preserve">${xmlEsc(value)}</w:t></w:r>` : "") +
            `</w:p>`;

        return (
            `<w:p><w:pPr><w:pStyle w:val="Subtituloslaranja"/>${KEEP}<w:ind w:firstLine="284"/>${hRPr}</w:pPr>` +
            bookmarkXml(name, id, `<w:r>${hRPr}<w:t>${xmlEsc(text.titulo)}</w:t></w:r>`) +
            `</w:p>` +
            para("") +
            para(text.intro) +
            para("") +
            text.itens.map(item => para(item, true)).join("") +
            para("", false, false)
        );
    }

    // Vision templates: no heading styles; bold orange title, justified intro
    // and "Listacommarcas" bullets.
    function visionSectionXml(text, name, id, lang) {
        const tRPr = `<w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorHAnsi"/><w:b/><w:bCs/><w:color w:val="E85B12"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="${lang}"/></w:rPr>`;
        const iRPr = `<w:rPr><w:lang w:val="${lang}"/></w:rPr>`;
        const bRPr = `<w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorHAnsi"/><w:sz w:val="22"/><w:lang w:val="${lang}"/></w:rPr>`;

        return (
            `<w:p><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="120"/>${tRPr}</w:pPr>` +
            bookmarkXml(name, id, `<w:r>${tRPr}<w:t>${xmlEsc(text.titulo)}</w:t></w:r>`) +
            `</w:p>` +
            `<w:p><w:pPr><w:keepNext/><w:keepLines/><w:jc w:val="both"/>${iRPr}</w:pPr><w:r>${iRPr}<w:t xml:space="preserve">${xmlEsc(text.intro)}</w:t></w:r></w:p>` +
            text.itens.map((item, i) =>
                `<w:p><w:pPr><w:pStyle w:val="Listacommarcas"/>${i < text.itens.length - 1 ? "<w:keepNext/>" : ""}<w:keepLines/><w:spacing w:after="60"/>${bRPr}</w:pPr>` +
                `<w:r>${bRPr}<w:t xml:space="preserve">${xmlEsc(item)}</w:t></w:r></w:p>`
            ).join("")
        );
    }

    const bodyParaBy = (doc, regex) =>
        kids(bodyOf(doc), "p").find(x => regex.test(textOf(x).trim()));

    // Where the new sections go: { before } node, plus the bullet numId (fleet).
    function sectionsPlace(doc, family) {
        const body = bodyOf(doc);

        if (family === "vision") {
            // before "RGPD e Proteção de Dados" (right after the "Fidelização"
            // line in the Vision template; after the VAT note in TVDE)
            const rgpd = bodyParaBy(doc, /^RGPD e Prote..o de Dados/i);
            if (rgpd) return { before: rgpd };

            const term = bodyParaBy(doc, /^Fideliza..o/i);
            return term ? { before: term.nextSibling } : null;
        }

        // fleet: after the CAN-BUS / TrackFuel features, before "Faturação e Pagamentos"
        const list = kids(body);
        const i = list.findIndex(k => k.localName === "p" && /^Fatura..o e Pagamentos/i.test(textOf(k).trim()));
        if (i < 0) return null;

        // same list as the features above (CAN-BUS list, or the base one without CAN)
        let numId = "2";
        for (let k = i - 1; k >= 0; k--) {
            const n = kids(list[k], "pPr")[0]?.getElementsByTagNameNS(W, "numId")[0];
            if (n) {
                numId = n.getAttributeNS(W, "val") || n.getAttribute("w:val") || numId;
                break;
            }
        }

        return { before: list[i], numId };
    }

    // rows: [{ svc, p }] in table order (p = first paragraph of the name cell).
    // Adds the sections (in the proposal language) and bookmarks, and returns
    // the links to add later with applyServiceLinks, plus whether any section
    // was added.
    function planServiceLinks(doc, rows, family, language) {
        const D = root.CTServiceDescriptions;
        const result = { links: [], added: 0, language };

        if (!D || !rows?.length) return result;

        const en = language === "en";
        const ids = bookmarkAllocator(doc);
        const anchors = new Map(); // service id -> bookmark name (null: no section)
        const place = sectionsPlace(doc, family);

        rows.forEach(({ svc, p }) => {
            const key = D.serviceKey(svc);
            if (!key || !p) return;

            if (!anchors.has(key)) {
                const entry = D.describe(key, family);
                let name = null;

                if (!entry || entry.todo) {
                    // no text yet: no link
                } else if (entry.existing) {
                    const heading = bodyParaBy(doc, entry.existing);
                    if (heading) {
                        name = ids.name(entry.anchor);
                        addBookmark(doc, heading, name, ids.id());
                    }
                } else if (place?.before) {
                    const text = en && entry.en ? entry.en : entry;
                    name = ids.name(entry.anchor);

                    const xml = family === "vision"
                        ? visionSectionXml(text, name, ids.id(), en ? "en-GB" : "pt-PT")
                        : fleetSectionXml(text, name, ids.id(), place.numId);

                    paragraphsFromXml(doc, xml).forEach(n =>
                        place.before.parentNode.insertBefore(n, place.before)
                    );
                    result.added++;
                }

                anchors.set(key, name);
            }

            const anchor = anchors.get(key);
            if (anchor) result.links.push({ p, anchor });
        });

        return result;
    }

    function applyServiceLinks(doc, plan) {
        const tip = plan.language === "en" ? LINK_TIP.en : LINK_TIP.pt;
        plan.links.forEach(({ p, anchor }) => linkRunToBookmark(doc, p, anchor, tip));
    }

    // Vision: asks Word to refresh the fields (table of contents page numbers)
    // when the file is opened, since the new sections move the pages. Word then
    // shows "This document contains fields that may refer to other files.
    // Update the fields?" when opening.
    const VISION_UPDATE_FIELDS = true;

    // Settings that must come after w:updateFields (schema order).
    const AFTER_UPDATE_FIELDS = [
        "hdrShapeDefaults", "footnotePr", "endnotePr", "compat", "docVars", "rsids",
        "mathPr", "attachedSchema", "themeFontLang", "clrSchemeMapping",
        "doNotIncludeSubdocsInStats", "doNotAutoCompressPictures", "forceUpgrade",
        "captions", "readModeInkLockDown", "smartTagType", "schemaLibrary",
        "shapeDefaults", "doNotEmbedSmartTags", "decimalSymbol", "listSeparator"
    ];

    // on = true: adds w:updateFields (Vision with new sections).
    // on = false: removes any w:updateFields a template might carry, so the
    // other proposals never show the "update fields?" warning.
    async function setUpdateFields(zip, on) {
        const file = zip.file("word/settings.xml");
        if (!file) return;

        const settings = new DOMParser().parseFromString(await file.async("text"), "application/xml");
        const top = settings.documentElement;
        if (settings.getElementsByTagName("parsererror").length) return;

        const old = [...top.childNodes].filter(n => n.localName === "updateFields");
        if (!on && !old.length) return;

        old.forEach(n => top.removeChild(n));

        if (!on) {
            zip.file("word/settings.xml", new XMLSerializer().serializeToString(settings));
            return;
        }

        const el = settings.createElementNS(W, "w:updateFields");
        el.setAttributeNS(W, "w:val", "true");

        const next = [...top.childNodes].find(n => AFTER_UPDATE_FIELDS.includes(n.localName));
        top.insertBefore(el, next || null);

        zip.file("word/settings.xml", new XMLSerializer().serializeToString(settings));
    }

    // Fleet service table

    function buildFleetTable(doc, state) {
        const tables = [...doc.getElementsByTagNameNS(W, "tbl")];

        if (tables.length < 2) {
            throw new Error("As tabelas de preços/condições não foram encontradas.");
        }

        // The first table holds services and prices.
        const priceTable = tables[0];
        const orig = rowsOf(priceTable);

        // template rows: installation and regular services
        const installTpl = orig[1];
        const regularTpl = orig[2];

        orig.forEach((r, i) => {
            if (i > 0) {
                r.parentNode.removeChild(r);
            }
        });

        // special notes that go under the table
        const externalNotes = [];

        // name paragraph of each row, for the links to the descriptions
        const linkRows = [];

        // stable sort by group
        const ordered = state.services
            .map((svc, index) => ({
                svc,
                index,

                group: (() => {
                    const d = (svc.description || "")
                        .trim()
                        .toLocaleLowerCase("pt-PT");

                    if (d.startsWith("lembretes")) return 2;

                    if (
                        d.startsWith("formação na plataforma") ||
                        d.startsWith("formacao na plataforma") ||
                        d.startsWith("formação da plataforma") ||
                        d.startsWith("formacao da plataforma")
                    ) {
                        return 3;
                    }

                    if (
                        d === "instalação" ||
                        d.startsWith("sistema base") ||
                        d.startsWith("serviço base") ||
                        d.startsWith("servico base") ||
                        d.startsWith("ligação can-bus") ||
                        d.startsWith("ligacao can-bus")
                    ) {
                        return 0;
                    }

                    return 1;
                })()
            }))
            .sort((a, b) =>
                a.group - b.group || a.index - b.index
            )
            .map(x => x.svc);

        ordered.forEach((svc, i) => {
            // installation has its own row formatting
            const useInstall =
                svc.description.trim().toLowerCase() === "instalação";

            const clone = (useInstall ? installTpl : regularTpl)
                .cloneNode(true);

            const cells = cellsOf(clone);

            if (cells.length < 4) {
                throw new Error("A estrutura da tabela de preços é diferente da esperada.");
            }

            // Vehicle count cell is merged vertically and only written on the first row.
            setVMerge(
                doc,
                cells[1],
                i === 0 ? "restart" : "continue"
            );

            setCellText(
                doc,
                cells[1],
                i === 0 ? (state.vehicleCount || " ") : "",
                null,
                "22"
            );

            cells.forEach((c, idx) => {
                if (idx !== 1) {
                    kids(kids(c, "tcPr")[0] || c, "vMerge")
                        .forEach(x => x.parentNode.removeChild(x));
                }
            });

            setCellText(
                doc,
                cells[0],
                svc.description || " ",
                null
            );

            cells.slice(1).forEach(cell => {
                let tcPr = kids(cell, "tcPr")[0];

                if (!tcPr) {
                    tcPr = doc.createElementNS(W, "w:tcPr");
                    cell.insertBefore(tcPr, cell.firstChild);
                }

                kids(tcPr, "vAlign").forEach(x =>
                    tcPr.removeChild(x)
                );

                const va = doc.createElementNS(W, "w:vAlign");
                va.setAttributeNS(W, "w:val", "center");

                tcPr.appendChild(va);
            });

            linkRows.push({ svc, p: kids(cells[0], "p")[0] });

            // Sub-point formatting taken from the original description paragraph.
            const proto = kids(cells[0], "p")[0].cloneNode(true);

            const regularBullets = [];
            const starredBullets = [];

            // regular sub-points vs special notes
            (svc.bullets || []).forEach(b =>
                (/^\s*\*/.test(b) ? starredBullets : regularBullets).push(b)
            );

            addBullets(
                doc,
                cells[0],
                regularBullets.map(b => "- " + b),
                () => proto.cloneNode(true)
            );

            starredBullets.forEach(b =>
                externalNotes.push(
                    b.replace(/^\s*\*\s*/, "").trim()
                )
            );

            setCellText(
                doc,
                cells[1],
                i === 0 ? (state.vehicleCount || " ") : "",
                null,
                "22",
                "center"
            );

            // Trackfuel: consecutive Trackfuel rows share one monthly cell (merged,
            // with the first row's value).
            const isTf = s => /trackfuel/i.test(s?.description || "");
            const tfGroup = isTf(svc) && (isTf(ordered[i - 1]) || isTf(ordered[i + 1]));
            const tfContinue = tfGroup && isTf(ordered[i - 1]);

            setCellText(
                doc,
                cells[2],
                tfContinue ? "" : (price(svc.monthly) || " "),
                CT.isOffer(svc.monthly),
                "20",
                "center"
            );

            if (tfGroup) setVMerge(doc, cells[2], tfContinue ? "continue" : "restart");

            setCellText(
                doc,
                cells[3],
                price(svc.unit) || " ",
                CT.isOffer(svc.unit),
                "20",
                "center"
            );

            priceTable.appendChild(clone);
        });

        if (externalNotes.length) {
            appendOutsideTableNote(
                doc,
                priceTable,
                externalNotes.join(" ")
            );
        }

        fillConditions(doc, tables[1], state);

        return linkRows;
    }

    // Conditions table: number of vehicles and term.
    function fillConditions(doc, tbl, state) {
        const r = rowsOf(tbl);

        if (r[1]) {
            const c = cellsOf(r[1]);

            if (c[1]) {
                setCellText(
                    doc,
                    c[1],
                    state.vehicleCount || " ",
                    null,
                    "20",
                    "center"
                );
            }
        }

        if (r[2]) {
            const c = cellsOf(r[2]);

            if (c[1]) {
                setCellText(
                    doc,
                    c[1],
                    state.term + " meses",
                    null,
                    TABLE_SIZE,
                    "center"
                );
            }
        }
    }


    // Vision and Vision TVDE templates

    // Vision cover. Companies: Empresa, NIF, A/c and Data.
    // Private and TVDE: Nome and Data.
    function fillVisionCover(doc, st, tpl, mode) {

        // Updates a text box keeping the template size and style.
        const keep = (name, val, bold = false) =>
            setShapeText(doc, name, val, bold, null);

        // Name box: shrinks the font (or grows the box) so long names aren't cut.
        const keepName = val => setFittedShapeText(doc, "Text Box 4", val);

        if (tpl.tvde) {
            keepName(st.company);
            keep("Text Box 6", st.date);
            return;
        }

        if (mode === "company") {
            keepName(st.company);
            keep("Text Box 6", st.nif);
            keep("Text Box 8", st.contact);
            keep("Text Box 10", st.date);
            return;
        }

        // Private: only Nome and Data.
        keep("Text Box 3", "Nome");
        keepName(st.company);

        // move the boxes to the new layout
        copyShapeTop(doc, "Text Box 5", "Text Box 9");
        copyShapeTop(doc, "Text Box 6", "Text Box 10");

        [
            "Text Box 5",
            "Text Box 6",
            "Text Box 7",
            "Text Box 8"
        ].forEach(n => removeShape(doc, n));

        keep("Text Box 10", st.date);
    }

    // Vision service table.
    // Strikes through the text of a cell and adds a suffix (e.g. "**") that is
    // not struck: Vision proposals with the installation offered.
    const RPR_AFTER_STRIKE = [
        "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid",
        "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz",
        "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign",
        "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath"
    ];

    function strikeCell(doc, cell, suffix) {
        const p = kids(cell, "p")[0];
        if (!p) return;

        const runs = kids(p, "r");
        const last = runs[runs.length - 1];
        if (!last) return;

        runs.forEach(run => {
            const rPr = ensureRPr(doc, run);
            if (kids(rPr, "strike").length) return;

            rPr.insertBefore(
                doc.createElementNS(W, "w:strike"),
                kids(rPr).find(x => RPR_AFTER_STRIKE.includes(x.localName)) || null
            );
        });

        const extra = last.cloneNode(true);
        kids(extra).forEach(x => {
            if (x.localName === "rPr") kids(x, "strike").forEach(s => x.removeChild(s));
            else extra.removeChild(x);
        });

        const t = doc.createElementNS(W, "w:t");
        t.textContent = suffix;
        extra.appendChild(t);
        p.appendChild(extra);
    }

    const MONTHS = {
        pt: ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"],
        en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    };

    // "**OFERTA de instalação…" line right after the "*Aos valores…" note.
    function addInstallOfferNote(doc, table, lang) {
        const en = lang === "en";
        const month = MONTHS[en ? "en" : "pt"][new Date().getMonth()];

        let after = table.nextSibling;
        while (after && !(after.localName === "p" && /Aos valores apresentados/.test(textOf(after)))) {
            after = after.nextSibling;
        }
        if (!after) after = table;

        const note = (after.localName === "p" ? after : doc.createElementNS(W, "w:p")).cloneNode(false);
        const pPr = kids(after, "pPr")[0];
        if (pPr) note.appendChild(pPr.cloneNode(true));

        const protoRun = kids(after, "r")[0];

        [
            ["**", false],
            [en ? "FREE" : "OFERTA", true],
            [
                en
                    ? ` installation for installations carried out in ${month}.`
                    : ` de instalação para instalações no mês de ${month}.`,
                false
            ]
        ].forEach(([text, bold]) => {
            const run = protoRun ? protoRun.cloneNode(true) : doc.createElementNS(W, "w:r");
            kids(run).forEach(x => { if (x.localName !== "rPr") run.removeChild(x); });

            if (bold) setBold(doc, ensureRPr(doc, run), true);

            const t = doc.createElementNS(W, "w:t");
            t.textContent = text;
            t.setAttributeNS(XML_NS, "xml:space", "preserve");
            run.appendChild(t);
            note.appendChild(run);
        });

        after.parentNode.insertBefore(note, after.nextSibling);
    }

    function buildVisionTable(doc, state) {
        // found by its header text
        const priceTable = [...doc.getElementsByTagNameNS(W, "tbl")]
            .find(t =>
                /NÚMERO DE VIATURAS/.test(
                    textOf(kids(t, "tr")[0])
                )
            );

        if (!priceTable) {
            throw new Error("Tabela de preços não encontrada no modelo.");
        }

        const orig = rowsOf(priceTable);

        // grey and white template rows, alternated per service
        const shaded = orig[1];
        const plain = orig[2] || orig[1];

        orig.forEach((r, i) => {
            if (i > 0) {
                r.parentNode.removeChild(r);
            }
        });

        // special notes that go under the table
        const notes = [];
        let offered = false;

        // name paragraph of each row, for the links to the descriptions
        const linkRows = [];

        state.services.forEach((svc, i) => {
            const clone = (i % 2 === 0 ? shaded : plain).cloneNode(true);
            const cells = cellsOf(clone);

            if (cells.length < 4) {
                throw new Error("A estrutura da tabela de preços é diferente da esperada.");
            }

            setVMerge(
                doc,
                cells[1],
                i === 0 ? "restart" : "continue"
            );

            setCellText(
                doc,
                cells[1],
                i === 0 ? (state.vehicleCount || " ") : "",
                null,
                "20",
                "center"
            );

            setCellText(
                doc,
                cells[0],
                svc.description || " ",
                null
            );

            linkRows.push({ svc, p: kids(cells[0], "p")[0] });

            const proto = kids(cells[0], "p")[0].cloneNode(true);

            const reg = [];

            (svc.bullets || []).forEach(b => {
                if (/^\s*\*/.test(b)) {
                    notes.push(
                        b.replace(/^\s*\*\s*/, "").trim()
                    );
                } else {
                    reg.push(b);
                }
            });

            addBullets(
                doc,
                cells[0],
                reg.map(b => "- " + b),
                () => proto.cloneNode(true)
            );

            setCellText(
                doc,
                cells[2],
                price(svc.monthly) || " ",
                CT.isOffer(svc.monthly),
                "20",
                "center"
            );

            setCellText(
                doc,
                cells[3],
                price(svc.unit) || " ",
                CT.isOffer(svc.unit),
                "20",
                "center"
            );

            if (state.offerInstall && /\d/.test(price(svc.unit)) && !CT.isOffer(svc.unit)) {
                strikeCell(doc, cells[3], "**");
                offered = true;
            }

            priceTable.appendChild(clone);
        });

        if (notes.length) {
            appendOutsideTableNote(
                doc,
                priceTable,
                notes.join(" ")
            );
        }

        if (offered) {
            addInstallOfferNote(doc, priceTable, state.language);
        }

        return linkRows;
    }


    // Takes the proposal state and a template loader; returns the original zip
    // and the filled document XML. The default loader reads the template bundled
    // with the extension.
    const loadTemplate = name => root.CTUtils.fetchAsset(CT.TEMPLATE_DIR + name);

    // English proposals: translates the finished document (proposal-i18n.js).
    function translateIfEnglish(doc, st) {
        if (st.language !== "en") return;
        if (!root.CTI18n) throw new Error("Tradução para inglês indisponível.");
        root.CTI18n.translateDocument(doc);
    }

    async function renderDocument(state, getBuf = loadTemplate) {

        const tpl = CT.TEMPLATES[state.template] || CT.TEMPLATES.standard;

        await root.CTUtils.loadLib("jszip");
        const zip = await root.JSZip.loadAsync(
            await getBuf(tpl.base)
        );

        const source = await zip.file("word/document.xml").async("text");

        const doc = new DOMParser().parseFromString(
            source,
            "application/xml"
        );

        // XML parse error?
        if (doc.getElementsByTagName("parsererror").length) {
            throw new Error("Não foi possível interpretar o modelo Word.");
        }

        const st = {
            ...state,
            services: CT.cleanSvcs(state.services)
        };


        // Vision templates

        if (tpl.kind === "vision") {

            // TVDE: assume one vehicle when the count is empty.
            if (tpl.tvde && !String(st.vehicleCount || "").trim()) {
                st.vehicleCount = "1";
            }

            fillVisionCover(doc, st, tpl, CT.coverMode(st));
            const visionRows = buildVisionTable(doc, st);
            setCompanyStats(doc);

            setTerm(doc, st.term);

            setUserSignature(doc, st.userProfile);

            // a description section per service, linked from the table
            const visionLinks = planServiceLinks(doc, visionRows, "vision", st.language);

            translateIfEnglish(doc, st);

            applyServiceLinks(doc, visionLinks);

            return { zip, doc, updateFields: VISION_UPDATE_FIELDS && visionLinks.added > 0 };
        }


        // Fleet templates

        setFittedShapeText(doc, "Text Box 4", st.company, { bold: true, maxSize: COVER_SIZE });
        setShapeText(doc, "Text Box 6", st.nif);
        setShapeText(doc, "Text Box 8", st.contact);
        setShapeText(doc, "Text Box 14", st.date);

        setGreeting(doc, CT.greetingText(st));
        setCompanyStats(doc);

        const fleetRows = buildFleetTable(doc, st);

        setTerm(doc, st.term);

        setUserSignature(doc, st.userProfile);

        padBeforeBaseHeading(doc, 1);

        // Without the CAN-BUS row (location only, the old "CN5") the Word file
        // drops the ECU features section.
        const withCan = CT.hasCan(st.services);

        if (!withCan) {
            removeCanSection(doc);
        }

        // Trackfuel features, after the ECU ones.
        if (CT.trackfuelActive(st)) {
            addTrackfuelSection(doc, { siren: CT.trackfuelSiren(st.services) });
        }

        // A description section per service (Driver ID, MiFleet…) after the
        // CAN-BUS / TrackFuel ones, and bookmarks on the existing ones.
        const fleetLinks = planServiceLinks(doc, fleetRows, "fleet", st.language);

        // Signature always on the last page, together with the world map.
        keepSignatureWithMap(doc);

        translateIfEnglish(doc, st);

        applyServiceLinks(doc, fleetLinks);

        return { zip, doc };
    }


    // Export

    // Drops the package thumbnail (docProps/thumbnail.emf, ~54 MB uncompressed in
    // older templates) and its Relationship in _rels/.rels. Word doesn't need it.
    async function removeThumbnail(zip) {
        const relsFile = zip.file("_rels/.rels");
        if (!relsFile) return;

        const rels = new DOMParser().parseFromString(await relsFile.async("text"), "application/xml");
        const thumbs = [...rels.getElementsByTagName("Relationship")]
            .filter(rel => /\/metadata\/thumbnail$/.test(rel.getAttribute("Type") || ""));

        thumbs.forEach(rel => {
            const target = String(rel.getAttribute("Target") || "").replace(/^\//, "");
            if (target && zip.file(target)) zip.remove(target);
            rel.parentNode.removeChild(rel);
        });

        if (thumbs.length) zip.file("_rels/.rels", new XMLSerializer().serializeToString(rels));
    }

    // Final DOCX as a Blob.
    async function renderBlob(state, getBuf = loadTemplate) {

        const { zip, doc, updateFields } = await renderDocument(state, getBuf);

        zip.file(
            "word/document.xml",
            new XMLSerializer().serializeToString(doc)
        );

        await setUpdateFields(zip, !!updateFields);

        await removeThumbnail(zip);

        // DEFLATE: JSZip stores files uncompressed by default (a ~55 MB file).
        return zip.generateAsync({
            type: "blob",
            compression: "DEFLATE",
            compressionOptions: { level: 6 },
            mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        });
    }


    root.CTDoc = {
        renderDocument,
        renderBlob,
        textOf,
        kids,
        cellsOf,
        rowsOf,
        isTxbx,
        W
    };

})(globalThis);
