// In-extension PDF preview (contract or client package) rendered with
// PDF.js before downloading. Modal markup: #ctPdfPreview in sidepanel.html.
// Click a page to zoom. "Descarregar" saves exactly the previewed bytes;
// closing never downloads anything.

(function (root) {
    "use strict";

    const { $, downloadBlob } = root.CTUtils;

    let session = 0;   // bumped on every open so an older render stops

    async function renderPages(bytes, container, current) {
        const pdfjs = await root.CTDocumentReader.loadPdfJs();
        const task = pdfjs.getDocument(root.CTDocumentReader.pdfOptions(bytes.slice()));

        try {
            const pdf = await task.promise;
            const info = $("ctPreviewInfo");
            if (info) info.textContent = `${pdf.numPages} página(s)`;

            // Render at 2x the visible width so zoomed pages stay sharp.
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
     * Resolves true if the user downloaded, false if they closed it.
     */
    function show({ bytes, fileName, title, note = "", downloadLabel = "Descarregar" }) {
        const modal = $("ctPdfPreview");
        const pages = $("ctPreviewPages");
        const download = $("ctPreviewDownload");
        const close = $("ctPreviewClose");

        // No modal markup: download directly, like before.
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
            console.error("[Cartrack Preview]", error);
            if (current !== session) return;
            const message = document.createElement("p");
            message.className = "ct-preview-error";
            message.textContent = "Não foi possível mostrar o PDF: " + (error?.message || "erro") +
                ". Podes descarregá-lo na mesma.";
            pages.appendChild(message);
        });

        return new Promise(resolve => {
            function finish(downloaded) {
                session++;   // stop the render in progress
                modal.hidden = true;
                root.CTDialog?.syncModals?.();   // panel usable again before focus returns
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
