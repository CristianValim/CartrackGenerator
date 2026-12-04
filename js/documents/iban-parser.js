// Finds a Portuguese IBAN (PT + 23 digits) in a bank proof, either real PDF
// text or OCR output. OCR letter/digit mix-ups are only fixed after "PT", and
// nothing is returned unless the MOD 97 check passes.

(function (root) {
    "use strict";

    // Letters OCR tends to read instead of digits.
    const OCR_DIGIT_FIXES = {
        O: "0", Q: "0", D: "0",
        I: "1", L: "1", "|": "1",
        Z: "2",
        S: "5",
        B: "8"
    };

    const DIGIT_LIKE = "0-9OQDILlZSB|";

    // "PT" + 23 digit-like chars, allowing spaces/dots/dashes in between.
    const CANDIDATE_RE = new RegExp(
        `P[ \\t]?T(?:[ \\t.-]*[${DIGIT_LIKE}]){23}(?![${DIGIT_LIKE}])`,
        "gi"
    );

    function fixDigits(raw) {
        const prefix = raw.match(/^P[ \t]?T/i)[0];
        const rest = raw.slice(prefix.length);

        return prefix.toUpperCase() + rest.replace(/[A-Za-z|]/g, char =>
            OCR_DIGIT_FIXES[char.toUpperCase()] ?? char
        );
    }

    // NIB = bank (4) + branch (4) + account (11) + check (2), e.g. the
    // "Banco | Balcão | Nº de Conta | DC" table on Montepio proofs.
    const NIB_RE = /(?<!\d)(\d{4})[ \t.]{0,3}(\d{4})[ \t.]{0,3}(\d{11})[ \t.]{0,3}(\d{2})(?!\d)/g;

    // When "PT50" is unreadable: a PT IBAN is always "PT50" + NIB, so rebuild it
    // and let MOD 97 decide.
    function fromNib(source) {
        for (const match of source.matchAll(NIB_RE)) {
            const iban = `PT50 ${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
            if (root.CTValidators.isValidIban(iban)) return iban;
        }
        return "";
    }

    // Returns { found: false }, { found: true, valid: true, iban } or
    // { found: true, valid: false, raw } when the candidate fails MOD 97.
    function extract(text) {
        const source = String(text || "").replace(/\u00a0/g, " ");
        const candidates = source.match(CANDIDATE_RE) || [];

        for (const raw of candidates) {
            const iban = fixDigits(raw.trim());

            if (root.CTValidators.isValidIban(iban)) {
                return { found: true, valid: true, iban };
            }
        }

        const nibIban = fromNib(source);
        if (nibIban) return { found: true, valid: true, iban: nibIban };

        if (!candidates.length) return { found: false };
        return { found: true, valid: false, raw: candidates[0].trim() };
    }

    root.CTIbanParser = { extract };

})(globalThis);
