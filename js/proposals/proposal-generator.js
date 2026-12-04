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
                        "Tel: " + profile.phone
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

    // CN5: blank lines before the signature to push it onto the last page.
    function padBeforeSignature(doc, n) {
        const body = bodyOf(doc);
        const list = kids(body);

        const i = list.findIndex(k =>
            k.localName === "p" &&
            /^_{5,}/.test(textOf(k).trim())
        );

        if (i < 1) {
            throw new Error("Linha de assinatura não encontrada no modelo.");
        }

        const proto = list[i - 1];

        for (let k = 0; k < n; k++) {
            body.insertBefore(blankLike(doc, proto), list[i]);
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

        if (tpl.tvde) {
            keep("Text Box 4", st.company);
            keep("Text Box 6", st.date);
            return;
        }

        if (mode === "company") {
            keep("Text Box 4", st.company);
            keep("Text Box 6", st.nif);
            keep("Text Box 8", st.contact);
            keep("Text Box 10", st.date);
            return;
        }

        // Private: only Nome and Data.
        keep("Text Box 3", "Nome");
        keep("Text Box 4", st.company);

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

            priceTable.appendChild(clone);
        });

        if (notes.length) {
            appendOutsideTableNote(
                doc,
                priceTable,
                notes.join(" ")
            );
        }
    }


    // Takes the proposal state and a template loader; returns the original zip
    // and the filled document XML. The default loader reads the template bundled
    // with the extension.
    const loadTemplate = name => root.CTUtils.fetchAsset(CT.TEMPLATE_DIR + name);

    async function renderDocument(state, getBuf = loadTemplate) {

        const tpl = CT.TEMPLATES[state.template] || CT.TEMPLATES.standard;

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
            buildVisionTable(doc, st);

            setTerm(doc, st.term);

            setUserSignature(doc, st.userProfile);

            return { zip, doc };
        }


        // Fleet templates

        setShapeText(doc, "Text Box 4", st.company, true);
        setShapeText(doc, "Text Box 6", st.nif);
        setShapeText(doc, "Text Box 8", st.contact);
        setShapeText(doc, "Text Box 14", st.date);

        setGreeting(doc, CT.greetingText(st));

        buildFleetTable(doc, st);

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

        // Gap before the signature when configured (as in the old CN5 template:
        // without the CAN-BUS section the signature moves to the last page).
        if (!withCan) {
            padBeforeSignature(doc, 12);
        }

        return { zip, doc };
    }


    // Export

    // Final DOCX as a Blob.
    async function renderBlob(state, getBuf = loadTemplate) {

        const { zip, doc } = await renderDocument(state, getBuf);

        zip.file(
            "word/document.xml",
            new XMLSerializer().serializeToString(doc)
        );

        return zip.generateAsync({
            type: "blob",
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
