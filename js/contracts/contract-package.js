/*
 * Builds one PDF with the contract plus the client documents loaded in the
 * session, in this order: contract, company certificate, ID (CC, passport,
 * NIF), IBAN proof, DUA, vehicle lists, everything else.
 *  - PDFs: pages copied as they are; encrypted ones are rendered to images
 *    with PDF.js.
 *  - Photos (JPG, PNG, WEBP, BMP): one A4 page each, scaled to 2000 px max.
 *  - Word, text and TIFF are skipped and listed as such.
 * Everything runs locally.
 */

(function (root) {
    "use strict";

    const A4 = { width: 595.28, height: 841.89 };
    const MARGIN = 24;
    const MAX_IMAGE_SIDE = 2000;
    const JPEG_QUALITY = 0.85;

    // Document order in the package (CTDocumentClassifier.KINDS).
    const ORDER = ["certificate", "identity", "iban", "dua", "vehicle-list", "unknown"];
    const rank = kind => {
        const index = ORDER.indexOf(kind);
        return index === -1 ? ORDER.length : index;
    };

    const isPdf = file => root.CTDocumentReader.isPdf(file);
    const isImage = file => /^image\/(jpeg|png|webp|bmp)$/i.test(file.type) ||
        /\.(jpe?g|png|webp|bmp)$/i.test(file.name);

    // Images

    async function canvasToJpeg(canvas) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
        if (!blob) throw new Error("não foi possível converter a imagem");
        return new Uint8Array(await blob.arrayBuffer());
    }

    // Image -> smaller JPEG, keeping the photo orientation.
    async function imageToJpeg(file) {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

        try {
            const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));

            const context = canvas.getContext("2d");
            context.fillStyle = "#fff";   // transparent PNG: white background
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

            return await canvasToJpeg(canvas);
        } finally {
            bitmap.close?.();
        }
    }

    // A4 page, portrait or landscape to match the image, image centred.
    async function addImagePage(pdf, jpegBytes) {
        const image = await pdf.embedJpg(jpegBytes);
        const landscape = image.width > image.height;
        const size = landscape ? [A4.height, A4.width] : [A4.width, A4.height];
        const page = pdf.addPage(size);

        const scale = Math.min((size[0] - 2 * MARGIN) / image.width, (size[1] - 2 * MARGIN) / image.height);
        const width = image.width * scale;
        const height = image.height * scale;

        page.drawImage(image, {
            x: (size[0] - width) / 2,
            y: (size[1] - height) / 2,
            width,
            height
        });
    }

    // PDFs

    async function addPdfPages(pdf, file) {
        await root.CTUtils.loadLib("pdflib");
        const { PDFDocument } = root.PDFLib;
        const bytes = await file.arrayBuffer();
        let source = null;

        try {
            source = await PDFDocument.load(bytes, { ignoreEncryption: true });
        } catch (_) {
            source = null;
        }

        // Normal PDF: copy the pages (sharp text, small file).
        if (source && !source.isEncrypted) {
            const pages = await pdf.copyPages(source, source.getPageIndices());
            pages.forEach(page => pdf.addPage(page));
            return;
        }

        // Protected PDF, or one pdf-lib can't open: render each page as an image.
        await root.CTDocumentReader.withPdf(file, async document => {
            for (let number = 1; number <= document.numPages; number++) {
                const page = await document.getPage(number);
                const viewport = page.getViewport({ scale: 2 });
                const canvas = window.document.createElement("canvas");
                canvas.width = Math.round(viewport.width);
                canvas.height = Math.round(viewport.height);

                const context = canvas.getContext("2d");
                context.fillStyle = "#fff";
                context.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: context, viewport }).promise;

                await addImagePage(pdf, await canvasToJpeg(canvas));
                canvas.width = canvas.height = 0;
            }
        });
    }

    // Package

    /**
     * contractBytes: contract PDF (Uint8Array).
     * Returns { bytes, included: [names], skipped: [{ name, reason }] }.
     */
    async function build(contractBytes) {
        await root.CTUtils.loadLib("pdflib");
        const { PDFDocument } = root.PDFLib;
        const pdf = await PDFDocument.create();

        const contract = await PDFDocument.load(contractBytes);
        (await pdf.copyPages(contract, contract.getPageIndices())).forEach(page => pdf.addPage(page));

        const documents = (root.CTDocumentAI?.files?.() || [])
            .map((entry, index) => ({ ...entry, index }))
            .sort((a, b) => rank(a.kind) - rank(b.kind) || a.index - b.index);

        const included = [];
        const skipped = [];

        for (const { file } of documents) {
            try {
                if (isPdf(file)) {
                    await addPdfPages(pdf, file);
                } else if (isImage(file)) {
                    await addImagePage(pdf, await imageToJpeg(file));
                } else {
                    skipped.push({ name: file.name, reason: "ficheiros Word, de texto e TIFF não entram no PDF" });
                    continue;
                }

                included.push(file.name);

            } catch (error) {
                console.warn(`[Cartrack Package] ${file.name}:`, error);
                skipped.push({ name: file.name, reason: "não foi possível ler o ficheiro" });
            }
        }

        pdf.setTitle("Contrato e documentos do cliente");
        pdf.setProducer("Cartrack Document Workspace");

        const bytes = await pdf.save({ useObjectStreams: true });
        return { bytes, included, skipped };
    }

    root.CTContractPackage = { build };

})(globalThis);
