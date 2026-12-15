// Generic helpers with no business rules: DOM, dates, ids, extension
// resources, downloads.

(function (root) {
    "use strict";

    const $ = id => document.getElementById(id);

    // dd/mm/yyyy
    function today() {
        const date = new Date();

        return [
            String(date.getDate()).padStart(2, "0"),
            String(date.getMonth() + 1).padStart(2, "0"),
            date.getFullYear()
        ].join("/");
    }

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    // Strip accents (NFD + combining marks).
    const stripAccents = value =>
        String(value ?? "")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "");

    // e.g. vehicle_1717..._k3j2h1a
    const createId = prefix =>
        `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    // Reads a file bundled with the extension as an ArrayBuffer.
    const fetchAsset = path =>
        fetch(chrome.runtime.getURL(path)).then(response => response.arrayBuffer());

    // Big libraries (JSZip, pdf-lib, Tesseract) are loaded on first use, not on
    // start, so the side panel opens fast. loadLib() resolves once the global
    // exists; app.js also warms them up in the background after start.
    const LIBS = {
        jszip: { global: "JSZip", src: "lib/jszip.min.js" },
        pdflib: { global: "PDFLib", src: "lib/pdf-lib.min.js" },
        tesseract: { global: "Tesseract", src: "lib/tesseract/tesseract.min.js" }
    };
    const libPromises = {};

    function loadLib(name) {
        const lib = LIBS[name];
        if (!lib) return Promise.reject(new Error(`Biblioteca desconhecida: ${name}`));
        if (root[lib.global]) return Promise.resolve(root[lib.global]);

        if (!libPromises[name]) {
            libPromises[name] = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = lib.src;
                script.onload = () => root[lib.global]
                    ? resolve(root[lib.global])
                    : reject(new Error(`A biblioteca ${lib.global} não carregou.`));
                script.onerror = () => reject(new Error(`Não foi possível carregar ${lib.src}.`));
                document.head.appendChild(script);
            }).catch(error => {
                delete libPromises[name]; // let the next call try again
                throw error;
            });
        }
        return libPromises[name];
    }

    // Transforms an input's value without moving the caret (used by the
    // uppercase-as-you-type fields).
    function transformInputValue(input, transform) {
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const next = transform(input.value);

        if (input.value !== next) {
            input.value = next;
            try { input.setSelectionRange(start, end); } catch (_) { /* no selection support */ }
        }
    }

    function downloadBlob(blob, fileName) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = fileName;
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    // Status line message. type: "info" | "success" | "warning" | "error".
    function showStatus(element, message, state = "info") {
        if (!element) return;
        element.textContent = message;
        element.dataset.state = state;
    }

    // Strip characters that aren't allowed in file names, and trailing dots and
    // spaces (Windows drops them; "Lda." would give "Lda..docx").
    const safeFileName = value => String(value || "")
        .replace(/[\\/:*?"<>|]/g, "_")
        .replace(/[.\s]+$/, "");

    // First and last name only, for file names:
    // "KAÍKE EDGARD AZEVEDO PRADO" -> "KAÍKE PRADO".
    const firstLastName = value => {
        const words = String(value || "").trim().split(/\s+/).filter(Boolean);
        return words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : words.join(" ");
    };

    root.CTUtils = {
        firstLastName,
        $,
        today,
        sleep,
        stripAccents,
        createId,
        fetchAsset,
        loadLib,
        transformInputValue,
        downloadBlob,
        safeFileName,
        showStatus
    };

})(globalThis);
