/*
 * Reads the holder's name (plus NIF and address when printed) from ID
 * documents: Cartão de Cidadão, passport, residence permit.
 * Two sources, in this order:
 *  1. the printed fields after "APELIDO(S) / SURNAME" and
 *     "NOME(S) / GIVEN NAME(S)" (keeps accents);
 *  2. the MRZ lines with "<<": CC (TD1) has SURNAMES<<NAMES on line 3,
 *     passport (TD3) has P<PRTSURNAMES<<NAMES on line 1. No accents; only
 *     used to fill in what the printed fields didn't give.
 * Nothing is stored or logged.
 */

(function (root) {
    "use strict";

    const fold = value => String(value || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();

    const SURNAME_LABEL = /apelido|surname/;
    // "NOME(S) / GIVEN NAME(S)" (CC) or "NOME / NAME" (residence permit).
    const GIVEN_LABEL = /given\s*name|\bnome\s*\(?s\)?|\bnomes?\s+propri|^\s*nomes?\s*(\/|$)|\/\s*names?\s*$/;

    // Words from other fields; a line containing one isn't a name.
    // Whole words only: "RICARDO" contains "card".
    const OTHER_LABELS = new RegExp("\\b(" + [
        "apelidos?", "surnames?", "given", "names?", "forenames?", "nomes?", "proprios?", "sexo", "sex", "altura", "height",
        "nacionalidade", "nationality", "nascimento", "birth", "data", "date", "validade", "expiry",
        "documento", "document", "filiacao", "parents", "assinatura", "signature", "cartao", "card",
        "citizen", "cidadao", "republica", "portuguesa", "portugal", "portuguese", "passaporte", "passport",
        "tipo", "type", "codigo", "code", "numero", "number", "emissao", "issue", "issuing", "autoridade",
        "authority", "local", "place", "identificacao", "fiscal", "tax", "utente", "seguranca", "social"
    ].join("|") + ")\\b");

    // Particles allowed inside a name ("DA", "DE", "E"…).
    const PARTICLES = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);

    // Name words: 2+ capitals (CC and passport are all caps) or capitalised
    // (the residence permit prints given names like "Anatiara Pinheiro").
    const isUpperWord = word => /^[A-ZÀ-ÖØ-Þ'’-]{2,}$/.test(word);
    const isTitleWord = word => /^[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'’-]{2,}$/.test(word);

    // An all-caps line only accepts all-caps words, so OCR junk like "Há" in
    // "Há VIEIRA MOREIRA" is dropped. A line without any all-caps word accepts
    // "Anatiara", "de", "da"…
    const nameWordTest = words => words.some(word => isUpperWord(word) && !PARTICLES.has(word))
        ? word => isUpperWord(word) || PARTICLES.has(word)
        : word => isTitleWord(word) || PARTICLES.has(word.toUpperCase());

    // Initial in the middle of a name ("QUINTINO D SILVA").
    const isInitial = word => /^[A-ZÀ-ÖØ-Þ]$/.test(word);

    // Returns the line as a name, or "". OCR junk at either end is trimmed
    // ("Há VIEIRA MOREIRA" -> "VIEIRA MOREIRA", "| Anatiara Pinheiro" ->
    // "ANATIARA PINHEIRO"); anything else that isn't a name word rejects the line.
    function asName(line) {
        const raw = String(line || "")
            .replace(/^[|¦!\s]+|[|¦!\s]+$/g, "")
            .replace(/[.,;:'"`´^~*_=>\-–—“”‘]+/g, " ")
            .trim();
        if (!raw || /[\d<\/|\\()[\]{}]/.test(raw)) return "";
        if (OTHER_LABELS.test(fold(raw))) return "";

        const words = raw.split(/\s+/).filter(Boolean);
        const isNameWord = nameWordTest(words);
        const isParticle = word => PARTICLES.has(word.toUpperCase());

        while (words.length && (!isNameWord(words[0]) || words[0].toUpperCase() === "E")) words.shift();
        while (words.length && (!isNameWord(words[words.length - 1]) || isParticle(words[words.length - 1]))) words.pop();

        if (!words.length || !words.every(word => isNameWord(word) || isInitial(word))) return "";
        if (words.join("").replace(/[^A-Za-zÀ-ÿ]/g, "").length < 2) return "";

        return words.join(" ").toLocaleUpperCase("pt-PT");
    }

    // Lines that already belong to the next fields (sex, height…) stop the search.
    const NEXT_FIELDS = /\b(sexo|sex|altura|height|nacionalidade|nationality|nascimento|birth)\b/;

    // Value after a label: rest of the line or one of the next 2 lines.
    // Returns { value, index } or null.
    function valueAfter(lines, labelRegex, exclude) {
        for (let i = 0; i < lines.length; i++) {
            const folded = fold(lines[i]);
            if (!labelRegex.test(folded)) continue;
            if (exclude && exclude.test(folded)) continue;

            // "APELIDO(S) / SURNAME  SILVA SANTOS": value on the same line.
            const sameLine = lines[i].replace(/^.*?(surname\s*(\(s\))?|given\s*names?\s*(\(s\))?|name\s*\(s\)|\/\s*names?\b)\s*/i, "");
            if (sameLine !== lines[i]) {
                const inline = asName(sameLine);
                if (inline) return { value: inline, index: i };
            }

            for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
                if (NEXT_FIELDS.test(fold(lines[j]))) break;
                const name = asName(lines[j]);
                if (name) return { value: name, index: j };
            }
        }
        return null;
    }

    // Given names when OCR mangled the "NOME(S) / GIVEN NAME(S)" label: the
    // first name-like line after the surname (up to 3 lines, before "SEXO…").
    function namesAfter(lines, index) {
        for (let j = index + 1; j < Math.min(lines.length, index + 4); j++) {
            if (NEXT_FIELDS.test(fold(lines[j]))) break;
            const name = asName(lines[j]);
            if (name) return name;
        }
        return "";
    }

    // MRZ

    function mrzLines(text) {
        return String(text || "")
            .split(/\r?\n/)
            .map(line => line
                .replace(/[«»]/g, "<<")
                .replace(/[‹›]/g, "<")
                .replace(/\s+/g, "")
                .toUpperCase())
            .filter(line => line.length >= 15 && /^[A-Z0-9<]+$/.test(line) && line.includes("<"));
    }

    // "SILVA<SANTOS<<JOAO<PEDRO<<<<" -> { surname, given }
    function splitMrzName(field) {
        const trimmed = field.replace(/<+[<K]*$/, "");
        const index = trimmed.indexOf("<<");
        if (index < 0) return null;

        const surname = trimmed.slice(0, index).replace(/<+/g, " ").trim();
        const given = trimmed.slice(index + 2).replace(/<+/g, " ").trim();

        if (!/^[A-Z ]+$/.test(surname + given) || !surname) return null;
        return { surname, given };
    }

    function parseMrz(text) {
        const lines = mrzLines(text);

        // Passport (TD3, 44 chars): "P<" + country + name on line 1.
        for (const line of lines) {
            const match = line.length >= 36 && line.match(/^P<[A-Z]{3}([A-Z<]{10,})$/);
            if (match) {
                const name = splitMrzName(match[1]);
                if (name) return { ...name, passport: true };
            }
        }

        // CC (TD1): the name line is only letters and "<" (the others have digits).
        for (const line of lines) {
            if (!/^[A-Z<]+$/.test(line) || !line.includes("<<")) continue;

            const name = splitMrzName(line);
            if (name) return { ...name, passport: false };
        }

        return null;
    }

    // NIF

    function isValidNif(value) {
        const digits = String(value || "");
        if (!/^\d{9}$/.test(digits)) return false;

        let sum = 0;
        for (let i = 0; i < 8; i++) sum += Number(digits[i]) * (9 - i);
        const check = 11 - (sum % 11);
        return (check >= 10 ? 0 : check) === Number(digits[8]);
    }

    // "Nº IDENTIFICAÇÃO FISCAL", "Nº IDENT. FISCAL" (residence permit), "NIF"…
    const NIF_LABEL = /identificacao fiscal|ident\.?\s*fiscal|\bnif\b|tax\s*(n|id)|contribuinte|\btin\b/;

    // Used to decide whether to re-read the document when the number didn't validate.
    const hasNifLabel = text => NIF_LABEL.test(fold(text));

    function parseNif(text) {
        const source = String(text || "");
        const folded = fold(source);
        const label = folded.search(NIF_LABEL);
        if (label < 0) return "";

        // First valid 9-digit number after the label. Standalone numbers first: the
        // 11-digit social security number can contain 9 digits that pass the check.
        const after = source.slice(label, label + 160);
        const standalone = after.match(/(?<!\d)\d{9}(?!\d)/g) || [];
        const spaced = after.match(/\d(?:[\s.]?\d){8}/g) || [];
        return [...standalone, ...spaced].map(value => value.replace(/\D/g, "")).find(isValidNif) || "";
    }

    // Address (residence permit, CC address proof, NIF certificate "Domicílio
    // fiscal"…). With a label: the lines after it up to the postal code. Without
    // one: the postal code line plus the line before it if it looks like a street.

    const POSTAL_RE = /\b(\d{4})\s*[-–]\s*(\d{3})\b\s*(.*)$/;
    const ADDRESS_LABEL = /\b(morada|endereco|address|domicilio(\s+fiscal)?|adresse)\b/;
    const STREET_HINT = /\b(rua|r\.|av\.?|avenida|travessa|tv\.?|largo|praca|estrada|lugar|bairro|urbanizacao|urb\.?|quinta|beco|calcada|alameda|rotunda|edificio|lote|n\.?\s*[º°o]|\d+)\b/;

    // Strips labels and edge punctuation, plus OCR junk from the card margin on
    // the left: "o AV. RAINHA…" -> "AV. RAINHA…" (a lone letter other than the
    // "R" of "R. …", or symbols).
    const cleanAddress = value => String(value || "")
        .replace(/^.*?\b(morada|endere[cç]o|address|domic[ií]lio(\s+fiscal)?|adresse)\b\s*(\/\s*\w+)?\s*[:\-–]?\s*/i, "")
        .replace(/\s+/g, " ")
        .replace(/^[,;:\s-]+|[,;:\s-]+$/g, "")
        .replace(/^(?:[^\sA-Za-zÀ-ÿ0-9]+|[A-QS-Za-qs-z])\s+(?=\S)/, "")
        .trim();

    // Postal code line without a locality (residence permit:
    // "AV. RAINHA SANTA ISABEL, Nº55 1A PATAIAS" / "2445-204"): the locality is
    // whatever comes after the last number on the street line.
    function splitLocality(street) {
        const match = street.match(/^(.*\d[\w°º.\/-]*)[\s,]+([A-Za-zÀ-ÿ'.-]{2,}(?:\s+[A-Za-zÀ-ÿ'.-]{2,}){0,2})$/);
        return match ? { street: match[1].replace(/[\s,]+$/, ""), locality: match[2] } : { street, locality: "" };
    }

    function parseAddress(text) {
        const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const result = (streetParts, postalLine) => {
            const match = postalLine.match(POSTAL_RE);
            // Only real text counts before the postal code (not an OCR "S ").
            const beforeRaw = cleanAddress(postalLine.slice(0, match.index));
            const before = beforeRaw.length > 2 ? beforeRaw : "";
            let street = cleanAddress([...streetParts, before].filter(Boolean).join(", "));
            let locality = match[3].replace(/[^A-Za-zÀ-ÿ\s.'-]/g, " ").replace(/\s+/g, " ").trim();

            if (!locality) ({ street, locality } = splitLocality(street));

            return {
                street: street.toLocaleUpperCase("pt-PT"),
                postalCode: `${match[1]}-${match[2]}`,
                locality: locality.toLocaleUpperCase("pt-PT")
            };
        };

        // 1. Labelled: up to 4 lines after it, until the postal code.
        for (let i = 0; i < lines.length; i++) {
            if (!ADDRESS_LABEL.test(fold(lines[i]))) continue;

            const parts = [];
            for (let j = i; j < Math.min(lines.length, i + 5); j++) {
                if (POSTAL_RE.test(lines[j])) return result(parts, j === i ? cleanAddress(lines[j]) : lines[j]);
                const part = cleanAddress(lines[j]);
                if (j > i && OTHER_LABELS.test(fold(part)) && !STREET_HINT.test(fold(part))) break;
                if (part) parts.push(part);
            }
        }

        // 2. No label: postal code line plus the previous one if it's a street.
        for (let i = 0; i < lines.length; i++) {
            const match = lines[i].match(POSTAL_RE);
            if (!match || !match[3].trim()) continue;

            const inline = cleanAddress(lines[i].slice(0, match.index));
            const previous = i > 0 && STREET_HINT.test(fold(lines[i - 1])) && !/\d{2}[./]\d{2}[./]\d{4}/.test(lines[i - 1])
                ? lines[i - 1] : "";
            if (!inline && !previous) continue;

            return result(previous ? [cleanAddress(previous)] : [], lines[i]);
        }

        return { street: "", postalCode: "", locality: "" };
    }

    /**
     * Returns { kind: "cc"|"passport"|"residence", name, partial, surname,
     * givenNames, nif, street, postalCode, locality, source }.
     * name ("GIVEN SURNAMES", uppercase) is only set when both parts were read;
     * otherwise name is "" and partial holds what was read (e.g. a poor read of
     * the CC front, which the back's MRZ completes later).
     */
    function parse(text) {
        if (isTaxCertificate(text)) return parseTaxCertificate(text);

        const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const folded = fold(text);

        const surnameHit = valueAfter(lines, SURNAME_LABEL, /given/);
        const givenHit = valueAfter(lines, GIVEN_LABEL, /apelido|surname/);
        const mrz = parseMrz(text);

        const visualSurname = surnameHit?.value || "";
        // Given names label unreadable: take the name line after the surname.
        const visualGiven = givenHit?.value || (surnameHit ? namesAfter(lines, surnameHit.index) : "");

        const surname = visualSurname || mrz?.surname || "";
        const givenNames = visualGiven || mrz?.given || "";
        const complete = Boolean(surname && givenNames);
        const joined = [givenNames, surname].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

        const passport = /passaporte|passport/.test(folded) || Boolean(mrz?.passport);
        // Residence permit (foreign nationals); has the NIF on the back.
        const residence = !passport && RESIDENCE_RE.test(folded);

        return {
            ...parseAddress(text),
            kind: passport ? "passport" : residence ? "residence" : "cc",
            name: complete ? joined : "",
            partial: complete ? "" : joined,
            surname,
            givenNames,
            nif: passport ? "" : parseNif(text),
            source: visualSurname || visualGiven ? (mrz ? "visual+mrz" : "visual") : (mrz ? "mrz" : "")
        };
    }

    const RESIDENCE_RE = /autorizacao de residencia|titulo de residencia|cartao de residencia|residence permit|residence card|permis de sejour|titre de sejour/;

    // NIF certificate from the tax office, for clients without Portuguese ID:
    // "certifica que <NAME>", "NIF <number>". It may name a representative with
    // another NIF; the client's is the one that repeats.
    const isTaxCertificate = text =>
        /autoridade tributaria|servico de financas|finance service|portaldasfinancas/.test(fold(text)) &&
        /\bnif\b|contribuinte|tax identification/.test(fold(text));

    function parseTaxCertificate(text) {
        const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);

        let name = "";
        for (let i = 0; i < lines.length && !name; i++) {
            if (!/certifica que|certifies that/.test(fold(lines[i]))) continue;
            for (let j = i + 1; j < Math.min(lines.length, i + 4) && !name; j++) name = asName(lines[j]);
        }

        // Most repeated NIF (a representative's appears only once).
        const counts = new Map();
        (String(text).match(/\b\d{9}\b/g) || []).filter(isValidNif)
            .forEach(nif => counts.set(nif, (counts.get(nif) || 0) + 1));
        const nif = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";

        // Different text order: the name usually sits right before "NIF <client's number>".
        if (!name && nif) {
            const index = lines.findIndex(line => /\bnif\b/i.test(line) && line.includes(nif));
            for (let j = index - 1; j >= Math.max(0, index - 3) && !name; j--) name = asName(lines[j]);
        }

        return {
            ...parseAddress(text),   // "Domicílio fiscal"
            kind: "nif", name: name.split(" ").length >= 2 ? name : "", partial: "", surname: "", givenNames: "", nif, source: "tax"
        };
    }

    // Buyer on a declaration (e.g. a dealer purchase declaration,
    // "em nome de: Nome: … Morada: … Contribuinte: …").
    // Returns { name, nif, street, postalCode, locality } or null.

    function parseHolder(text) {
        const source = String(text || "");
        if (!/em nome de|adquirente|comprador|titular/.test(fold(source))) return null;

        const lines = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const valueOf = regex => {
            const index = lines.findIndex(line => regex.test(fold(line)));
            if (index < 0) return { value: "", index };
            const inline = lines[index].replace(/^[^:]*:\s*/, "").trim();
            return { value: inline && inline !== lines[index] ? inline : (lines[index + 1] || ""), index };
        };

        const nameHit = valueOf(/^nome\s*:/);
        const name = asName(nameHit.value);
        if (!name || name.split(" ").length < 2) return null;

        const addressHit = valueOf(/^morada\s*:/);
        let street = addressHit.value.replace(/\s+/g, " ").trim();
        let postalCode = "";
        let locality = "";

        // Postal code on the address line or the next one.
        const postalLines = [addressHit.value, lines[addressHit.index + 1] || ""];
        for (const line of postalLines) {
            const match = line.match(/\b(\d{4})\s*-\s*(\d{3})\s+(.+)$/);
            if (match) {
                postalCode = `${match[1]}-${match[2]}`;
                locality = match[3].trim();
                if (line === addressHit.value) street = line.slice(0, match.index).replace(/[,\s-]+$/, "").trim();
                break;
            }
        }

        const nifText = valueOf(/^(contribuinte|nif|n\.?\s*º?\s*contribuinte)\b/).value;
        const nif = (nifText.replace(/\D/g, "").match(/\d{9}/) || [""])[0];

        return {
            name,
            nif: isValidNif(nif) ? nif : "",
            street: street.toLocaleUpperCase("pt-PT"),
            postalCode,
            locality: locality.toLocaleUpperCase("pt-PT")
        };
    }

    root.CTIdentityParser = { parse, parseMrz, parseHolder, parseAddress, isTaxCertificate, isValidNif, hasNifLabel };

})(globalThis);
