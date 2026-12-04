/* ============================================================
   CARTRACK — DOCUMENTOS / LEITURA DE FICHEIROS

   Extrai o texto de um ficheiro, localmente:
   - TXT:     leitura direta
   - DOCX:    word/document.xml através do JSZip
   - PDF:     PDF.js (lib/pdf.mjs); páginas sem texto -> OCR
   - Imagens: OCR (document-ocr.js)

   O progresso é comunicado por onProgress({ percent, label }).

   Depende de: JSZip, PDF.js (import dinâmico), CTOcr
   Global exposto: CTDocumentReader
   ============================================================ */

(function (root) {
    "use strict";

    const Ocr = root.CTOcr;
    const MAX_FILE_SIZE = Ocr.MAX_FILE_SIZE;
    const MAX_PDF_PAGES = 40;
    const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

    const noop = () => {};

    /* ------------------------------------------------------------
       TIPO DE FICHEIRO
       ------------------------------------------------------------ */

    function getExtension(file) {
        const name = String(file?.name || "").toLowerCase();
        const index = name.lastIndexOf(".");
        return index >= 0 ? name.slice(index + 1) : "";
    }

    const getMimeType = file => String(file?.type || "").toLowerCase();

    const isTxt = file => getExtension(file) === "txt" || getMimeType(file) === "text/plain";
    const isDocx = file => getExtension(file) === "docx" || getMimeType(file) === DOCX_MIME;
    const isPdf = file => getExtension(file) === "pdf" || getMimeType(file) === "application/pdf";

    const isSupported = file =>
        isTxt(file) || isDocx(file) || isPdf(file) || Ocr.isImageFile(file);

    /** Motivo de rejeição de um ficheiro, ou "" se for aceite. */
    function rejectionReason(file) {
        if (file.size === 0) return "O ficheiro está vazio.";
        if (file.size > MAX_FILE_SIZE) return "Excede o limite de 25 MB.";
        if (!isSupported(file)) return "Formato não suportado.";
        return "";
    }

    /* ------------------------------------------------------------
       PDF.JS (ES module carregado uma única vez)
       ------------------------------------------------------------ */

    let pdfjsPromise = null;

    function loadPdfJs() {
        if (!pdfjsPromise) {
            pdfjsPromise = import(chrome.runtime.getURL("lib/pdf.mjs"))
                .then(pdfjs => {
                    if (!pdfjs?.getDocument) {
                        throw new Error("O ficheiro pdf.mjs não disponibiliza getDocument.");
                    }

                    if (!pdfjs.GlobalWorkerOptions) {
                        throw new Error("Não foi possível configurar o PDF.js.");
                    }

                    pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdf.worker.mjs");
                    return pdfjs;
                })
                .catch(error => {
                    pdfjsPromise = null; // permite tentar novamente
                    throw error;
                });
        }

        return pdfjsPromise;
    }

    /**
     * Parâmetros do getDocument: os dados do PDF e a pasta das fontes padrão
     * (Helvetica, ZapfDingbats dos ✓ das caixas…), incluída em lib/standard_fonts.
     */
    const pdfOptions = data => ({
        data,
        standardFontDataUrl: chrome.runtime.getURL("lib/standard_fonts/")
    });

    /** Abre um PDF e garante a libertação dos recursos no fim. */
    async function withPdf(file, callback) {
        const pdfjs = await loadPdfJs();
        const loadingTask = pdfjs.getDocument(pdfOptions(new Uint8Array(await file.arrayBuffer())));

        try {
            return await callback(await loadingTask.promise);
        } finally {
            if (typeof loadingTask.destroy === "function") await loadingTask.destroy();
        }
    }

    /** Renderiza uma página PDF num canvas. */
    async function renderPage(page, canvas) {
        const scale = canvas.width / page.getViewport({ scale: 1 }).width;

        await page.render({
            canvasContext: canvas.getContext("2d", { willReadFrequently: true }),
            viewport: page.getViewport({ scale })
        }).promise;

        return canvas;
    }

    /* ------------------------------------------------------------
       LEITORES
       ------------------------------------------------------------ */

    async function readTxt(file, onProgress) {
        onProgress({ percent: 30, label: "A ler o ficheiro de texto…" });

        const text = new TextDecoder("utf-8")
            .decode(await file.arrayBuffer())
            .replace(/\u0000/g, "")
            .replace(/\r\n?/g, "\n")
            .trim();

        return { text, pages: 1, totalPages: 1, method: "Leitura de texto" };
    }

    async function readDocx(file, onProgress) {
        if (!root.JSZip) throw new Error("A biblioteca JSZip não está disponível.");

        onProgress({ percent: 20, label: "A abrir o documento Word…" });

        const zip = await root.JSZip.loadAsync(file);
        const documentXml = zip.file("word/document.xml");

        if (!documentXml) throw new Error("O DOCX não contém word/document.xml.");

        onProgress({ percent: 60, label: "A extrair o texto do Word…" });

        const parsed = new DOMParser().parseFromString(await documentXml.async("text"), "application/xml");

        if (parsed.querySelector("parsererror")) {
            throw new Error("Não foi possível interpretar o conteúdo XML do DOCX.");
        }

        const text = [...parsed.getElementsByTagNameNS(WORD_NS, "p")]
            .map(paragraph =>
                [...paragraph.getElementsByTagNameNS(WORD_NS, "t")]
                    .map(node => node.textContent || "")
                    .join("")
            )
            .filter(Boolean)
            .join("\n");

        return { text: text.trim(), pages: null, totalPages: null, method: "Extração de texto DOCX" };
    }

    async function readPdf(file, onProgress) {
        onProgress({ percent: 2, label: "A carregar a biblioteca PDF.js…" });

        let ocrWorker = null;
        const ocrConfidences = [];
        const ocrWords = [];

        try {
            return await withPdf(file, async pdf => {
                onProgress({ percent: 5, label: "A abrir o documento PDF…" });

                const totalPages = pdf.numPages;
                const pagesToRead = Math.min(totalPages, MAX_PDF_PAGES);
                const pages = [];

                // Cada página ocupa uma fatia igual da barra de progresso.
                const pagePercent = (pageNumber, fraction = 0) =>
                    5 + ((pageNumber - 1 + fraction) / pagesToRead) * 95;

                for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber++) {
                    const label = `A ler PDF — página ${pageNumber} de ${pagesToRead}…`;
                    onProgress({ percent: pagePercent(pageNumber), label });

                    const page = await pdf.getPage(pageNumber);

                    try {
                        const content = await page.getTextContent();

                        let pageText = content.items
                            .map(item => `${item.str || ""}${item.hasEOL ? "\n" : " "}`)
                            .join("")
                            .replace(/[ \t]+/g, " ")
                            .replace(/\n{2,}/g, "\n")
                            .trim();

                        // Página sem texto selecionável: OCR local.
                        if (pageText.length < 8) {
                            if (!ocrWorker) {
                                onProgress({ percent: pagePercent(pageNumber), label: "PDF digitalizado detetado. A preparar OCR local…" });

                                ocrWorker = await Ocr.createWorker(message => {
                                    if (message?.status === "recognizing text") {
                                        onProgress({
                                            percent: pagePercent(pageNumber, message.progress || 0),
                                            label: `OCR — página ${pageNumber} de ${pagesToRead}…`
                                        });
                                    }
                                });
                            }

                            const base = page.getViewport({ scale: 3 });
                            const canvas = Ocr.createCanvas(base.width, base.height, 3200);

                            await renderPage(page, canvas);
                            Ocr.preprocessCanvas(canvas);

                            const result = await Ocr.recognize(ocrWorker, canvas);
                            pageText = result.text;
                            if (result.confidence !== null) ocrConfidences.push(result.confidence);
                            ocrWords.push(...result.words);

                            Ocr.releaseCanvas(canvas);
                        }

                        pages.push(pageText ? `[Página ${pageNumber}]\n${pageText}` : "");

                    } finally {
                        page.cleanup();
                    }
                }

                const text = pages.filter(Boolean).join("\n\n");

                if (!text.trim()) {
                    throw new Error("Não foi possível reconhecer texto no PDF. Verifica a qualidade do documento.");
                }

                return {
                    text,
                    pages: pagesToRead,
                    totalPages,
                    method: ocrWorker ? "PDF.js + OCR local (Tesseract)" : "Extração de texto PDF (PDF.js)",
                    scanned: Boolean(ocrWorker),
                    confidence: ocrConfidences.length
                        ? Math.min(...ocrConfidences)
                        : null,
                    words: ocrWords
                };
            });
        } finally {
            await Ocr.terminateWorker(ocrWorker, " PDF");
        }
    }

    async function readImage(file, onProgress) {
        const result = await Ocr.recognizeImageFile(file, message => {
            if (message?.status === "recognizing text") {
                onProgress({ percent: 10 + (message.progress || 0) * 90, label: "A reconhecer o texto da imagem…" });
            } else if (message?.status === "loading language model") {
                onProgress({ percent: 6, label: "A carregar os idiomas do OCR…" });
            } else if (message?.status === "loading tesseract core") {
                onProgress({ percent: 3, label: "A preparar o motor de reconhecimento…" });
            } else if (message?.status === "preparing") {
                onProgress({ percent: 1, label: "A preparar o OCR local…" });
            }
        });

        return {
            text: result.text,
            pages: 1,
            totalPages: 1,
            method: "OCR local (português + inglês)",
            scanned: true,
            confidence: result.confidence,
            words: result.words
        };
    }

    /**
     * Segunda leitura OCR de um PDF digitalizado ou de uma imagem, com
     * outras definições (usada quando a primeira não deu um IBAN ou um
     * NIF válido). As páginas com texto selecionável ficam como estão.
     * variant = { maxSide, filter, threshold, psm } (ver CTOcr.filterCanvas).
     * Devolve o texto lido.
     */
    async function reread(file, variant) {
        const worker = await Ocr.createWorker();

        // Desenha a origem num canvas com o maior lado = maxSide (amplia ou reduz).
        const sized = (width, height) => {
            const scale = variant.maxSide / Math.max(width, height);
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(width * scale));
            canvas.height = Math.max(1, Math.round(height * scale));
            return canvas;
        };

        const ocr = async canvas => {
            Ocr.filterCanvas(canvas, variant);
            const result = await Ocr.recognize(worker, canvas);
            Ocr.releaseCanvas(canvas);
            return result.text;
        };

        try {
            await worker.setParameters({ tessedit_pageseg_mode: String(variant.psm || "6") });

            if (isPdf(file)) {
                return await withPdf(file, async pdf => {
                    const pages = [];

                    for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, MAX_PDF_PAGES); pageNumber++) {
                        const page = await pdf.getPage(pageNumber);

                        try {
                            const content = await page.getTextContent();
                            const own = content.items.map(item => item.str || "").join(" ").trim();

                            if (own.length >= 8) {
                                pages.push(`[Página ${pageNumber}]\n${own}`);
                                continue;
                            }

                            const base = page.getViewport({ scale: 1 });
                            const canvas = sized(base.width, base.height);
                            await renderPage(page, canvas);
                            pages.push(`[Página ${pageNumber}]\n${await ocr(canvas)}`);
                        } finally {
                            page.cleanup();
                        }
                    }

                    return pages.join("\n\n");
                });
            }

            const bitmap = await createImageBitmap(file);
            const canvas = sized(bitmap.width, bitmap.height);
            const context = canvas.getContext("2d", { willReadFrequently: true });
            context.imageSmoothingQuality = "high";
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close?.();

            return await ocr(canvas);

        } finally {
            await Ocr.terminateWorker(worker, " (segunda leitura)");
        }
    }

    /**
     * Lê qualquer ficheiro suportado.
     * Devolve { text, pages, totalPages, method, scanned?, confidence?, words? }.
     * confidence e words só existem quando foi usado OCR (0–100).
     */
    async function read(file, onProgress = noop) {
        if (isTxt(file)) return readTxt(file, onProgress);
        if (isDocx(file)) return readDocx(file, onProgress);
        if (isPdf(file)) return readPdf(file, onProgress);
        if (Ocr.isImageFile(file)) return readImage(file, onProgress);

        throw new Error("Formato não suportado. Utiliza PDF, DOCX, TXT ou uma imagem.");
    }

    root.CTDocumentReader = {
        ACCEPT: ".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,application/pdf," +
            DOCX_MIME + ",text/plain,image/*",
        MAX_FILE_SIZE,
        isPdf,
        rejectionReason,
        withPdf,
        loadPdfJs,
        pdfOptions,
        read,
        reread
    };

})(globalThis);
