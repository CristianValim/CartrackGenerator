// Reads the Certidão Permanente (company registry certificate): company
// name, NIPC (validated), manager (GERÊNCIA section), registered address,
// postal code, locality, parish, municipality, district and country.
// Each field comes back as { value, evidence }. contract-form.js fills the form.

(function (root) {
    "use strict";

    // Text clean-up

    function normalizeText(text) {
        return String(text || "")
            .replace(/\u0000/g, "")
            .replace(/\r\n?/g, "\n")
            .replace(/\u00a0/g, " ")
            .replace(/[ \t]+/g, " ")
            .trim();
    }

    function normalizeLines(text) {
        return normalizeText(text)
            .split("\n")
            .map(line => line.trim())
            .filter(Boolean);
    }

    function cleanText(value) {
        return String(value || "")
            .replace(/^\s*[:：\-–|]+\s*/, "")
            .replace(/\s+/g, " ")
            .replace(/[;,|]+\s*$/, "")
            .trim();
    }

    function normalizeLabel(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }

    // Values next to labels, on the same line or the next one:
    //   Firma: EMPRESA LDA
    //   NIPC: 519049004

    function findLabelValue(lines, labels, options = {}) {
        const normalizedLabels = labels.map(normalizeLabel);

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            const match = line.match(
                /^\s*([^:：]+?)\s*[:：]\s*(.*?)\s*$/
            );

            if (!match) continue;

            const label = normalizeLabel(match[1]);

            if (!normalizedLabels.includes(label)) {
                continue;
            }

            let value = cleanText(match[2]);

            if (!value && options.nextLine !== false) {
                const nextLine = lines[i + 1];

                if (nextLine && !/^[^:：]{1,50}\s*[:：]/.test(nextLine)) {
                    value = cleanText(nextLine);
                }
            }

            if (value) {
                return {
                    value,
                    evidence: line
                };
            }
        }

        return null;
    }

    // Company name (Firma)

    function extractCompany(lines) {
        const found = findLabelValue(
            lines,
            ["Firma", "Denominação social"]
        );

        if (!found) return null;

        return {
            value: found.value,
            evidence: found.evidence
        };
    }

    function extractNif(lines) {
        const found = findLabelValue(
            lines,
            ["NIPC", "NIF", "Número de identificação fiscal"]
        );

        if (!found) return null;

        const match = found.value.match(/\b\d{9}\b/);

        if (!match || !root.CTValidators.isValidPortugueseNif(match[0])) {
            return null;
        }

        return {
            value: match[0],
            evidence: found.evidence
        };
    }

    // Manager. Only taken from the GERÊNCIA section (or the governing bodies
    // block), never from names found elsewhere in the document.

    function extractManager(lines) {
        const normalized = lines.map(line => cleanText(line));
        const sectionStart = /^(?:ger[eê]ncia|[óo]rg[aã]os\s+sociais|[óo]rg[aã]o\(s\)\s+designado\(s\))\s*[:：]?\s*(.*)$/i;

        for (let i = 0; i < normalized.length; i++) {
            const sectionMatch = normalized[i].match(sectionStart);
            if (!sectionMatch) continue;

            const sameLine = sectionMatch[1] || "";
            const sameLineName = sameLine.match(
                /(?:Nome(?:\s*\/\s*Firma)?\s*[:：]\s*)(.+?)(?=\s+NIF\/NIPC\s*:|$)/i
            );
            if (sameLineName && isPlausiblePersonName(sameLineName[1])) {
                return { value: cleanText(sameLineName[1]), evidence: normalized[i] };
            }

            for (let j = i + 1; j < Math.min(i + 16, normalized.length); j++) {
                const line = normalized[j];
                if (/^(capital|forma de obrigar|objeto|objecto|sede|matr[ií]cula|inscri[cç][aã]o|firma|s[oó]cios e quotas)\s*[:：]?$/i.test(line)) break;
                const nameMatch = line.match(/^\s*Nome(?:\s*\/\s*Firma)?\s*[:：]\s*(.+?)\s*$/i);
                if (nameMatch && isPlausiblePersonName(nameMatch[1])) {
                    return { value: cleanText(nameMatch[1]), evidence: line };
                }
            }
        }

        // Fallback stays inside the GERÊNCIA block.
        const fullText = normalized.join("\n");
        const block = fullText.match(/GER[ÊE]NCIA\s*[:：]?\s*([\s\S]{0,500})/i);
        if (block) {
            const match = block[1].match(/Nome(?:\s*\/\s*Firma)?\s*[:：]\s*([^\r\n]+?)(?=\s+NIF\/NIPC\s*:|$)/i);
            if (match && isPlausiblePersonName(match[1])) {
                return { value: cleanText(match[1]), evidence: match[0] };
            }
        }
        return null;
    }
    function isPlausiblePersonName(value) {
        const name = cleanText(value);

        if (!name || name.length < 5 || name.length > 120) {
            return false;
        }

        if (/\d/.test(name)) return false;

        if (
            /\b(LDA|UNIPESSOAL|LIMITADA|SA|S\.A\.|SOCIEDADE|GERÊNCIA|GERENCIA)\b/i.test(name)
        ) {
            return false;
        }

        return name.split(/\s+/).length >= 2;
    }

    // Registered address: from "Sede:" up to the next administrative field.

    function extractStreet(lines) {
        const found = findLabelValue(
            lines,
            ["Sede", "Morada da sede"]
        );

        if (!found) return null;

        let value = found.value;

        // OCR sometimes repeats the label inside the value
        // ("Sede: Morada: Morada: Herdade..."). Only leading repeats are removed.
        value = value.replace(/^(?:(?:Morada(?:\s+da\s+sede)?|Sede)\s*[:：]\s*)+/i, "");

        // Drop administrative fields that ended up on the same line.
        value = value
            .replace(/\s+(Distrito|Concelho|Freguesia|Código Postal)\s*[:：].*$/i, "")
            .trim();

        if (!value || value.length < 5) {
            return null;
        }

        return {
            value,
            evidence: found.evidence
        };
    }

    // Postal code: "4730-581", "4730 - 581 Soutelo", "4730 581 Soutelo".

    function extractPostalCode(lines) {
        const found = findLabelValue(
            lines,
            ["Código Postal", "Codigo Postal", "CP"]
        );

        const sources = found
            ? [found.value]
            : lines;

        for (const source of sources) {
            const match = source.match(
                /\b(\d{4})\s*[- ]\s*(\d{3})\b/
            );

            if (match) {
                return {
                    value: `${match[1]}-${match[2]}`,
                    evidence: found?.evidence || source
                };
            }
        }

        // Some certificates have the postal code without a label.
        for (const line of lines) {
            const match = line.match(
                /\b(\d{4})\s*[- ]\s*(\d{3})\b/
            );

            if (match) {
                return {
                    value: `${match[1]}-${match[2]}`,
                    evidence: line
                };
            }
        }

        return null;
    }

    // Administrative fields

    function extractAdministrativeField(lines, labels) {
        const found = findLabelValue(lines, labels);

        if (!found) return null;

        return {
            value: found.value,
            evidence: found.evidence
        };
    }

    // Locality: text after the postal code, then the Localidade label, then Local.

    function cleanLocality(value) {
        return cleanText(value)
            // Some certificates put phone numbers on the locality line; strip them.
            .replace(/\s*[,;|]?\s*\b(?:Tel(?:efone)?\.?|Fax\.?|Telem[oó]vel|Telemóvel|E-?mail)\b[\s\S]*$/i, "")
            .replace(/[\s,;|.:-]+$/g, "")
            .trim();
    }

    function extractLocality(lines) {
        for (const line of lines) {
            const match = line.match(
                /\b\d{4}\s*[- ]\s*\d{3}\s+(.+?)\s*$/
            );

            if (match) {
                const locality = cleanLocality(match[1]);

                if (
                    locality &&
                    !/^(concelho|freguesia|distrito)\b/i.test(locality)
                ) {
                    return {
                        value: locality,
                        evidence: line
                    };
                }
            }
        }

        const labelled = extractAdministrativeField(
            lines,
            ["Localidade", "Local"]
        );

        if (!labelled) return null;

        const locality = cleanLocality(labelled.value);
        return locality ? { ...labelled, value: locality } : null;
    }

    // Full parse

    function parse(text) {
        const lines = normalizeLines(text);

        if (!lines.length) {
            throw new Error(
                "Não existe texto extraído para analisar."
            );
        }

        const candidates = {
            company: extractCompany(lines),
            nif: extractNif(lines),
            manager: extractManager(lines),
            street: extractStreet(lines),
            postalCode: extractPostalCode(lines),
            locality: extractLocality(lines),

            parish: extractAdministrativeField(
                lines,
                ["Freguesia"]
            ),

            municipality: extractAdministrativeField(
                lines,
                ["Concelho", "Município", "Municipio"]
            ),

            district: extractAdministrativeField(
                lines,
                ["Distrito"]
            ),

            country: {
                value: "Portugal",
                evidence: "País definido pelo tipo de certidão e morada portuguesa."
            }
        };

        // Drop fields that weren't found.
        Object.keys(candidates).forEach(key => {
            if (!candidates[key]?.value) {
                delete candidates[key];
            }
        });

        return candidates;
    }

    root.CTCertificateParser = { parse, cleanText };

})(globalThis);
