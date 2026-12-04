// Parses vehicle tables (PDF, Word, TXT) with Marca, Matrícula, Ano,
// Mês (optional), Modelo/Designação and Cor columns in any order.
// Uses the header column positions and falls back to reading each row by
// its tokens. Throws an Error with a user-facing message when it can't.

(function (root) {
    "use strict";

    const { toUpperText, compactPlate, formatPlate } = root.CTFormat;

    const HEADER_COLUMNS = [
        { field: "marca", regex: /\bmarca\b/ },
        { field: "matricula", regex: /\bmatricula\b|\bregisto\b/ },
        { field: "ano", regex: /\bano\b/ },
        { field: "mes", regex: /\bmes\b/ },
        { field: "modelo", regex: /\bmodelo\b|\bdesignacao\b/ },
        { field: "cor", regex: /\bcor\b/ }
    ];

    const REQUIRED_COLUMNS = ["marca", "matricula", "ano", "modelo", "cor"];

    const normalizeHeader = value =>
        String(value || "")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase();

    // 00-AA-00 and AA-00-AA only.
    const isListPlate = value =>
        /^(?:\d{2}[A-Z]{2}\d{2}|[A-Z]{2}\d{2}[A-Z]{2})$/.test(compactPlate(value));

    // Finds the header row and each column's offset.
    function findHeader(lines) {
        for (let index = 0; index < lines.length; index++) {
            const normalized = normalizeHeader(lines[index]);
            const columns = [];

            for (const definition of HEADER_COLUMNS) {
                const match = normalized.match(definition.regex);
                if (match) columns.push({ field: definition.field, start: match.index });
            }

            const fields = columns.map(column => column.field);

            if (REQUIRED_COLUMNS.every(field => fields.includes(field))) {
                columns.sort((a, b) => a.start - b.start);
                return { lineIndex: index, columns };
            }
        }

        return null;
    }

    function sliceColumns(line, columns) {
        const values = {};

        columns.forEach((column, index) => {
            const end = columns[index + 1] ? columns[index + 1].start : line.length;
            values[column.field] = String(line.slice(column.start, end) || "").trim();
        });

        return values;
    }

    // Fallback: MARCA MATRÍCULA ANO [MÊS] MODELO… COR
    function parseRowByTokens(line) {
        const tokens = String(line || "").replace(/\t/g, " ").trim().split(/\s+/).filter(Boolean);

        if (tokens.length < 5) return null;

        const plateIndex = tokens.findIndex(token => isListPlate(token));
        if (plateIndex <= 0) return null;

        const yearIndex = tokens.findIndex((token, index) =>
            index > plateIndex && /^(?:19|20)\d{2}$/.test(token)
        );
        if (yearIndex === -1) return null;

        const make = tokens.slice(0, plateIndex).join(" ");

        let modelStart = yearIndex + 1;

        // The month may sit between the year and the model.
        if (tokens[modelStart] && /^(?:[1-9]|1[0-2])$/.test(tokens[modelStart])) {
            modelStart++;
        }

        const remaining = tokens.slice(modelStart);
        if (!make || remaining.length < 2) return null;

        const colour = remaining[remaining.length - 1];
        const model = remaining.slice(0, -1).join(" ");
        if (!model) return null;

        return { marca: make, matricula: tokens[plateIndex], ano: tokens[yearIndex], modelo: model, cor: colour };
    }

    // Returns [{ marca, matricula, ano, modelo, cor }].
    function parse(text) {
        const source = String(text || "")
            .replace(/\u0000/g, "")
            .replace(/\r\n?/g, "\n")
            .replace(/\u00a0/g, " ");

        // Keep inner spaces, column offsets depend on them.
        const lines = source.split("\n").map(line => line.trim()).filter(Boolean);

        const header = findHeader(lines);

        if (!header) {
            throw new Error(
                "Não foi possível identificar os cabeçalhos da listagem. " +
                "É necessário reconhecer Marca, Matrícula, Ano, Modelo e Cor."
            );
        }

        const vehicles = [];

        for (let index = header.lineIndex + 1; index < lines.length; index++) {
            const line = lines[index];

            if (/^\[p[aá]gina\s+\d+\]$/i.test(line)) continue;

            let values = sliceColumns(line, header.columns);
            let plate = values.matricula || "";

            if (!isListPlate(plate)) {
                const fallback = parseRowByTokens(line);
                if (!fallback) continue;

                values = { ...values, ...fallback };
                plate = fallback.matricula;
            }

            if (!isListPlate(plate)) continue;

            const year = String(values.ano || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
            if (!year) continue;

            const vehicle = {
                marca: toUpperText(values.marca),
                matricula: formatPlate(plate),
                ano: year,
                modelo: toUpperText(values.modelo),
                cor: toUpperText(values.cor)
            };

            if (!vehicle.marca || !vehicle.modelo) continue;

            // Same plate twice in one file: merge the missing fields.
            const existing = vehicles.find(item =>
                compactPlate(item.matricula) === compactPlate(vehicle.matricula)
            );

            if (existing) {
                for (const field of ["marca", "ano", "modelo", "cor"]) {
                    if (!existing[field] && vehicle[field]) existing[field] = vehicle[field];
                }
            } else {
                vehicles.push(vehicle);
            }
        }

        if (!vehicles.length) {
            throw new Error(
                "A listagem foi identificada, mas não foram encontradas viaturas completas. " +
                "Confirma se o PDF tem texto selecionável ou se necessita de OCR."
            );
        }

        return vehicles;
    }

    root.CTVehicleListParser = { parse };

})(globalThis);
