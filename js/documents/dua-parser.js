/* ============================================================
   CARTRACK — DOCUMENTOS / INTERPRETAÇÃO DO DUA

   Extrai do texto (OCR ou PDF) de um Documento Único Automóvel:
     A   = Matrícula (só formatos portugueses; corrige O/0, I/1…)
     B   = Data da primeira matrícula (só o ano)
     D.1 = Marca (só marcas conhecidas)
     D.3 = Designação comercial / modelo (valor curto e limpo)
     R   = Cor (só cores conhecidas)
     F/G/J = pistas para a tipologia (massas e utilização)

   Função pura (sem DOM). Campos não reconhecidos ficam "".

   Global exposto: CTDuaParser
   ============================================================ */

(function (root) {
    "use strict";

    // Posições possíveis de letras (L) e algarismos (D) nos três grupos.
    const PLATE_FORMATS = [
        ["D", "L", "D"],
        ["L", "D", "L"],
        ["D", "D", "L"],
        ["L", "L", "D"],
        ["D", "L", "L"],
        ["L", "D", "D"]
    ];

    const MAKE_RULES = [
        [/\bRENAULT\s+TRUCKS?\b/i, "RENAULT TRUCKS"],
        [/\bRENAULT\b/i, "RENAULT"],
        [/\bSCANIA\b/i, "SCANIA"],
        [/\bMERCEDES(?:[- ]BENZ)?\b/i, "MERCEDES-BENZ"],
        [/\bVOLVO\b/i, "VOLVO"], [/\bDAF\b/i, "DAF"],
        [/\bIVECO\b/i, "IVECO"], [/\bMAN\b/i, "MAN"],
        [/\bFORD\b/i, "FORD"], [/\bPEUGEOT\b/i, "PEUGEOT"],
        [/\bCITRO[EË]N\b/i, "CITROËN"], [/\bFIAT\b/i, "FIAT"],
        [/\bTOYOTA\b/i, "TOYOTA"], [/\bOPEL\b/i, "OPEL"],
        [/\bNISSAN\b/i, "NISSAN"], [/\bMITSUBISHI\b/i, "MITSUBISHI"],
        [/\bISUZU\b/i, "ISUZU"], [/\bHONDA\b/i, "HONDA"],
        [/\bKIA\b/i, "KIA"], [/\bHYUNDAI\b/i, "HYUNDAI"],
        [/\bSKODA\b/i, "SKODA"], [/\bSEAT\b/i, "SEAT"],
        [/\bVOLKSWAGEN\b|\bVW\b/i, "VOLKSWAGEN"],
        [/\bBMW\b/i, "BMW"], [/\bAUDI\b/i, "AUDI"],
        [/\bDACIA\b/i, "DACIA"],
        [/\bMAZDA\b/i, "MAZDA"], [/\bTESLA\b/i, "TESLA"], [/\bMINI\b/i, "MINI"],
        [/\bPORSCHE\b/i, "PORSCHE"], [/\bLAND\s*ROVER\b/i, "LAND ROVER"], [/\bJEEP\b/i, "JEEP"],
        [/\bALFA\s*ROMEO\b/i, "ALFA ROMEO"], [/\bLEXUS\b/i, "LEXUS"], [/\bSUBARU\b/i, "SUBARU"],
        [/\bCUPRA\b/i, "CUPRA"], [/\bSMART\b/i, "SMART"], [/\bJAGUAR\b/i, "JAGUAR"],
        [/\bCHEVROLET\b/i, "CHEVROLET"], [/\bBYD\b/i, "BYD"], [/\bPOLESTAR\b/i, "POLESTAR"],
        // Motos
        [/\bMV\s*AGUSTA\b/i, "MV AGUSTA"], [/\bYAMAHA\b/i, "YAMAHA"], [/\bKAWASAKI\b/i, "KAWASAKI"],
        [/\bSUZUKI\b/i, "SUZUKI"], [/\bDUCATI\b/i, "DUCATI"], [/\bKTM\b/i, "KTM"],
        [/\bTRIUMPH\b/i, "TRIUMPH"], [/\bHARLEY[- ]?DAVIDSON\b/i, "HARLEY-DAVIDSON"],
        [/\bAPRILIA\b/i, "APRILIA"], [/\bPIAGGIO\b/i, "PIAGGIO"], [/\bVESPA\b/i, "VESPA"],
        [/\bBENELLI\b/i, "BENELLI"], [/\bROYAL\s*ENFIELD\b/i, "ROYAL ENFIELD"], [/\bKYMCO\b/i, "KYMCO"],
        [/\bSYM\b/i, "SYM"], [/\bHUSQVARNA\b/i, "HUSQVARNA"], [/\bMOTO\s*GUZZI\b/i, "MOTO GUZZI"],
        [/\bCF\s*MOTO\b/i, "CFMOTO"], [/\bZONTES\b/i, "ZONTES"], [/\bVOGE\b/i, "VOGE"]
    ];

    // Modelos sem algarismos aceites no campo D.3.
    const KNOWN_WORD_MODELS = new Set([
        "CLIO", "MEGANE", "CAPTUR", "KADJAR", "KANGOO", "MASTER", "TRAFIC",
        "SCENIC", "TWINGO", "CORSA", "ASTRA", "COMBO", "VIVARO",
        "DUCATO", "DOBLO", "PANDA", "PUNTO", "TRANSIT", "RANGER", "FIESTA",
        "FOCUS", "CIVIC", "ACCORD", "HILUX", "LANDCRUISER", "YARIS", "COROLLA",
        "SPRINTER", "ATEGO", "ACTROS", "AROCS", "ANTOS", "FH", "FM", "FL",
        "RANGE", "DISCOVERY", "DEFENDER", "TIGUAN", "GOLF", "PASSAT", "CADDY"
    ]);

    // Modelos identificados por um único carácter.
    const KNOWN_SINGLE_MODELS = new Set(["T", "7"]);

    const COLOR_RULES = [
        [/\bBRANCO\b/i, "Branco"], [/\bPRETO\b/i, "Preto"],
        [/\bCINZENTO\b|\bCINZA\b/i, "Cinzento"],
        [/\bPRATA\b/i, "Prata"], [/\bAZUL\b/i, "Azul"],
        [/\bVERMELHO\b/i, "Vermelho"], [/\bVERDE\b/i, "Verde"],
        [/\bAMARELO\b/i, "Amarelo"], [/\bBEGE\b/i, "Bege"],
        [/\bCASTANHO\b|\bCASTANHA\b/i, "Castanho"],
        [/\bLARANJA\b/i, "Laranja"], [/\bDOURADO\b/i, "Dourado"],
        [/\bBORDEAUX\b/i, "Bordeaux"], [/\bROXO\b/i, "Roxo"]
    ];

    const firstRuleMatch = (rules, value) =>
        rules.find(([pattern]) => pattern.test(value))?.[1] || "";

    /* ------------------------------------------------------------
       A — MATRÍCULA

       O texto do DUA tem várias leituras da mesma zona (recorte A-B,
       recorte A isolado, OCR integral). A primeira linha começada
       por "A" pode ser lixo do OCR (ex.: "A - BCAD NUCTONAL…"), por
       isso são avaliadas TODAS as candidatas, por esta ordem:
       1. matrícula bem formada numa linha "A …";
       2. matrícula com hífens em qualquer linha da página 1
          (ex.: o OCR leu "4 BM-97-FJ" em vez de "A BM-97-FJ");
       3. correção de confusões do OCR (O/0, I/1, …) numa linha "A …".
       ------------------------------------------------------------ */

    const STRICT_PLATE_RE =
        /\b(?:\d{2}\s*[- ]?\s*[A-Z]{2}\s*[- ]?\s*\d{2}|[A-Z]{2}\s*[- ]?\s*\d{2}\s*[- ]?\s*[A-Z]{2})\b/;

    const HYPHEN_PLATE_RE = /\b(?:\d{2}-[A-Z]{2}-\d{2}|[A-Z]{2}-\d{2}-[A-Z]{2})\b/;

    const strictPlate = value =>
        String(value).toUpperCase().match(STRICT_PLATE_RE)?.[0].replace(/[^A-Z0-9]/g, "") || "";

    /** Tenta recuperar uma matrícula com letras/algarismos trocados pelo OCR. */
    function correctedPlate(value) {
        const rawCandidate = String(value).toUpperCase().match(/\b(?:[A-Z0-9]{2}[\s-]*){3}\b/)?.[0] || "";
        const groups = rawCandidate.replace(/[^A-Z0-9]/g, "").match(/.{2}/g) || [];

        if (groups.length !== 3) return "";

        const normalizeLetters = group => group.replace(/0/g, "O").replace(/1/g, "J");

        const normalizeDigits = group => group
            .replace(/[OQD]/g, "0")
            .replace(/[IL|]/g, "1")
            .replace(/S/g, "5")
            .replace(/B/g, "8")
            .replace(/Z/g, "7")   // "BAZORI" -> BA-70-…
            .replace(/G/g, "6");

        for (const format of PLATE_FORMATS) {
            const candidate = groups.map((group, index) =>
                format[index] === "L" ? normalizeLetters(group) : normalizeDigits(group)
            );

            const valid = candidate.every((group, index) =>
                format[index] === "L" ? /^[A-Z]{2}$/.test(group) : /^\d{2}$/.test(group)
            );

            if (valid) return candidate.join("");
        }

        return "";
    }

    function extractPlate(source, findLineValues) {
        const aLines = findLineValues(/^A\s*[.:)\-–]?\s*(.*)$/i);

        const inlineA = source.match(
            /(?:^|\s)A\s+((?:\d{2}\s*[- ]?\s*[A-Z]{2}\s*[- ]?\s*\d{2}|[A-Z]{2}\s*[- ]?\s*\d{2}\s*[- ]?\s*[A-Z]{2}))(?:\s|$)/im
        )?.[1];

        if (inlineA) aLines.push(inlineA);

        // Texto da página 1 (onde está o campo A), quando as páginas estão marcadas.
        const page1 = source.match(/\[Página\s+1\]([\s\S]*?)(?=\[Página\s+2\]|$)/i)?.[1] ?? source;

        let compact = "";

        for (const value of aLines) {
            compact = strictPlate(value);
            if (compact) break;
        }

        if (!compact) {
            compact = page1.toUpperCase().match(HYPHEN_PLATE_RE)?.[0].replace(/-/g, "") || "";
        }

        if (!compact) {
            for (const value of aLines) {
                compact = correctedPlate(value);
                if (compact) break;
            }
        }

        return compact ? compact.match(/.{2}/g).join("-") : "";
    }

    /* ------------------------------------------------------------
       B — ANO DA PRIMEIRA MATRÍCULA
       ------------------------------------------------------------ */

    function extractYear(source, findLineValue) {
        const dateValue = findLineValue(/^B\s*[.:)\-–]?\s*(.*)$/i) ||
            (source.match(/(?:^|\s)B\s+(.{1,24}?)(?=\s+(?:C|D\s*[.]?\s*1|I)\b|$)/im)?.[1] || "");

        const year = String(dateValue).match(/\b(?:19|20)\d{2}\b/)?.[0];
        if (year) return year;

        // Cartão novo: o OCR lê muitas vezes o código "B" como "8"
        // ("8 2012-05-08 1 2023-05-09"); a 1.ª data dessa linha é a 1.ª matrícula.
        return source.match(/^\s*[B8]\s*[.:)\-–]?\s*((?:19|20)\d{2})-\d{2}-\d{2}\b/m)?.[1] || "";
    }

    /* ------------------------------------------------------------
       D.1 — MARCA
       ------------------------------------------------------------ */

    function extractMake(source, findLineValue) {
        const makeValue = findLineValue(/^D\s*[.]?\s*1\s*[:.)\-–]?\s*(.*)$/i) ||
            (source.match(/(?:^|\s)D\s*[.]?\s*1\s+(.{1,45}?)(?=\s+D\s*[.]?\s*[23]\b|\s+E\b|\s+F[.]|$)/im)?.[1] || "");

        return firstRuleMatch(MAKE_RULES, makeValue) || nearMake(makeValue);
    }

    // Marcas para a correção de uma letra trocada pelo OCR ("AMW" -> BMW).
    const FUZZY_MAKES = [
        "RENAULT", "SCANIA", "MERCEDES", "VOLVO", "IVECO", "FORD", "PEUGEOT", "CITROEN", "FIAT",
        "TOYOTA", "OPEL", "NISSAN", "MITSUBISHI", "ISUZU", "HONDA", "HYUNDAI", "SKODA", "SEAT",
        "VOLKSWAGEN", "BMW", "AUDI", "DACIA"
    ];

    /** Uma letra trocada, a mais ou a menos. */
    function oneEditApart(a, b) {
        if (Math.abs(a.length - b.length) > 1) return false;
        let i = 0, j = 0, edits = 0;
        while (i < a.length && j < b.length) {
            if (a[i] === b[j]) { i++; j++; continue; }
            if (++edits > 1) return false;
            if (a.length > b.length) i++;
            else if (a.length < b.length) j++;
            else { i++; j++; }
        }
        return edits + (a.length - i) + (b.length - j) <= 1;
    }

    /** Primeira palavra do D.1 a uma letra de uma única marca conhecida. */
    function nearMake(value) {
        const word = String(value).toUpperCase().match(/[A-Z]{3,}/)?.[0] || "";
        if (!word) return "";

        const hits = FUZZY_MAKES.filter(make => oneEditApart(word, make));
        if (hits.length !== 1) return "";

        return firstRuleMatch(MAKE_RULES, hits[0] === "MERCEDES" ? "MERCEDES-BENZ" : hits[0] === "CITROEN" ? "CITROËN" : hits[0]);
    }

    /* ------------------------------------------------------------
       D.3 — MODELO
       ------------------------------------------------------------ */

    /** Limpa e valida um valor candidato do D.3; devolve "" se não for aceitável. */
    function cleanModel(value) {
        let modelo = String(value)
            // Nos recortes, os espaços são preservados: 3 ou mais espaços
            // separam o valor do D.3 do lixo lido à direita
            // (ex.: "T               HEN 4 E  A" -> "T").
            .split(/[ \t]{3,}/)[0]
            .replace(/\s+(?:E\b|F[.]|G\b|H\b|J[.]|K\b|R\b)[\s\S]*$/i, "")
            .replace(/[|¦].*$/, "")
            .replace(/[^A-Z0-9À-Ý .\-/]/gi, " ")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase();

        // Confusão comum do OCR em códigos de modelo: R4S0 -> R450.
        if (/^R\dS\d(?:\s|$)/.test(modelo)) {
            modelo = modelo.replace(/^R(\d)S(\d).*$/, "R$15$2");
        }

        // Código de modelo no início: ignora palavras de outros campos.
        if (/^R\d{3}\b/.test(modelo)) {
            modelo = modelo.match(/^R\d{3}/)[0];
        }

        const tokens = modelo.split(/\s+/).filter(Boolean);
        const hasNumber = /\d/.test(modelo);
        const isKnownWord = KNOWN_WORD_MODELS.has(modelo);
        const isKnownSingle = KNOWN_SINGLE_MODELS.has(modelo);

        if (
            modelo.length > 35 ||
            (modelo.length < 2 && !isKnownSingle) ||
            tokens.length > 3 ||
            (!/[A-ZÀ-Ý]/i.test(modelo) && !isKnownSingle) ||
            (!hasNumber && !isKnownWord && !isKnownSingle)
        ) {
            return "";
        }

        return modelo;
    }

    /**
     * O texto tem várias leituras do D.3 (recorte D, recorte D.3 isolado,
     * OCR integral). Devolve a primeira que passa a validação.
     */
    function extractModel(source, rawLines) {
        const candidates = [];

        for (const line of rawLines) {
            const match = line.match(/^\s*D\s*[.]?\s*3\s*[:.)\-–]?\s*(.*)$/i);
            if (match && match[1].trim()) candidates.push(match[1].trim());
        }

        const inline = source.match(/(?:^|\s)D\s*[.]?\s*3\s+(.{1,45}?)(?=\s+(?:E\b|F[.]|G\b|H\b|J[.]|K\b|R\b)|$)/im)?.[1];
        if (inline) candidates.push(inline);

        // "D.3" lido como "0.3"/"O.3" (com lixo do OCR à esquerda): só como
        // último recurso e só com o ponto ("0.3 Polestar 2").
        if (!candidates.length) {
            for (const line of rawLines) {
                const match = line.match(/^\s*(?:\S{1,2}\s+)?[0O]\s*\.\s*3\s+([A-Za-zÀ-ÿ].*)$/);
                if (match) candidates.push(match[1].trim());
            }
        }

        for (const candidate of candidates) {
            const modelo = cleanModel(candidate);
            if (modelo) return modelo;
        }

        // Lixo do OCR à direita do valor ("116ed Ppa enna 5"): tenta só a
        // primeira palavra, se tiver letras e algarismos (ex.: "116ED", "A3").
        for (const candidate of candidates) {
            const first = String(candidate).trim().split(/\s+/)[0] || "";
            if (!/\d/.test(first) || !/[A-Z]/i.test(first)) continue;
            const modelo = cleanModel(first);
            if (modelo) return modelo;
        }

        // Nome + número com lixo à direita ("Polestar 2 ay Hits ea Fe" -> "POLESTAR 2").
        for (const candidate of candidates) {
            const match = String(candidate).trim().match(/^([A-Za-zÀ-ÿ-]{2,})\s+(\d{1,3}[A-Za-z]?)(?:\s|$)/);
            if (!match) continue;
            const modelo = cleanModel(`${match[1]} ${match[2]}`);
            if (modelo) return modelo;
        }

        return "";
    }

    /* ------------------------------------------------------------
       R — COR
       ------------------------------------------------------------ */

    function extractColor(source, findLineValue) {
        // O campo R pode aparecer na mesma linha de O.1 e O.2:
        // procura diretamente uma cor depois do identificador R.
        const colorMatch = source.match(
            /\bR\s*[:.)\-–]?\s*(BRANCO|PRETO|CINZENTO|CINZA|PRATA|AZUL|VERMELHO|VERDE|AMARELO|BEGE|CASTANHO|CASTANHA|LARANJA|DOURADO|BORDEAUX|ROXO)\b/i
        );

        const colorValueRaw = colorMatch ? colorMatch[1] : findLineValue(/^R\s*[:.)\-–]?\s*(.*)$/i);

        const colorValue = String(colorValueRaw)
            .replace(/\s+E\s+OUTRAS?\b[\s\S]*$/i, "")
            .split(/[;,/]/)[0]
            .trim();

        return firstRuleMatch(COLOR_RULES, colorValue);
    }

    /* ------------------------------------------------------------
       F / G / J — PISTAS PARA A TIPOLOGIA (ligeiro/pesado, carga/passageiros)

       F.1/F.2 = massa máxima (kg), G = massa em ordem de marcha (kg),
       J.1/J.2 = género e tipo (ex.: TRACTOR, MERCADORIAS, PASSAGEIROS),
       J       = categoria europeia (M1, N3, …), quando aparece.
       O OCR estraga muitas vezes os códigos (J.2 -> "1.2"), por isso
       procuram-se sobretudo as palavras e os valores.
       ------------------------------------------------------------ */

    function extractTypeHints(source) {
        const page2 = source.match(/\[Página\s+2\]([\s\S]*)$/i)?.[1] ?? source;
        const upper = page2.toUpperCase();

        // F.1/F.2 X/040000 -> 40000 (maior valor numérico da linha)
        let maxMass = null;
        const fLine = upper.match(/F\.?\s*1\s*\/\s*F\.?\s*2\s+([^\n]{1,30})/);

        if (fLine) {
            const masses = (fLine[1].split(/\s{2,}|\bP\.\d/)[0].match(/\d{3,6}/g) || []).map(Number);
            if (masses.length) maxMass = Math.max(...masses);
        }

        // G 08484 -> 8484
        const gMatch = upper.match(/(?:^|\n)\s*G\s+0*(\d{3,5})\b/);
        const runningMass = gMatch ? Number(gMatch[1]) : null;

        let use = "";
        if (/\bPASSAGEIROS\b/.test(upper)) use = "passageiros";
        else if (/\b(?:MERCADORIAS|TRACTOR|TRATOR|CARGA)\b/.test(upper)) use = "mercadorias";

        const category = upper.match(/\bJ\s*[.:]?\s*([MN][1-3])\b/)?.[1] || "";

        return { maxMass, runningMass, use, category };
    }

    /* ------------------------------------------------------------
       PONTO DE ENTRADA
       ------------------------------------------------------------ */

    /** Devolve { matricula, marca, modelo, ano, cor, typeHints }. */
    function parse(text) {
        const source = String(text || "")
            .replace(/\u0000/g, "")
            .replace(/\r\n?/g, "\n")
            .replace(/\u00a0/g, " ");

        const lines = source.split("\n")
            .map(line => line.replace(/[\t ]+/g, " ").trim())
            .filter(Boolean);

        // Todos os valores de linhas que começam pelo código do campo.
        const findLineValues = codeRegex => {
            const values = [];

            for (const line of lines) {
                const match = line.match(codeRegex);
                if (match && match[1]) values.push(match[1].trim());
            }

            return values;
        };

        // Primeiro valor de uma linha que começa pelo código do campo.
        const findLineValue = codeRegex => findLineValues(codeRegex)[0] || "";

        // Linhas sem compactar espaços (usadas no D.3).
        const rawLines = source.split("\n").map(line => line.replace(/\t/g, "   "));

        const result = {
            matricula: extractPlate(source, findLineValues),
            marca: extractMake(source, findLineValue),
            modelo: extractModel(source, rawLines),
            ano: extractYear(source, findLineValue),
            cor: extractColor(source, findLineValue),
            typeHints: extractTypeHints(source)
        };

        return fillFromLabels(result, lines);
    }

    /* ------------------------------------------------------------
       DOCUMENTOS SEM CÓDIGOS DO DUA
       Declaração de compra do stand, livrete antigo…: campos com
       rótulo ("MARCA MV AGUSTA", "MODELO SUPERVELOCE S", "COR CINZA &
       OUTRAS", "MATRÍCULA CM-50-ST", "DATA MATRÍCULA 14/10/2026").
       Só preenchem o que os códigos não deram.
       ------------------------------------------------------------ */

    function fillFromLabels(result, lines) {
        // Valor de um campo com rótulo: "MARCA MV AGUSTA", "MARCA: MV AGUSTA"
        // ou o rótulo sozinho numa linha e o valor na seguinte.
        const label = (name, maxLength = 40) => {
            const inline = new RegExp(String.raw`^(?:${name})\s*[:.]?\s+(.{1,${maxLength}})$`, "i");
            const bare = new RegExp(String.raw`^(?:${name})\s*[:.]?$`, "i");

            for (let i = 0; i < lines.length; i++) {
                const match = lines[i].match(inline);
                if (match && match[1].trim()) return match[1].trim();
                if (bare.test(lines[i]) && lines[i + 1] && lines[i + 1].length <= maxLength) return lines[i + 1].trim();
            }
            return "";
        };

        const clean = value => String(value).replace(/\s+/g, " ").replace(/[|¦].*$/, "").trim().toUpperCase();

        if (!result.marca) {
            const value = label("marca");
            if (value.length >= 2) result.marca = firstRuleMatch(MAKE_RULES, value) || clean(value);
        }

        if (!result.modelo) {
            const value = label("modelo|designa[çc][ãa]o comercial");
            if (value) result.modelo = clean(value);
        }

        if (!result.cor) {
            const value = label("cor");
            if (value.length >= 3) result.cor = firstRuleMatch(COLOR_RULES, value.replace(/\s*(?:&|E)\s+OUTRAS?\b.*$/i, ""));
        }

        if (!result.matricula) {
            const plate = strictPlate(label("matr[íi]cula", 12));
            if (plate) result.matricula = plate.match(/.{2}/g).join("-");
        }

        if (!result.ano) {
            const value = label(String.raw`data\s+(?:da\s+)?(?:1\.?ª\s+|primeira\s+)?matr[íi]cula`, 60);
            result.ano = value.match(/\b(?:19|20)\d{2}\b/)?.[0] || "";
        }

        return result;
    }

    root.CTDuaParser = { parse };

})(globalThis);
