// Text normalisation shared by proposals, contracts and documents.

(function (root) {
    "use strict";

    // Contract text: trimmed and uppercased (pt-PT).
    const toUpperText = value =>
        String(value ?? "").trim().toLocaleUpperCase("pt-PT");

    // Uppercase while typing. Doesn't trim, or you couldn't type a space.
    const toUpperLive = value => String(value ?? "").toLocaleUpperCase("pt-PT");

    // CRM sends some company names in all caps:
    // TRANSPORTES SILVA LDA -> Transportes Silva Lda
    function normalizeCompanyName(name) {
        name = (name || "").trim();

        if (name && name === name.toLocaleUpperCase("pt-PT")) {
            name = name.toLocaleLowerCase("pt-PT");

            name = name.replace(
                /(^|[\s-])(\p{L})/gu,
                (match, separator, letter) =>
                    separator + letter.toLocaleUpperCase("pt-PT")
            );
        }

        return name;
    }

    // "12-ab-34" -> "12AB34"
    const compactPlate = value =>
        String(value || "")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");

    // Hyphenated plate for 00-AA-00 and AA-00-AA; other formats come back compact.
    function formatPlate(value) {
        const compact = compactPlate(value);

        if (/^\d{2}[A-Z]{2}\d{2}$/.test(compact)) {
            return compact.replace(/^(\d{2})([A-Z]{2})(\d{2})$/, "$1-$2-$3");
        }

        if (/^[A-Z]{2}\d{2}[A-Z]{2}$/.test(compact)) {
            return compact.replace(/^([A-Z]{2})(\d{2})([A-Z]{2})$/, "$1-$2-$3");
        }

        return compact;
    }

    // Vehicle colour: first colour only, no accents, no "E OUTRAS".
    function normalizeVehicleColor(color) {
        let value = String(color || "")
            .toUpperCase()
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .replace(/\s+/g, " ")
            .trim();

        value = value.replace(/\s+E\s+OUTRAS.*$/i, "");

        // Drop the "R" field code if OCR kept it.
        value = value.replace(/^R\s*[:.-]?\s*/i, "");

        return value.split(/[;,/]/)[0].trim();
    }

    // "123 456 789". Strips +351/00351. Anything that isn't 9 digits is left
    // as typed so nothing gets lost.
    function formatPhone(value) {
        const original = String(value ?? "").trim();
        let digits = original.replace(/\D/g, "");

        if (/^(?:00)?351\d{9}$/.test(digits)) digits = digits.slice(-9);

        return /^\d{9}$/.test(digits)
            ? digits.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")
            : original;
    }

    // Postal code while typing: digits only, 7 at most, hyphen added after the 4th.
    const toPostalCodeLive = value =>
        String(value ?? "")
            .replace(/\D/g, "")
            .slice(0, 7)
            .replace(/^(\d{4})(?=\d)/, "$1-");

    // "1111111" or "1111 111" -> "1111-111". Anything with letters or more than
    // 7 digits is left as it is so nothing gets lost.
    function formatPostalCode(value) {
        const original = String(value ?? "").trim();
        const fits = /^[\d\s–-]*$/.test(original) && original.replace(/\D/g, "").length <= 7;

        return fits ? toPostalCodeLive(original) : original;
    }

    root.CTFormat = {
        toPostalCodeLive,
        formatPostalCode,
        toUpperText,
        toUpperLive,
        normalizeCompanyName,
        compactPlate,
        formatPlate,
        formatPhone,
        normalizeVehicleColor
    };

})(globalThis);
