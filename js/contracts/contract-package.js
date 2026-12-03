/* ============================================================
   CARTRACK — CONTRATOS / PACOTE DO CLIENTE

   Junta num único PDF o contrato e os documentos do cliente
   que estão na sessão (painel "Importar documentos"), por ordem:
   contrato, certidão permanente, identificação (CC, passaporte,
   NIF), comprovativo de IBAN, DUA, listagens de viaturas e
   restantes ficheiros.

   - PDFs: as páginas são copiadas tal como estão. PDFs protegidos
     (encriptados) são desenhados como imagem com o PDF.js.
   - Fotografias (JPG, PNG, WEBP, BMP): uma página A4 por imagem,
     reduzida a 2000 px no lado maior (ficheiro mais leve).
   - Word, texto e TIFF não entram (ficam na lista de ignorados).

   Tudo é feito localmente; nada é enviado para fora.

   Depende de: PDFLib, CTDocumentAI, CTDocumentReader,
               CTDocumentClassifier
   Global exposto: CTContractPackage
   ============================================================ */

(function (root) {
    "use strict";

    const A4 = { width: 595.28, height: 841.89 };
    const MARGIN = 24;
    const MAX_IMAGE_SIDE = 2000;
    const JPEG_QUALITY = 0.85;

    /** Ordem dos documentos no pacote (tipos de CTDocumentClassifier.KINDS). */
    const ORDER = ["certificate", "identity", "iban", "dua", "vehicle-list", "unknown"];
    const rank = kind => {
        const index = ORDER.indexOf(kind);
        return index === -1 ? ORDER.length : index;
    };

    const isPdf = file => root.CTDocumentReader.isPdf(file);
    const isImage = file => /^image\/(jpeg|png|webp|bmp)$/i.test(file.type) ||
        /\.(jpe?g|png|webp|bmp)$/i.test(file.name);

    /* ------------------------------------------------------------
       IMAGENS
       ------------------------------------------------------------ */

    async function canvasToJpeg(canvas) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
        if (!blob) throw new Error("não foi possível converter a imagem");
        return new Uint8Array(await blob.arrayBuffer());
    }

    /** Imagem (respeita a orientação da fotografia) -> JPEG reduzido. */
    async function imageToJpeg(file) {
        const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

        try {
            const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));

            const context = canvas.getContext("2d");
            context.fillStyle = "#fff";   // PNG com transparência: fundo branco
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

            return await canvasToJpeg(canvas);
        } finally {
            bitmap.close?.();
        }
    }

    /** Página A4 (ao alto ou deitada, conforme a imagem) com a imagem centrada. */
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

    /* ------------------------------------------------------------
       PDFs
       ------------------------------------------------------------ */

    async function addPdfPages(pdf, file) {
        const { PDFDocument } = root.PDFLib;
        const bytes = await file.arrayBuffer();
        let source = null;

        try {
            source = await PDFDocument.load(bytes, { ignoreEncryption: true });
        } catch (_) {
            source = null;
        }

        // PDF normal: cópia direta das páginas (texto nítido, ficheiro leve).
        if (source && !source.isEncrypted) {
            const pages = await pdf.copyPages(source, source.getPageIndices());
            pages.forEach(page => pdf.addPage(page));
            return;
        }

        // PDF protegido ou que o pdf-lib não abre: desenha cada página como imagem.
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

    /* ------------------------------------------------------------
       PACOTE
       ------------------------------------------------------------ */

    /**
     * contractBytes: PDF do contrato (Uint8Array).
     * Devolve { bytes, included: [nomes], skipped: [{ name, reason }] }.
     */
    async function build(contractBytes) {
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
                console.warn(`[Cartrack Pacote] ${file.name}:`, error);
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
