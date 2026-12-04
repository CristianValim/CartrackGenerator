/* ============================================================
   CARTRACK — DOCUMENTOS / EXTRAÇÃO DE IBAN

   Procura um IBAN português (PT + 23 algarismos) no texto de
   um comprovativo (texto selecionável ou OCR).

   Regras:
   - Só são corrigidas confusões comuns do OCR entre letras e
     algarismos, e apenas na parte numérica (depois de "PT").
   - O IBAN só é aceite se tiver 25 caracteres e o dígito de
     controlo MOD 97 for válido. Nunca é devolvido um valor
     duvidoso como válido.
   - Os espaços encontrados no documento são preservados.

   Função pura (sem DOM).

   Depende de: CTValidators
   Global exposto: CTIbanParser
   ============================================================ */

(function (root) {
    "use strict";

    // Caracteres que o OCR costuma confundir com algarismos.
    const OCR_DIGIT_FIXES = {
        O: "0", Q: "0", D: "0",
        I: "1", L: "1", "|": "1",
        Z: "2",
        S: "5",
        B: "8"
    };

    const DIGIT_LIKE = "0-9OQDILlZSB|";

    // "PT" seguido de 23 caracteres numéricos (ou confundíveis),
    // com espaços, pontos ou hífens opcionais entre eles.
    const CANDIDATE_RE = new RegExp(
        `P[ \\t]?T(?:[ \\t.-]*[${DIGIT_LIKE}]){23}(?![${DIGIT_LIKE}])`,
        "gi"
    );

    /** Corrige a parte numérica preservando os separadores. */
    function fixDigits(raw) {
        const prefix = raw.match(/^P[ \t]?T/i)[0];
        const rest = raw.slice(prefix.length);

        return prefix.toUpperCase() + rest.replace(/[A-Za-z|]/g, char =>
            OCR_DIGIT_FIXES[char.toUpperCase()] ?? char
        );
    }

    /**
     * Devolve:
     *   { found: false }                       — nenhum IBAN no texto
     *   { found: true, valid: true, iban }      — IBAN validado (MOD 97)
     *   { found: true, valid: false, raw }      — candidato que não valida
     */
    // NIB portugu\u00eas: banco (4) + balc\u00e3o (4) + conta (11) + controlo (2),
    // como nas tabelas "Banco | Balc\u00e3o | N\u00ba de Conta | DC".
    const NIB_RE = /(?<!\d)(\d{4})[ \t.]{0,3}(\d{4})[ \t.]{0,3}(\d{11})[ \t.]{0,3}(\d{2})(?!\d)/g;

    /**
     * Sem "PT50\u2026" leg\u00edvel: o IBAN portugu\u00eas \u00e9 sempre "PT50" + NIB, e s\u00f3
     * \u00e9 aceite se o MOD 97 validar (o OCR pode ter falhado o "PT50").
     */
    function fromNib(source) {
        for (const match of source.matchAll(NIB_RE)) {
            const iban = `PT50 ${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
            if (root.CTValidators.isValidIban(iban)) return iban;
        }
        return "";
    }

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
