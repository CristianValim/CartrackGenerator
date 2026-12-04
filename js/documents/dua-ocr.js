/*
 * DUA PDFs: the fields sit in fixed places, so instead of only OCR-ing the
 * whole page we render both pages at high resolution and crop the A/B,
 * D.1–D.3 and R areas. Coordinates are page fractions; tweak DUA_REGIONS.
 *
 * The returned text has each page's crops followed by that page's full OCR,
 * so dua-parser.js still finds A/B on page 1 and D.1/D.3/R on page 2.
 */

(function (root) {
    "use strict";

    const Ocr = root.CTOcr;

    // confidenceFor: field whose overall OCR confidence is taken from this crop.
    // wordsFor: field whose words are read from this crop to score just the
    // value (preferred over the crop-wide confidence).
    const DUA_REGIONS = {
        1: [
            { key: "A-B", title: "Recorte A-B", label: "A-B / identificação", confidenceFor: "matricula", wordsFor: "matricula",
              region: { x: 0.02, y: 0.14, width: 0.96, height: 0.38 } },
            { key: "A", title: "Recorte A isolado", label: "A / matrícula isolada", wordsFor: "matricula",
              region: { x: 0.12, y: 0.25, width: 0.45, height: 0.11 } }
        ],
        2: [
            { key: "D", title: "Recorte D.1-D.3", label: "D.1-D.3 / características", wordsFor: "modelo",
              region: { x: 0.02, y: 0.03, width: 0.96, height: 0.43 } },
            { key: "D.3", title: "Recorte D.3", label: "D.3 / modelo isolado", confidenceFor: "modelo", wordsFor: "modelo",
              region: { x: 0.02, y: 0.145, width: 0.48, height: 0.095 } },
            { key: "R", title: "Recorte R", label: "R / cor isolada",
              region: { x: 0.30, y: 0.70, width: 0.48, height: 0.10 } }
        ]
    };

    const TOTAL_CROPS = DUA_REGIONS[1].length + DUA_REGIONS[2].length;

    const CROP_PARAMETERS = {
        tessedit_pageseg_mode: "6", // single block of text
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-./ ",
        preserve_interword_spaces: "1"
    };

    async function recognizeCrop(worker, pageCanvas, zone) {
        const crop = Ocr.createCropCanvas(pageCanvas, zone.region);

        try {
            if (typeof worker.setParameters === "function") {
                try {
                    await worker.setParameters(CROP_PARAMETERS);
                } catch (parameterError) {
                    console.warn(
                        `[Cartrack DUA OCR] Could not set parameters for crop ${zone.label}:`,
                        parameterError
                    );
                }
            }

            return await Ocr.recognize(worker, crop);

        } finally {
            Ocr.releaseCanvas(crop);
        }
    }

    // Splits the full text by "[Página N]".
    function splitPages(text) {
        const source = String(text || "");

        return {
            1: source.match(/\[Página\s+1\]([\s\S]*?)(?=\[Página\s+2\]|$)/i)?.[1]?.trim() || "",
            2: source.match(/\[Página\s+2\]([\s\S]*)$/i)?.[1]?.trim() || ""
        };
    }

    /**
     * Re-reads a DUA PDF crop by crop.
     * Returns { text, confidence: { matricula, modelo }, words: { matricula, modelo } }.
     * confidence is per crop; words are used to score only the value read
     * (CTOcr.confidenceOf). PDFs with fewer than 2 pages return the original text.
     */
    async function readRegions(file, fallbackText = "", onProgress = () => {}) {
        let worker = null;

        try {
            return await root.CTDocumentReader.withPdf(file, async pdf => {
                // One-page PDF (e.g. a purchase declaration): keep the normal reading.
                // That's expected, so no console warning.
                if (Math.min(pdf.numPages, 2) < 2) {
                    return { text: fallbackText, confidence: {}, words: {} };
                }

                onProgress({ percent: 0, label: "A melhorar a leitura do DUA através de recortes…" });
                worker = await Ocr.createWorker();

                const pageTexts = {};
                const confidence = {};
                const words = { matricula: [], modelo: [] };
                let done = 0;

                for (const pageNumber of [1, 2]) {
                    const page = await pdf.getPage(pageNumber);
                    let pageCanvas = null;

                    try {
                        // High resolution, keeping the page rotation.
                        const base = page.getViewport({ scale: 1 });
                        const scale = Math.min(4.2, 4200 / Math.max(base.width, base.height));
                        const viewport = page.getViewport({ scale });

                        pageCanvas = document.createElement("canvas");
                        pageCanvas.width = Math.max(1, Math.ceil(viewport.width));
                        pageCanvas.height = Math.max(1, Math.ceil(viewport.height));

                        await page.render({
                            canvasContext: pageCanvas.getContext("2d", { willReadFrequently: true }),
                            viewport
                        }).promise;

                        const parts = [];

                        for (const zone of DUA_REGIONS[pageNumber]) {
                            onProgress({
                                percent: (done / TOTAL_CROPS) * 100,
                                label: `A ler a zona ${zone.key} do DUA…`
                            });

                            const result = await recognizeCrop(worker, pageCanvas, zone);
                            parts.push(`[${zone.title}]\n${result.text}`);

                            if (zone.confidenceFor && result.confidence !== null) {
                                confidence[zone.confidenceFor] = result.confidence;
                            }

                            if (zone.wordsFor) words[zone.wordsFor].push(...result.words);

                            done++;
                        }

                        pageTexts[pageNumber] = `[Página ${pageNumber}]\n` + parts.join("\n");

                    } finally {
                        Ocr.releaseCanvas(pageCanvas);
                        page.cleanup();
                    }
                }

                onProgress({ percent: 100, label: "Recortes do DUA concluídos" });

                const fallback = splitPages(fallbackText);

                return {
                    text: [1, 2]
                        .map(n => `${pageTexts[n]}\n[OCR integral página ${n}]\n${fallback[n]}`)
                        .join("\n\n")
                        .trim(),
                    confidence,
                    words
                };
            });
        } finally {
            await Ocr.terminateWorker(worker, " dos recortes");
        }
    }

    root.CTDuaOcr = { DUA_REGIONS, readRegions };

})(globalThis);
