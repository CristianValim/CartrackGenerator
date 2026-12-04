// Price formatting for the proposal tables: 9,00 € | 1.500,00 € | OFERTA | N.A
// Shared by the preview and the Word generator.

(function (root) {
    "use strict";

    // Non-breaking space before € in the Word output.
    const NBSP = " ";

    function fmtPrice(raw) {
        const s0 = String(raw ?? "").trim();

        if (!s0) return "";

        const up = s0.toUpperCase().replace(/\s+/g, "");

        if (up === "OFERTA") return "OFERTA";

        if (["N.A", "N.A.", "NA", "N/A", "N.D", "ND"].includes(up)) {
            return "N.A";
        }

        // number plus optional asterisks, e.g. "100,00 €*"
        const m = s0.match(/^€?\s*(-?\d[\d.,\s]*)\s*€?\s*(\*+)?$/);

        // Free text is left alone.
        if (!m) return s0;

        let n = m[1].replace(/\s/g, "");

        const lastDot = n.lastIndexOf(".");
        const lastComma = n.lastIndexOf(",");

        if (lastDot > -1 && lastComma > -1) {
            // Both separators present: the last one is the decimal one.
            n = lastComma > lastDot
                ? n.replace(/\./g, "").replace(",", ".")
                : n.replace(/,/g, "");

        } else if (lastComma > -1) {
            n = n.replace(/\./g, "").replace(",", ".");

        } else if (lastDot > -1 && /^-?\d{1,3}(\.\d{3})+$/.test(n)) {
            // Dots only, in groups of 3: thousands separator.
            n = n.replace(/\./g, "");
        }

        const v = Number(n);

        if (!Number.isFinite(v)) return s0;

        let [int, dec] = v.toFixed(2).split(".");

        int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

        return int + "," + dec + " €" + (m[2] || "");
    }

    const isOffer = v => String(v || "").trim().toUpperCase() === "OFERTA";

    const hasNumber = v => /\d/.test(String(v || ""));

    // Keeps Word from wrapping € onto its own line.
    const forDoc = v => String(v || "").replace(/ €/g, NBSP + "€");

    root.CT = Object.assign(root.CT || {}, {
        NBSP,
        fmtPrice,
        isOffer,
        hasNumber,
        forDoc
    });

})(globalThis);
