/* ============================================================
   CARTRACK — CONTRATOS / PRÉ-VISUALIZAÇÃO DO PDF

   Mostra um PDF gerado (contrato ou pacote do cliente) dentro da
   extensão, página a página (PDF.js), antes de o descarregar.
   O HTML do modal está no fim do sidepanel.html (#ctPdfPreview).

   - Clicar numa página amplia-a (e volta ao tamanho normal).
   - "Descarregar" grava exatamente o ficheiro pré-visualizado.
   - Fechar (botão, Escape ou clique fora) não descarrega nada.

   Depende de: CTDocumentReader (PDF.js), CTUtils
   Global exposto: CTContractPreview
   ============================================================ */

(function (root) {
    "use strict";

    const { $, downloadBlob } = root.CTUtils;

    let session = 0;   // cada abertura invalida a renderização da anterior

    async function renderPages(bytes, container, current) {
        const pdfjs = await root.CTDocumentReader.loadPdfJs();
        const task = pdfjs.getDocument(root.CTDocumentReader.pdfOptions(bytes.slice()));

        try {
            const pdf = await task.promise;
            const info = $("ctPreviewInfo");
            if (info) info.textContent = `${pdf.numPages} página(s)`;

            // Resolução suficiente para ler ampliado (2× a largura visível).
            const target = Math.max(600, container.clientWidth * 2 * (window.devicePixelRatio || 1));

            for (let number = 1; number <= pdf.numPages; number++) {
                if (current !== session) return;

                const page = await pdf.getPage(number);
                const scale = target / page.getViewport({ scale: 1 }).width;
                const viewport = page.getViewport({ scale: Math.min(scale, 3) });

                const canvas = document.createElement("canvas");
                canvas.width = Math.round(viewport.width);
                canvas.height = Math.round(viewport.height);
                canvas.className = "ct-preview-page";
                canvas.title = `Página ${number} — clica para ampliar`;
                canvas.setAttribute("role", "img");
                canvas.setAttribute("aria-label", `Página ${number} de ${pdf.numPages}`);
                canvas.addEventListener("click", () => canvas.classList.toggle("is-zoomed"));

                const context = canvas.getContext("2d");
                context.fillStyle = "#fff";
                context.fillRect(0, 0, canvas.width, canvas.height);
                container.appendChild(canvas);

                await page.render({ canvasContext: context, viewport }).promise;
            }
        } finally {
            task.destroy?.();
        }
    }

    /**
     * options: { bytes: Uint8Array, fileName, title, note, downloadLabel }
     * Resolve com true se o utilizador descarregou o ficheiro, false se fechou.
     */
    function show({ bytes, fileName, title, note = "", downloadLabel = "Descarregar" }) {
        const modal = $("ctPdfPreview");
        const pages = $("ctPreviewPages");
        const download = $("ctPreviewDownload");
        const close = $("ctPreviewClose");

        // Sem o HTML do modal, descarrega diretamente (comportamento antigo).
        if (!modal || !pages || !download || !close) {
            downloadBlob(new Blob([bytes], { type: "application/pdf" }), fileName);
            return Promise.resolve(true);
        }

        const current = ++session;

        $("ctPreviewTitle").textContent = title;
        $("ctPreviewFile").textContent = fileName;
        $("ctPreviewInfo").textContent = "A preparar a pré-visualização…";

        const noteElement = $("ctPreviewNote");
        noteElement.textContent = note;
        noteElement.hidden = !note;

        download.textContent = downloadLabel;
        pages.replaceChildren();
        pages.scrollTop = 0;

        const previousFocus = document.activeElement;
        modal.hidden = false;
        download.focus();

        renderPages(bytes, pages, current).catch(error => {
            console.error("[Cartrack Pré-visualização]", error);
            if (current !== session) return;
            const message = document.createElement("p");
            message.className = "ct-preview-error";
            message.textContent = "Não foi possível mostrar o PDF: " + (error?.message || "erro") +
                ". Podes descarregá-lo na mesma.";
            pages.appendChild(message);
        });

        return new Promise(resolve => {
            function finish(downloaded) {
                session++;   // interrompe a renderização em curso
                modal.hidden = true;
                pages.replaceChildren();
                download.removeEventListener("click", onDownload);
                close.removeEventListener("click", onClose);
                modal.removeEventListener("click", onBackdrop);
                document.removeEventListener("keydown", onKey);
                previousFocus?.focus?.();
                resolve(downloaded);
            }

            function onDownload() {
                downloadBlob(new Blob([bytes], { type: "application/pdf" }), fileName);
                finish(true);
            }

            const onClose = () => finish(false);
            const onBackdrop = event => { if (event.target === modal) finish(false); };
            const onKey = event => { if (event.key === "Escape") finish(false); };

            download.addEventListener("click", onDownload);
            close.addEventListener("click", onClose);
            modal.addEventListener("click", onBackdrop);
            document.addEventListener("keydown", onKey);
        });
    }

    root.CTContractPreview = { show };

})(globalThis);
