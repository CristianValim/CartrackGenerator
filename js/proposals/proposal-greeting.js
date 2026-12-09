// Picks "Sr." / "Sra." from the contact name and builds the proposal
// greeting ("Caro Sr. João Silva,").

(function (root) {
    "use strict";

    const strip = s =>
        s.normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase();

    // Female names that don't end in "a".
    const FEM_EXCEPT = new Set([
        "ines", "beatriz", "isabel", "raquel", "rachel", "carmen",
        "mercedes", "merces", "ester", "esther", "ruth", "rute",
        "miriam", "sol", "luz", "leonor", "lurdes", "liz", "iris",
        "dolores", "soledade", "conceicao", "assuncao", "anunciacao",
        "natercia", "alice", "denise", "eunice", "bernardete", "odete",
        "anete", "ivone", "aline", "solange", "janete", "lisete",
        "claudete", "ivete", "jaqueline", "caroline", "madalene",
        "margarete", "gisele", "michele", "noemi", "naomi", "abigail",
        "edite", "judite", "vanessa", "jessica", "patricia", "ariane",
        "mariane", "adriane", "cristiane", "viviane", "luciane",
        "liliane", "tatiane", "sheila", "ingrid", "sarah", "sara",
        "ana", "joana", "maria"
    ]);

    // Male names that don't end in "o".
    const MASC_EXCEPT = new Set([
        "luca", "joshua", "nikita", "mika", "sasha", "jonas",
        "tomas", "andrea", "elias", "matias", "jose", "jorge",
        "guilherme", "alexandre", "henrique", "filipe", "felipe",
        "vicente", "tome", "clemente", "valente", "quim", "simone",
        "dave", "jake", "mike", "steve", "pierre"
    ]);

    const HONOR_F = /^(sra|dra|engª|eng\.ª|arqª|arq\.ª|profª|prof\.ª|d)\.?$/i;
    const HONOR_M = /^sr\.?$/i;
    const HONOR_NEUTRAL = /^(dr|eng|arq|prof|engenheiro|engenheira|arquiteto|arquiteta|professor|professora)\.?$/i;

    function guessTitle(name) {
        const parts = String(name || "").trim().split(/\s+/).filter(Boolean);

        if (!parts.length) return "Sr.";

        let skip = 0;

        // Title already typed at the start of the name.
        if (parts.length > 1) {
            if (HONOR_F.test(parts[0])) return "Sra.";
            if (HONOR_M.test(parts[0])) return "Sr.";
            if (HONOR_NEUTRAL.test(parts[0])) skip = 1;
        }

        const first = strip(parts[skip]).replace(/[^a-z]/g, "");

        if (!first) return "Sr.";

        if (MASC_EXCEPT.has(first)) return "Sr.";
        if (FEM_EXCEPT.has(first)) return "Sra.";

        if (/cao$/.test(first)) return "Sra.";
        if (/a$/.test(first)) return "Sra.";
        if (/(ete|ice|ine|ele|ette)$/.test(first)) return "Sra.";

        return "Sr.";
    }

    // Keep a valid manual choice, otherwise guess from the name.
    function resolveTitle(state) {
        return state.greeting === "Sr." || state.greeting === "Sra."
            ? state.greeting
            : guessTitle(state.contact);
    }

    // Don't repeat a title the name already has.
    function greetingText(state) {
        const t = resolveTitle(state);
        const en = state.language === "en";
        const word = en ? "Dear" : (t === "Sra." ? "Cara" : "Caro");

        let name = String(state.contact || "").trim();
        const parts = name.split(/\s+/);

        if (parts.length > 1 && /^(sr|sra|d)\.?$/i.test(parts[0])) {
            parts.shift();
            name = parts.join(" ");

        } else if (
            parts.length > 1 &&
            (
                HONOR_NEUTRAL.test(parts[0]) ||
                /^(dra|engª|eng\.ª|arqª|arq\.ª|profª|prof\.ª)\.?$/i.test(parts[0])
            )
        ) {
            // Professional titles (Dr., Eng.…) are kept.
            return word + " " + name + ",";
        }

        const title = en ? (t === "Sra." ? "Ms." : "Mr.") : t;
        return word + " " + title + " " + name + ",";
    }

    root.CT = Object.assign(root.CT || {}, {
        guessTitle,
        resolveTitle,
        greetingText
    });

})(globalThis);
