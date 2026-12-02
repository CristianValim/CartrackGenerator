/* ============================================================
   CARTRACK — CONTRATOS / GERADOR DO CONTRATO PDF (pdf-lib)

   Preenche os campos AcroForm do modelo de contrato (Fleet,
   Carwatch ou Mota, ver contract-registry.js) com os valores
   do contrato e devolve os bytes do novo PDF.

   - O PDF continua a ser um formulário editável (não é
     "achatado"): os campos que a extensão não conhece podem
     ser completados à mão.
   - Todo o texto é escrito em MAIÚSCULAS e com o maior tamanho
     de letra (até 9 pt) que cabe no campo.
   - Caixas (fidelização, tipologia, CAN) usam as aparências do
     próprio modelo, sem alterar o seu aspeto.
   - Mais viaturas do que linhas na tabela: as restantes vão
     para folhas anexas desenhadas a seguir à página do anexo,
     e é assinalada a caixa "listagem em folha anexa".

   Depende de: PDFLib (lib/pdf-lib.min.js)
   Global exposto: CTContractGen
   ============================================================ */

(function (root) {
    "use strict";

    // Colunas das folhas anexas: [título, largura, valor].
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

    /** Remove caracteres que a Helvetica (WinAnsi) não consegue escrever. */
    function sanitize(font, text) {
        const allowed = font.getCharacterSet();

        return [...String(text ?? "").replace(/[\r\n\t]+/g, " ")]
            .map(ch => allowed.includes(ch.codePointAt(0)) ? ch : "?")
            .join("");
    }

    /** Maior tamanho de letra (até max) que cabe na largura. */
    function fitSize(font, text, width, max, min = 5) {
        let size = max;

        while (size > min && font.widthOfTextAtSize(text, size) > width - 4) {
            size -= 0.5;
        }

        return size;
    }

    /** Parte o texto em linhas que cabem na largura (respeita as quebras "\n"). */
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

    /**
     * Texto de um campo com várias linhas: maior letra (até max) com que
     * todas as linhas cabem na altura do campo. Devolve { size, lines }.
     */
    function fitMultiline(font, text, width, height, max, min = 5) {
        let size = max;
        let lines = wrapLines(font, text, size, width);

        while (size > min && lines.length * size * 1.2 > height) {
            size -= 0.5;
            lines = wrapLines(font, text, size, width);
        }

        return { size, lines };
    }

    /** Corta o texto para caber na largura (usado nas folhas anexas). */
    function truncate(font, text, width, size) {
        let value = text;

        while (value && font.widthOfTextAtSize(value, size) > width) {
            value = value.slice(0, -1);
        }

        return value.length < text.length ? value.slice(0, -1) + "…" : value;
    }

    /**
     * Normaliza todo o texto do contrato:
     * - Remove espaços desnecessários nas pontas.
     * - Converte para MAIÚSCULAS.
     * - Remove todos os acentos.
     */
    const upper = value =>
        String(value ?? "")
            .trim()
            .toLocaleUpperCase("pt-PT")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    /* ------------------------------------------------------------
       FOLHAS ANEXAS (viaturas além das linhas da tabela)
       ------------------------------------------------------------ */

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

            // Cabeçalho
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

            // Linhas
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

    /* ------------------------------------------------------------
       PDF NÃO EDITÁVEL (flatten)
       O pdf-lib só consegue "achatar" um campo que tenha aparência.
       Os campos do modelo que ficaram vazios e sem aparência recebem
       uma (vazia); campos de outros tipos sem aparência (ex.: assinatura
       digital) são removidos — no papel assina-se à mão.
       ------------------------------------------------------------ */

    function flattenForm(form, fonts) {
        const { PDFTextField, PDFCheckBox, PDFRadioGroup, PDFRef, PDFDict, PDFName } = root.PDFLib;
        const isToggle = field => field instanceof PDFCheckBox || field instanceof PDFRadioGroup;

        /** A mesma verificação que o pdf-lib faz antes de achatar um widget. */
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
                return false;   // sem aparência nenhuma
            }
        }

        const ready = field => field.acroField.getWidgets().every(widget => canFlatten(field, widget));
        const isChecked = field => {
            try { return field instanceof PDFCheckBox ? field.isChecked() : Boolean(field.getSelected?.()); }
            catch (_) { return false; }
        };

        // Aparência vazia (ex.: caixa por assinalar sem estado "Off"): no papel fica igual.
        // Nota: o removeField do pdf-lib faz a mesma verificação e falharia nestes campos.
        const context = form.doc.context;
        const blank = widget => {
            const rect = widget.getRectangle();
            const stream = context.formXObject([], {
                BBox: context.obj([0, 0, Math.abs(rect.width), Math.abs(rect.height)])
            });
            widget.setNormalAppearance(context.register(stream));
        };

        // Vários widgets do modelo têm o retângulo invertido (canto superior primeiro,
        // altura negativa). Os leitores normalizam-no, mas o flatten do pdf-lib desenha
        // a aparência a partir desse canto: o visto ficava uma caixa acima do sítio.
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

        // Os leitores de PDF mostram um fundo claro atrás das caixas de seleção,
        // que se perde ao achatar. Guarda-se onde estão para o desenhar depois.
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

            // Só se gera aparência para campos com conteúdo. Num campo vazio, a
            // aparência gerada pinta o fundo/contorno do campo (faixas brancas
            // por cima da tabela); fica antes uma aparência vazia, como no papel.
            try {
                if (field instanceof PDFTextField && hasText(field)) field.updateAppearances(fonts.regular);
                else if (isToggle(field) && isChecked(field)) field.defaultUpdateAppearances();
            } catch (error) {
                console.warn(`[Cartrack PDF] Não foi possível gerar a aparência de ${field.getName()}:`, error);
            }

            field.acroField.getWidgets().forEach(widget => {
                if (!canFlatten(field, widget)) blank(widget);
            });
        });

        form.flatten({ updateFieldAppearances: false });

        // Fundo claro das caixas, por cima do que o flatten desenhou mas em modo
        // "Multiply": tinge o branco da caixa e o visto continua preto e visível.
        const { rgb, BlendMode } = root.PDFLib;
        shades.forEach(({ page, rect: { x, y, width, height } }) => {
            page.drawRectangle({ x, y, width, height, color: rgb(0.91, 0.92, 0.97), blendMode: BlendMode.Multiply });
        });
    }

    /* ------------------------------------------------------------
       PREENCHIMENTO
       ------------------------------------------------------------ */

    /**
     * def:    modelo do registo (CTContractRegistry.get("fleet" | "carwatch" | "mota"))
     * values: { <chave>: texto, vehicles: [{ matricula, marca, modelo, ano, cor }] }
     * bytes:  ArrayBuffer do PDF original
     *
     * options: { editable: true } mantém o formulário editável (sem flatten).
     *
     * Devolve { bytes: Uint8Array, annexPages, vehicleCount, editable }.
     */
    async function fill(def, values, bytes, { editable = false } = {}) {
        const { PDFDocument, StandardFonts } = root.PDFLib;

        const pdf = await PDFDocument.load(bytes);
        const form = pdf.getForm();
        const fonts = {
            regular: await pdf.embedFont(StandardFonts.Helvetica),
            bold: await pdf.embedFont(StandardFonts.HelveticaBold)
        };

        // Falha logo se o modelo PDF não tiver os campos esperados.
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

            // Alguns modelos têm campos com o retângulo invertido (canto superior
            // primeiro): a aparência gerada ficaria fora do campo. Normaliza-o.
            if (rect.width < 0 || rect.height < 0) {
                widget.setRectangle({
                    x: Math.min(rect.x, rect.x + rect.width),
                    y: Math.min(rect.y, rect.y + rect.height),
                    width: Math.abs(rect.width),
                    height: Math.abs(rect.height)
                });
            }

            // Campo de várias linhas (ex.: Comentários): quebra o texto e reduz a letra até caber.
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

        /** Assinala ou desmarca uma caixa (usa as aparências do próprio modelo). */
        function check(name, on) {
            need(name);
            const checkbox = form.getCheckBox(name);
            if (on) checkbox.check(); else checkbox.uncheck();
        }

        // Campos do cliente e datas
        Object.entries(def.textFields).forEach(([fieldName, key]) => {
            setText(fieldName, values[key] ?? "", def.fontSize);
        });

        // Campos calculados pelo modelo (ex.: quadro de preços, horas dos alertas).
        if (def.formTexts) {
            Object.entries(def.formTexts(values)).forEach(([fieldName, text]) => {
                setText(fieldName, text, def.fontSize);
            });
        }

        // Caixas do modelo (ex.: opção de fidelização, tipo de instalação).
        if (def.formChecks) {
            Object.entries(def.formChecks(values)).forEach(([fieldName, on]) => check(fieldName, on));
        }

        // Adicionais nas linhas livres "Outros" dos periféricos.
        const others = values.otherExtras || [];

        if (others.length > (def.otherExtraSlots || []).length) {
            throw new Error("Há mais serviços adicionais do que linhas \"Outros\" no PDF.");
        }

        others.forEach((extra, index) => {
            const [labelField, valueField] = def.otherExtraSlots[index];
            setText(labelField, extra.label, def.fontSize, { align: "right" });
            setText(valueField, extra.value, def.fontSize);
        });

        // Contactos de emergência (só as linhas que existem no PDF).
        if (def.emergencyContacts) {
            (values.emergencyContacts || [])
                .slice(0, def.emergencyContacts.rows)
                .forEach((contact, index) => {
                    Object.entries(def.emergencyContacts.columns).forEach(([key, pattern]) => {
                        setText(pattern.replace("{n}", String(index + 1)), contact[key] ?? "", def.fontSize);
                    });
                });
        }

        // Fidelização: assinala só a caixa do período escolhido.
        if (def.termCheckboxes && values.term) {
            Object.entries(def.termCheckboxes).forEach(([term, name]) => {
                need(name);
                const checkbox = form.getCheckBox(name);
                if (term === String(values.term)) checkbox.check(); else checkbox.uncheck();
            });
        }

        // Viaturas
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

            // Caixas da linha (tipologia/CAN/DID no Fleet; plano e tempo no Carwatch).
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

        // Só os campos preenchidos têm a aparência regenerada (o PDF abre igual
        // em qualquer leitor); os restantes ficam exatamente como no modelo.
        // Comprimido (por defeito): os campos passam a fazer parte da página e o
        // PDF deixa de ser editável. Editável: o formulário fica como no modelo.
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
