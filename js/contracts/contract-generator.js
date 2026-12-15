/*
 * Fills the AcroForm fields of a contract template (fleet, Carwatch or Mota,
 * see contract-registry.js) with pdf-lib and returns the new PDF bytes.
 *  - Text is uppercased and set at the largest size (up to 9 pt) that fits.
 *  - Checkboxes (term, vehicle type, CAN) use the template's own appearances.
 *  - More vehicles than table rows: the rest go on annex sheets drawn after
 *    the annex page, and the "listagem em folha anexa" box gets ticked.
 *  - By default the form is flattened; options.editable keeps it fillable.
 */

(function (root) {
    "use strict";

    // Annex sheet columns: [title, width, value].
    const ANNEX_COLUMNS = [
        ["Nº", 30, (v, n) => String(n)],
        ["Matrícula", 66, v => v.matricula],
        ["Marca", 116, v => v.marca],
        ["Modelo", 160, v => v.modelo],
        ["Ano", 38, v => v.ano],
        ["Cor", 86, v => v.cor],
        ["Tipologia", 124, v => v.tipologiaLabel],
        ["Outros (periféricos)", 112, v => v.peripheralsText],
        ["CAN", 30, v => (v.can ? "X" : "")],
        ["DID", 30, v => (v.did ? "X" : "")]
    ];

    // Strips characters Helvetica (WinAnsi) can't encode.
    function sanitize(font, text) {
        const allowed = font.getCharacterSet();

        return [...String(text ?? "").replace(/[\r\n\t]+/g, " ")]
            .map(ch => allowed.includes(ch.codePointAt(0)) ? ch : "?")
            .join("");
    }

    // Largest font size (up to max) that fits the width.
    function fitSize(font, text, width, max, min = 5) {
        let size = max;

        while (size > min && font.widthOfTextAtSize(text, size) > width - 4) {
            size -= 0.5;
        }

        return size;
    }

    // Wraps text to the width, keeping explicit "\n" breaks.
    function wrapLines(font, text, size, width) {
        const lines = [];

        String(text).split("\n").forEach(paragraph => {
            let line = "";

            paragraph.split(/\s+/).filter(Boolean).forEach(word => {
                const next = line ? `${line} ${word}` : word;

                if (line && font.widthOfTextAtSize(next, size) > width) {
                    lines.push(line);
                    line = word;
                } else {
                    line = next;
                }
            });

            lines.push(line);
        });

        return lines;
    }

    // Multi-line field: largest size (up to max) where every line fits the
    // field height. Returns { size, lines }.
    function fitMultiline(font, text, width, height, max, min = 5) {
        let size = max;
        let lines = wrapLines(font, text, size, width);

        while (size > min && lines.length * size * 1.2 > height) {
            size -= 0.5;
            lines = wrapLines(font, text, size, width);
        }

        return { size, lines };
    }

    // Truncates to the width (annex sheets).
    function truncate(font, text, width, size) {
        let value = text;

        while (value && font.widthOfTextAtSize(value, size) > width) {
            value = value.slice(0, -1);
        }

        return value.length < text.length ? value.slice(0, -1) + "…" : value;
    }

    // Contract text: trimmed, uppercase, no accents.
    const upper = value =>
        String(value ?? "")
            .trim()
            .toLocaleUpperCase("pt-PT")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    // Annex sheets (vehicles beyond the table rows)

    async function addAnnexPages(pdf, vehicles, firstNumber, afterPageIndex, fonts) {
        const { rgb } = root.PDFLib;
        const [width, height] = [841.8, 595.2];
        const margin = 22;
        const rowHeight = 16;

        const columns = ANNEX_COLUMNS;
        const tableWidth = columns.reduce((sum, [, w]) => sum + w, 0);

        const top = height - 70;
        const rowsPerPage = Math.floor((top - margin - rowHeight) / rowHeight);

        let insertAt = afterPageIndex + 1;
        const pages = Math.ceil(vehicles.length / rowsPerPage);

        for (let p = 0; p < pages; p++) {
            const page = pdf.insertPage(insertAt++, [width, height]);
            const slice = vehicles.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
            const first = firstNumber + p * rowsPerPage;

            page.drawRectangle({ x: margin, y: height - 48, width: tableWidth, height: 24, color: rgb(0, 0, 0) });
            page.drawText("GESTÃO DE FROTAS - ANEXO DE VIATURAS (CONTINUAÇÃO)", {
                x: margin + 8, y: height - 40, size: 11, font: fonts.bold, color: rgb(1, 1, 1)
            });
            page.drawText(`Viaturas ${first} a ${first + slice.length - 1}`, {
                x: margin + tableWidth - 120, y: height - 40, size: 9, font: fonts.regular, color: rgb(1, 1, 1)
            });

            let y = top;
            let x = margin;

            page.drawRectangle({
                x: margin, y: y - rowHeight, width: tableWidth, height: rowHeight,
                color: rgb(0.93, 0.47, 0.2)
            });

            columns.forEach(([label, w]) => {
                page.drawText(label, { x: x + 4, y: y - 11.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
                x += w;
            });

            slice.forEach((vehicle, index) => {
                y -= rowHeight;
                x = margin;

                const cells = columns.map(([, , value]) => upper(value(vehicle, first + index)));

                cells.forEach((cell, c) => {
                    const w = columns[c][1];

                    page.drawRectangle({
                        x, y: y - rowHeight, width: w, height: rowHeight,
                        borderColor: rgb(0.65, 0.65, 0.65), borderWidth: 0.6,
                        color: c === 0 ? rgb(0.96, 0.96, 0.96) : rgb(0.85, 0.85, 0.85)
                    });

                    const text = truncate(fonts.regular, sanitize(fonts.regular, cell), w - 8, 8.5);
                    page.drawText(text, { x: x + 4, y: y - 11.5, size: 8.5, font: fonts.regular, color: rgb(0, 0, 0) });

                    x += w;
                });
            });
        }

        return pages;
    }

    // Flattening. pdf-lib can only flatten fields that have an appearance, so
    // empty fields without one get an empty appearance, and other field types
    // without one (e.g. digital signature) are removed; paper gets signed by hand.

    // Adds /Type /XObject, /Subtype /Form and /BBox (from the widget) to a
    // widget's normal appearance streams (one stream, or one per state).
    function completeAppearanceStreams(context, widget) {
        const { PDFName, PDFDict, PDFRef } = root.PDFLib;
        const ap = widget.dict.lookup(PDFName.of("AP"));
        if (!(ap instanceof PDFDict)) return;

        const normal = ap.get(PDFName.of("N"));
        const refs = [];

        if (normal instanceof PDFRef) {
            const target = context.lookup(normal);
            if (target instanceof PDFDict) {
                // state dictionary (checkboxes/radios): /Yes, /Off…
                target.values().forEach(value => { if (value instanceof PDFRef) refs.push(value); });
            } else {
                refs.push(normal);
            }
        } else if (normal instanceof PDFDict) {
            normal.values().forEach(value => { if (value instanceof PDFRef) refs.push(value); });
        }

        refs.forEach(ref => {
            const stream = context.lookup(ref);
            const dict = stream?.dict;
            if (!(dict instanceof PDFDict)) return;

            if (!dict.has(PDFName.of("Type"))) dict.set(PDFName.of("Type"), PDFName.of("XObject"));
            if (!dict.has(PDFName.of("Subtype"))) dict.set(PDFName.of("Subtype"), PDFName.of("Form"));
            if (!dict.has(PDFName.of("BBox"))) {
                const rect = widget.getRectangle();
                dict.set(PDFName.of("BBox"), context.obj([0, 0, Math.abs(rect.width), Math.abs(rect.height)]));
            }
        });
    }

    function flattenForm(form, fonts) {
        const { PDFTextField, PDFCheckBox, PDFRadioGroup, PDFRef, PDFDict, PDFName } = root.PDFLib;
        const isToggle = field => field instanceof PDFCheckBox || field instanceof PDFRadioGroup;

        // Same check pdf-lib runs before flattening a widget.
        function canFlatten(field, widget) {
            try {
                const normal = widget.getNormalAppearance();
                if (normal instanceof PDFRef) return true;
                if (isToggle(field) && normal instanceof PDFDict) {
                    const state = field.acroField.getValue();
                    return (normal.get(state) ?? normal.get(PDFName.of("Off"))) instanceof PDFRef;
                }
                return false;
            } catch (_) {
                return false;   // no appearance at all
            }
        }

        const ready = field => field.acroField.getWidgets().every(widget => canFlatten(field, widget));
        const isChecked = field => {
            try { return field instanceof PDFCheckBox ? field.isChecked() : Boolean(field.getSelected?.()); }
            catch (_) { return false; }
        };

        // Empty appearance (e.g. a checkbox with no "Off" state) looks the same on
        // paper. pdf-lib's removeField runs the same check and would fail here.
        const context = form.doc.context;
        const blank = widget => {
            const rect = widget.getRectangle();
            const stream = context.formXObject([], {
                BBox: context.obj([0, 0, Math.abs(rect.width), Math.abs(rect.height)])
            });
            widget.setNormalAppearance(context.register(stream));
        };

        // Several template widgets have an inverted rect (top corner first,
        // negative height). Viewers normalise it, but pdf-lib's flatten draws from
        // that corner and the tick ended up one box too high.
        form.getFields().forEach(field => {
            field.acroField.getWidgets().forEach(widget => {
                const rect = widget.getRectangle();
                if (rect.width >= 0 && rect.height >= 0) return;

                widget.setRectangle({
                    x: Math.min(rect.x, rect.x + rect.width),
                    y: Math.min(rect.y, rect.y + rect.height),
                    width: Math.abs(rect.width),
                    height: Math.abs(rect.height)
                });
            });
        });

        // Viewers draw a light background behind checkboxes, which flattening
        // loses. Remember where they are so we can paint it back.
        const pageOf = new Map();
        form.doc.getPages().forEach(page => {
            const annots = page.node.Annots();
            if (!annots) return;
            for (let i = 0; i < annots.size(); i++) pageOf.set(annots.lookup(i), page);
        });

        const shades = [];
        form.getFields().filter(isToggle).forEach(field => {
            field.acroField.getWidgets().forEach(widget => {
                const page = pageOf.get(widget.dict);
                if (page) shades.push({ page, rect: widget.getRectangle() });
            });
        });

        const hasText = field => {
            try { return Boolean(field.getText()); } catch (_) { return false; }
        };

        form.getFields().forEach(field => {
            if (ready(field)) return;

            // Only generate appearances for fields with content. On an empty field the
            // generated appearance paints its background/border (white strips over the
            // table); an empty appearance matches the paper form instead.
            try {
                if (field instanceof PDFTextField && hasText(field)) field.updateAppearances(fonts.regular);
                else if (isToggle(field) && isChecked(field)) field.defaultUpdateAppearances();
            } catch (error) {
                console.warn(`[Cartrack PDF] Could not build the appearance for ${field.getName()}:`, error);
            }

            field.acroField.getWidgets().forEach(widget => {
                if (!canFlatten(field, widget)) blank(widget);
            });
        });

        // Flattening turns each appearance stream into a page XObject. Several
        // template appearance streams have no /Subtype /Form (tolerated inside an
        // annotation, invalid as a page XObject: "XObject subtype is missing").
        // Complete the dictionary first; the drawing itself doesn't change.
        form.getFields().forEach(field => {
            field.acroField.getWidgets().forEach(widget => completeAppearanceStreams(context, widget));
        });

        form.flatten({ updateFieldAppearances: false });

        // Checkbox background on top of the flattened content, in Multiply mode, so
        // it tints the white box and the tick stays black.
        const { rgb, BlendMode } = root.PDFLib;
        shades.forEach(({ page, rect: { x, y, width, height } }) => {
            page.drawRectangle({ x, y, width, height, color: rgb(0.91, 0.92, 0.97), blendMode: BlendMode.Multiply });
        });
    }

    // Filling

    /**
     * def:     template from the registry (CTContractRegistry.get("fleet" | "carwatch" | "mota"))
     * values:  { <key>: text, vehicles: [{ matricula, marca, modelo, ano, cor }] }
     * bytes:   original PDF ArrayBuffer
     * options: { editable: true } skips flattening.
     * Returns { bytes: Uint8Array, annexPages, vehicleCount, editable }.
     */
    async function fill(def, values, bytes, { editable = false } = {}) {
        await root.CTUtils.loadLib("pdflib");
        const { PDFDocument, StandardFonts } = root.PDFLib;

        const pdf = await PDFDocument.load(bytes);
        const form = pdf.getForm();
        const fonts = {
            regular: await pdf.embedFont(StandardFonts.Helvetica),
            bold: await pdf.embedFont(StandardFonts.HelveticaBold)
        };

        // Fail early if the template is missing the fields we expect.
        const existing = new Set(form.getFields().map(field => field.getName()));
        const need = name => {
            if (!existing.has(name)) {
                throw new Error(`O modelo PDF não tem o campo "${name}". Verifica o ficheiro ${def.file}.`);
            }
        };

        function setText(name, raw, size, { align = null } = {}) {
            need(name);

            const field = form.getTextField(name);
            const text = sanitize(fonts.regular, upper(raw));
            const widget = field.acroField.getWidgets()[0];
            const rect = widget.getRectangle();

            // Some templates have inverted field rects (top corner first) and the
            // generated appearance would land outside the field. Normalise them.
            if (rect.width < 0 || rect.height < 0) {
                widget.setRectangle({
                    x: Math.min(rect.x, rect.x + rect.width),
                    y: Math.min(rect.y, rect.y + rect.height),
                    width: Math.abs(rect.width),
                    height: Math.abs(rect.height)
                });
            }

            // Multi-line field (e.g. Comentários): wrap and shrink until it fits.
            const multilineSize = def.multilineFields?.[name];

            if (multilineSize) {
                const lines = upper(raw).split("\n").map(line => sanitize(fonts.regular, line));
                const fitted = fitMultiline(
                    fonts.regular, lines.join("\n"),
                    Math.abs(rect.width) - 6, Math.abs(rect.height) - 4, multilineSize
                );

                field.enableMultiline();
                field.setFontSize(fitted.size);
                field.setText(fitted.lines.join("\n"));
                field.updateAppearances(fonts.regular);
                return;
            }

            field.setFontSize(fitSize(fonts.regular, text, Math.abs(rect.width), size));
            if (align === "right") field.setAlignment(root.PDFLib.TextAlignment.Right);
            field.setText(text);
            field.updateAppearances(fonts.regular);
        }

        // Ticks or clears a checkbox using the template's appearances.
        function check(name, on) {
            need(name);
            const checkbox = form.getCheckBox(name);
            if (on) checkbox.check(); else checkbox.uncheck();
        }

        // Client fields and dates
        Object.entries(def.textFields).forEach(([fieldName, key]) => {
            setText(fieldName, values[key] ?? "", def.fontSize);
        });

        // Template-computed fields (e.g. price table, alert hours).
        if (def.formTexts) {
            Object.entries(def.formTexts(values)).forEach(([fieldName, text]) => {
                setText(fieldName, text, def.fontSize);
            });
        }

        // Template checkboxes (e.g. term option, installation type).
        if (def.formChecks) {
            Object.entries(def.formChecks(values)).forEach(([fieldName, on]) => check(fieldName, on));
        }

        // Add-ons on the free "Outros" peripheral rows.
        const others = values.otherExtras || [];

        if (others.length > (def.otherExtraSlots || []).length) {
            throw new Error("Há mais serviços adicionais do que linhas \"Outros\" no PDF.");
        }

        others.forEach((extra, index) => {
            const [labelField, valueField] = def.otherExtraSlots[index];
            setText(labelField, extra.label, def.fontSize, { align: "right" });
            setText(valueField, extra.value, def.fontSize);
        });

        // Emergency contacts (only as many rows as the PDF has).
        if (def.emergencyContacts) {
            (values.emergencyContacts || [])
                .slice(0, def.emergencyContacts.rows)
                .forEach((contact, index) => {
                    Object.entries(def.emergencyContacts.columns).forEach(([key, pattern]) => {
                        setText(pattern.replace("{n}", String(index + 1)), contact[key] ?? "", def.fontSize);
                    });
                });
        }

        // Term: tick only the chosen period.
        if (def.termCheckboxes && values.term) {
            Object.entries(def.termCheckboxes).forEach(([term, name]) => {
                need(name);
                const checkbox = form.getCheckBox(name);
                if (term === String(values.term)) checkbox.check(); else checkbox.uncheck();
            });
        }

        // Vehicles
        const vehicles = values.vehicles || [];
        const table = def.vehicles;
        const inTable = vehicles.slice(0, table.rows);
        const overflow = vehicles.slice(table.rows);

        inTable.forEach((vehicle, index) => {
            const n = index + 1;

            Object.entries(table.columns).forEach(([key, pattern]) => {
                setText(pattern.replace("{n}", String(n)), vehicle[key] ?? "", def.vehicleFontSize);
            });

            if (table.peripheralsField) {
                setText(table.peripheralsField(n), vehicle.peripheralsText ?? "", def.vehicleFontSize);
            }

            // Row checkboxes (type/CAN/DID on fleet; plan and term on Carwatch).
            if (table.checkboxes && table.vehicleChecks) {
                const boxes = table.checkboxes(n);

                Object.entries(table.vehicleChecks(vehicle)).forEach(([key, on]) => check(boxes[key], on));
            }
        });

        let annexPages = 0;

        if (overflow.length && !table.annexCheckbox) {
            throw new Error(`O modelo só tem ${table.rows} linhas de viaturas (há ${vehicles.length}).`);
        }

        if (overflow.length) {
            need(table.annexCheckbox);
            const checkbox = form.getCheckBox(table.annexCheckbox);
            checkbox.check();
            checkbox.defaultUpdateAppearances();
            annexPages = await addAnnexPages(pdf, overflow, table.rows + 1, table.annexAfterPageIndex, fonts);
        }

        // Only filled fields get a regenerated appearance (so the PDF looks the same
        // in every viewer); the rest stay exactly as in the template. Flattened
        // (default) turns the fields into page content; editable keeps the form.
        let output;

        if (editable) {
            output = await pdf.save({ updateFieldAppearances: false });
        } else {
            flattenForm(form, fonts);
            output = await pdf.save({ updateFieldAppearances: false, useObjectStreams: true });
        }

        return { bytes: output, annexPages, vehicleCount: vehicles.length, editable };
    }

    root.CTContractGen = { fill };

})(globalThis);
