/* ============================================================
   CARTRACK — DOCUMENTOS / CARTÃO DE CIDADÃO E PASSAPORTE

   Extrai o nome do titular (e o NIF, se estiver no verso do CC)
   a partir do texto lido (PDF, fotografia com OCR, etc.).

   Duas fontes, por esta ordem:
   1. Zona visual: as linhas a seguir a "APELIDO(S) / SURNAME" e
      "NOME(S) / GIVEN NAME(S)" (mantém os acentos).
   2. Zona de leitura ótica (MRZ), as linhas com "<<":
      - CC (TD1, 3 linhas): a 3.ª linha é APELIDOS<<NOMES;
      - Passaporte (TD3, 2 linhas): P<PRTAPELIDOS<<NOMES na 1.ª.
      Sem acentos; serve para completar o que faltar na zona visual.

   Função pura (sem DOM). PRIVACIDADE: nada é guardado nem
   registado na consola.

   Global exposto: CTIdentityParser
   ============================================================ */

(function (root) {
    "use strict";

    const fold = value => String(value || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();

    const SURNAME_LABEL = /apelido|surname/;
    // "NOME(S) / GIVEN NAME(S)" (CC) ou "NOME / NAME" (Título de Residência).
    const GIVEN_LABEL = /given\s*name|\bnome\s*\(?s\)?|\bnomes?\s+propri|^\s*nomes?\s*(\/|$)|\/\s*names?\s*$/;

    // Palavras inteiras de outros campos: uma linha com elas não é um nome
    // (palavras inteiras: "RICARDO" contém "card").
    const OTHER_LABELS = new RegExp("\\b(" + [
        "apelidos?", "surnames?", "given", "names?", "forenames?", "nomes?", "proprios?", "sexo", "sex", "altura", "height",
        "nacionalidade", "nationality", "nascimento", "birth", "data", "date", "validade", "expiry",
        "documento", "document", "filiacao", "parents", "assinatura", "signature", "cartao", "card",
        "citizen", "cidadao", "republica", "portuguesa", "portugal", "portuguese", "passaporte", "passport",
        "tipo", "type", "codigo", "code", "numero", "number", "emissao", "issue", "issuing", "autoridade",
        "authority", "local", "place", "identificacao", "fiscal", "tax", "utente", "seguranca", "social"
    ].join("|") + ")\\b");

    // Partículas válidas no meio de um nome ("DA", "DE", "E"…).
    const PARTICLES = new Set(["DA", "DE", "DO", "DAS", "DOS", "E"]);

    /**
     * Palavra de nome: 2+ letras maiúsculas (o CC e o passaporte escrevem
     * tudo em maiúsculas) ou com só a inicial maiúscula (o Título de
     * Residência escreve os nomes próprios assim: "Anatiara Pinheiro").
     */
    const isUpperWord = word => /^[A-ZÀ-ÖØ-Þ'’-]{2,}$/.test(word);
    const isTitleWord = word => /^[A-ZÀ-ÖØ-Þ][a-zß-öø-ÿ'’-]{2,}$/.test(word);

    /**
     * Uma linha em maiúsculas só aceita palavras em maiúsculas (o lixo do
     * OCR "Há" em "Há VIEIRA MOREIRA" não conta); uma linha sem nenhuma
     * palavra em maiúsculas aceita "Anatiara", "de", "da"…
     */
    const nameWordTest = words => words.some(word => isUpperWord(word) && !PARTICLES.has(word))
        ? word => isUpperWord(word) || PARTICLES.has(word)
        : word => isTitleWord(word) || PARTICLES.has(word.toUpperCase());

    /** Inicial no meio do nome ("QUINTINO D SILVA"). */
    const isInitial = word => /^[A-ZÀ-ÖØ-Þ]$/.test(word);

    /**
     * Linha que parece um nome. Tira o lixo do OCR nas pontas
     * ("Há VIEIRA MOREIRA" -> "VIEIRA MOREIRA", "É A PEDRO MIGUEL" ->
     * "PEDRO MIGUEL", "| Anatiara Pinheiro" -> "ANATIARA PINHEIRO"); se
     * sobrar alguma palavra que não seja de nome (ou inicial no meio),
     * a linha é rejeitada. Devolve "" se não for um nome.
     */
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

    // Linhas que já são dos campos seguintes (sexo, altura…): param a procura.
    const NEXT_FIELDS = /\b(sexo|sex|altura|height|nacionalidade|nationality|nascimento|birth)\b/;

    /**
     * Valor a seguir a um rótulo: no resto da linha ou numa das 2 linhas
     * seguintes. Devolve { value, index } (index = linha do valor) ou null.
     */
    function valueAfter(lines, labelRegex, exclude) {
        for (let i = 0; i < lines.length; i++) {
            const folded = fold(lines[i]);
            if (!labelRegex.test(folded)) continue;
            if (exclude && exclude.test(folded)) continue;

            // "APELIDO(S) / SURNAME  SILVA SANTOS": o valor na mesma linha.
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

    /**
     * Nomes próprios quando o rótulo "NOME(S) / GIVEN NAME(S)" saiu
     * ilegível no OCR: a primeira linha com nome depois do apelido
     * (até 3 linhas, antes de "SEXO / NACIONALIDADE…").
     */
    function namesAfter(lines, index) {
        for (let j = index + 1; j < Math.min(lines.length, index + 4); j++) {
            if (NEXT_FIELDS.test(fold(lines[j]))) break;
            const name = asName(lines[j]);
            if (name) return name;
        }
        return "";
    }

    /* ------------------------------------------------------------
       MRZ
       ------------------------------------------------------------ */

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

    /** "SILVA<SANTOS<<JOAO<PEDRO<<<<" -> { surname, given } */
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

        // Passaporte (TD3, 44 caracteres): "P<" + país + nome na 1.ª linha.
        for (const line of lines) {
            const match = line.length >= 36 && line.match(/^P<[A-Z]{3}([A-Z<]{10,})$/);
            if (match) {
                const name = splitMrzName(match[1]);
                if (name) return { ...name, passport: true };
            }
        }

        // CC (TD1): a linha do nome só tem letras e "<" (as outras têm números).
        for (const line of lines) {
            if (!/^[A-Z<]+$/.test(line) || !line.includes("<<")) continue;

            const name = splitMrzName(line);
            if (name) return { ...name, passport: false };
        }

        return null;
    }

    /* ------------------------------------------------------------
       NIF (verso do CC)
       ------------------------------------------------------------ */

    function isValidNif(value) {
        const digits = String(value || "");
        if (!/^\d{9}$/.test(digits)) return false;

        let sum = 0;
        for (let i = 0; i < 8; i++) sum += Number(digits[i]) * (9 - i);
        const check = 11 - (sum % 11);
        return (check >= 10 ? 0 : check) === Number(digits[8]);
    }

    // "Nº IDENTIFICAÇÃO FISCAL", "Nº IDENT. FISCAL" (Título de Residência), "NIF"…
    const NIF_LABEL = /identificacao fiscal|ident\.?\s*fiscal|\bnif\b|tax\s*(n|id)|contribuinte|\btin\b/;

    /** O texto tem o rótulo do NIF (para reler o documento se o número não validar). */
    const hasNifLabel = text => NIF_LABEL.test(fold(text));

    function parseNif(text) {
        const source = String(text || "");
        const folded = fold(source);
        const label = folded.search(NIF_LABEL);
        if (label < 0) return "";

        // Primeiro número de 9 algarismos válido logo a seguir ao rótulo:
        // primeiro os números isolados (o n.º da Segurança Social, com 11
        // algarismos, pode conter 9 seguidos que passem no controlo).
        const after = source.slice(label, label + 160);
        const standalone = after.match(/(?<!\d)\d{9}(?!\d)/g) || [];
        const spaced = after.match(/\d(?:[\s.]?\d){8}/g) || [];
        return [...standalone, ...spaced].map(value => value.replace(/\D/g, "")).find(isValidNif) || "";
    }

    /* ------------------------------------------------------------
       MORADA (Título de Residência, comprovativo de morada do CC,
       Certidão de NIF — "Domicílio fiscal"…)
       Rótulo "Morada / Endereço / Address / Domicílio" e as linhas
       seguintes até ao código postal; sem rótulo, a linha com o
       código postal e a anterior, se parecer uma rua.
       ------------------------------------------------------------ */

    const POSTAL_RE = /\b(\d{4})\s*[-–]\s*(\d{3})\b\s*(.*)$/;
    const ADDRESS_LABEL = /\b(morada|endereco|address|domicilio(\s+fiscal)?|adresse)\b/;
    const STREET_HINT = /\b(rua|r\.|av\.?|avenida|travessa|tv\.?|largo|praca|estrada|lugar|bairro|urbanizacao|urb\.?|quinta|beco|calcada|alameda|rotunda|edificio|lote|n\.?\s*[º°o]|\d+)\b/;

    /**
     * Texto da morada sem rótulos nem pontuação nas pontas. Tira também
     * o lixo do OCR à esquerda (margem do cartão): "o AV. RAINHA…" ->
     * "AV. RAINHA…" (uma letra solta, exceto "R" de "R. …", ou símbolos).
     */
    const cleanAddress = value => String(value || "")
        .replace(/^.*?\b(morada|endere[cç]o|address|domic[ií]lio(\s+fiscal)?|adresse)\b\s*(\/\s*\w+)?\s*[:\-–]?\s*/i, "")
        .replace(/\s+/g, " ")
        .replace(/^[,;:\s-]+|[,;:\s-]+$/g, "")
        .replace(/^(?:[^\sA-Za-zÀ-ÿ0-9]+|[A-QS-Za-qs-z])\s+(?=\S)/, "")
        .trim();

    /**
     * Linha do código postal sem localidade (Título de Residência:
     * "AV. RAINHA SANTA ISABEL, Nº55 1A PATAIAS" / "2445-204"): a
     * localidade são as palavras depois do último número da rua.
     */
    function splitLocality(street) {
        const match = street.match(/^(.*\d[\w°º.\/-]*)[\s,]+([A-Za-zÀ-ÿ'.-]{2,}(?:\s+[A-Za-zÀ-ÿ'.-]{2,}){0,2})$/);
        return match ? { street: match[1].replace(/[\s,]+$/, ""), locality: match[2] } : { street, locality: "" };
    }

    function parseAddress(text) {
        const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const result = (streetParts, postalLine) => {
            const match = postalLine.match(POSTAL_RE);
            // Antes do código postal só conta texto a sério (não "S " do OCR).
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

        // 1. Com rótulo: até 4 linhas a seguir, até à do código postal.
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

        // 2. Sem rótulo: a linha com o código postal e a anterior, se for uma rua.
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

    /* ------------------------------------------------------------
       PRINCIPAL
       ------------------------------------------------------------ */

    /**
     * Devolve { kind: "cc"|"passport", name, partial, surname, givenNames, nif, source }.
     * name = "NOMES APELIDOS" em maiúsculas, só quando há nomes próprios E
     * apelidos; com só uma das partes, name = "" e partial = a parte lida
     * (ex.: frente do CC mal lida — o verso completa-o pela MRZ).
     */
    function parse(text) {
        if (isTaxCertificate(text)) return parseTaxCertificate(text);

        const lines = String(text || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const folded = fold(text);

        const surnameHit = valueAfter(lines, SURNAME_LABEL, /given/);
        const givenHit = valueAfter(lines, GIVEN_LABEL, /apelido|surname/);
        const mrz = parseMrz(text);

        const visualSurname = surnameHit?.value || "";
        // Rótulo dos nomes próprios ilegível: a linha com nome a seguir ao apelido.
        const visualGiven = givenHit?.value || (surnameHit ? namesAfter(lines, surnameHit.index) : "");

        const surname = visualSurname || mrz?.surname || "";
        const givenNames = visualGiven || mrz?.given || "";
        const complete = Boolean(surname && givenNames);
        const joined = [givenNames, surname].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

        const passport = /passaporte|passport/.test(folded) || Boolean(mrz?.passport);
        // Título / Autorização de Residência (cidadãos estrangeiros): tem NIF no verso.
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

    /* ------------------------------------------------------------
       CERTIDÃO DE NIF (Autoridade Tributária)
       Cliente sem documento português: "certifica que <NOME>",
       "NIF <n.º>". Pode ter um representante (outro nome e outro
       NIF): o NIF do cliente é o que se repete (também aparece em
       "Nº Contribuinte" dos elementos para validação).
       ------------------------------------------------------------ */

    const RESIDENCE_RE = /autorizacao de residencia|titulo de residencia|cartao de residencia|residence permit|residence card|permis de sejour|titre de sejour/;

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

        // NIF mais repetido (o do representante aparece uma só vez).
        const counts = new Map();
        (String(text).match(/\b\d{9}\b/g) || []).filter(isValidNif)
            .forEach(nif => counts.set(nif, (counts.get(nif) || 0) + 1));
        const nif = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";

        // Ordem do texto diferente: o nome costuma estar logo antes de "NIF <n.º do cliente>".
        if (!name && nif) {
            const index = lines.findIndex(line => /\bnif\b/i.test(line) && line.includes(nif));
            for (let j = index - 1; j >= Math.max(0, index - 3) && !name; j--) name = asName(lines[j]);
        }

        return {
            ...parseAddress(text),   // "Domicílio fiscal"
            kind: "nif", name: name.split(" ").length >= 2 ? name : "", partial: "", surname: "", givenNames: "", nif, source: "tax"
        };
    }

    /* ------------------------------------------------------------
       TITULAR NUMA DECLARAÇÃO (ex.: declaração de compra do stand,
       "em nome de: Nome: … Morada: … Contribuinte: …").
       Devolve { name, nif, street, postalCode, locality } ou null.
       ------------------------------------------------------------ */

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

        // Código postal na própria linha da morada ou na seguinte.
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
