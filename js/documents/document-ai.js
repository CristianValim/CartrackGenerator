/*
 * Document import pipeline. For each file in the session:
 *   1. read the text (document-reader.js: TXT, DOCX, PDF, OCR)
 *   2. classify it (document-classifier.js)
 *   3. DUA or unknown PDFs: crop-based re-read (dua-ocr.js)
 *   4. run the parser for that type (certificate, ID, DUA, list, IBAN)
 *   5. emit an event (core/events.js); contracts applies the data and
 *      replies, and the reply goes into the final summary.
 * Files live in memory only (bytes are never written to chrome.storage).
 * Everything runs locally and extracted text is never stored or logged.
 */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;
    const Reader = root.CTDocumentReader;
    const List = root.CTDocumentList;
    const { KINDS } = root.CTDocumentClassifier;
    const { NAMES, emit } = root.CTEvents;

    let selectedFiles = [];
    let isExtracting = false;
    let queuedRun = false;   // files added while an analysis was running
    let carriedSummary = ""; // previous round's summary (when there was a queue)
    const documentStates = new Map();

    const PENDING = () => ({ status: "pending", label: "A aguardar processamento" });

    // State and messages

    function setStatus(message, isError = false) {
        const status = $("aiDocumentStatus");
        if (!status) return;

        status.textContent = String(message || "");
        status.dataset.state = isError ? "error" : "normal";
    }

    const stateOf = file => documentStates.get(file) || PENDING();

    function setState(file, state) {
        documentStates.set(file, { progress: 0, ...state });
        renderList();
    }

    // Updates one file's progress bar without re-rendering the list.
    function setProgress(file, percent, progressLabel) {
        const state = { ...stateOf(file), progress: percent, progressLabel };
        documentStates.set(file, state);
        List.updateProgress(file, state);
        if (progressLabel) setStatus(progressLabel);
    }

    // Maps a step's 0–100 progress into [from, to].
    const phase = (file, from, to) => ({ percent, label }) =>
        setProgress(file, from + (to - from) * (Math.max(0, Math.min(100, percent)) / 100), label);

    function renderList() {
        List.render(selectedFiles, stateOf, isExtracting, {
            onReplace: replaceFile,
            onRemove: removeFile
        });
    }

    function syncFileInput() {
        const input = $("aiDocumentFile");
        if (!input || typeof DataTransfer === "undefined") return;

        const transfer = new DataTransfer();
        selectedFiles.forEach(file => transfer.items.add(file));
        input.files = transfer.files;
    }

    function updateSelectionStatus() {
        const button = $("aiExtractDocument");
        if (button) {
            button.disabled = !selectedFiles.length || isExtracting;
            button.hidden = !selectedFiles.length && !isExtracting;
        }

        const selected = $("aiSelectedFiles");
        if (selected) {
            selected.textContent = selectedFiles.length
                ? `${selectedFiles.length} documento(s) na sessão`
                : "";
        }

        if (!selectedFiles.length) setStatus("Seleciona ou arrasta documentos para começar.");
    }

    // File list

    const fileKey = file => `${file.name}:${file.size}:${file.lastModified}`;

    function addFiles(files) {
        const incoming = Array.from(files || []);
        const invalid = incoming.find(file => Reader.rejectionReason(file));

        if (invalid) {
            setStatus(`${invalid.name}: ${Reader.rejectionReason(invalid)}`, true);
            return;
        }

        const known = new Set(selectedFiles.map(fileKey));

        incoming.forEach(file => {
            if (known.has(fileKey(file))) return;

            selectedFiles.push(file);
            documentStates.set(file, PENDING());
            known.add(fileKey(file));
        });

        syncFileInput();
        renderList();
        updateSelectionStatus();

        // Analysis starts on its own, new files only.
        if (selectedFiles.length) analyzeAll({ pendingOnly: true });
    }

    function replaceFile(file, replacement) {
        if (Reader.rejectionReason(replacement)) {
            setStatus("O ficheiro de substituição é inválido ou excede 25 MB.", true);
            return;
        }

        const position = selectedFiles.indexOf(file);
        if (position < 0) return;

        selectedFiles[position] = replacement;
        documentStates.delete(file);
        documentStates.set(replacement, PENDING());

        syncFileInput();
        renderList();
        updateSelectionStatus();
        analyzeAll({ pendingOnly: true });
    }

    function removeFile(file) {
        selectedFiles = selectedFiles.filter(item => item !== file);
        documentStates.delete(file);

        syncFileInput();
        renderList();
        updateSelectionStatus();
    }

    function clear() {
        const input = $("aiDocumentFile");
        const button = $("aiExtractDocument");

        selectedFiles = [];
        documentStates.clear();

        if (input) input.value = "";
        if (button) button.disabled = true;

        renderList();
        updateSelectionStatus();
        setStatus("Documentos removidos da sessão.");
    }

    // The contract's client was cleared or replaced: the session files belong
    // to the previous client. Takes them out and returns them so "Desfazer"
    // can put them back (null when there were none).
    function detach() {
        if (!selectedFiles.length) return null;

        const saved = { files: selectedFiles, states: new Map(documentStates) };
        clear();
        setStatus("Os documentos do cliente anterior saíram da sessão.");

        return saved;
    }

    function reattach(saved) {
        if (!saved?.files?.length) return;

        selectedFiles = [...saved.files, ...selectedFiles.filter(file => !saved.files.includes(file))];
        saved.states.forEach((state, file) => documentStates.set(file, state));

        syncFileInput();
        renderList();
        updateSelectionStatus();
        setStatus(`${saved.files.length} documento(s) repostos na sessão.`);
    }

    // Per-type handlers. Each one parses the text, emits its event, waits for
    // contracts to apply the data and returns the card's final state:
    // { status, label, error?, notes? }

    const PROCESSED = { status: "success", label: "Processado — confirma os dados" };

    // Second OCR pass, only for scans/photos where the IBAN or NIF didn't
    // validate. Variants are tried in order until one gives a valid value:
    //  - high resolution (residence permit digits on the security background)
    //  - black and white (thin grey print and tables on bank proofs)
    //  - bold strokes (same, for lighter scans)
    const RETRY_VARIANTS = [
        { maxSide: 4200, filter: "contrast", psm: "3" },
        { maxSide: 2400, filter: "threshold", threshold: 215, psm: "6" },
        { maxSide: 3200, filter: "bold", threshold: 200, psm: "3" }
    ];

    // Re-reads the file until accept(text) returns something; null otherwise.
    async function retryRead(file, readResult, label, accept) {
        if (!file || !readResult?.scanned) return null;

        for (let index = 0; index < RETRY_VARIANTS.length; index++) {
            const progressLabel = `${label} (${index + 1}/${RETRY_VARIANTS.length})`;
            setState(file, { ...stateOf(file), status: "processing", label: progressLabel });
            setProgress(file, 96, progressLabel);

            try {
                const value = accept(await Reader.reread(file, RETRY_VARIANTS[index]));
                if (value) return value;
            } catch (error) {
                console.warn(`[Cartrack Document AI] Second OCR pass failed (${file.name}):`, error);
            }
        }

        return null;
    }

    // Emits the event and turns the listeners' replies into a card state.
    async function publish(eventName, detail, fileName) {
        const responses = await emit(eventName, detail);
        const failed = responses.find(response => response && response.ok === false);

        if (failed) {
            return { status: "review", label: "Lido — requer confirmação", error: `${fileName}: ${failed.message}` };
        }

        return {
            ...PROCESSED,
            notes: responses.map(response => response?.message).filter(Boolean)
        };
    }

    const HANDLERS = {
        [KINDS.CERTIFICATE]: (text, metadata) =>
            publish(NAMES.CERTIFICATE_EXTRACTED, {
                ...metadata,
                candidates: root.CTCertificateParser.parse(text)
            }, metadata.fileName),

        async [KINDS.DUA](text, metadata, readResult, crop) {
            const vehicle = root.CTDuaParser.parse(text);

            const outcome = await publish(NAMES.DUA_EXTRACTED, {
                ...metadata,
                vehicle,
                confidence: duaConfidence(readResult, crop, vehicle)
            }, metadata.fileName);

            // Purchase declaration (vehicle without a DUA yet) also names the buyer.
            const holder = root.CTIdentityParser?.parseHolder(text);
            if (!holder) return outcome;

            const holderOutcome = await publish(NAMES.IDENTITY_EXTRACTED, {
                ...metadata,
                identity: { kind: "declaration", ...holder }
            }, metadata.fileName);

            return {
                ...outcome,
                error: [outcome.error, holderOutcome.error].filter(Boolean).join(" | ") || undefined,
                notes: [...(outcome.notes || []), ...(holderOutcome.notes || [])]
            };
        },

        async [KINDS.VEHICLE_LIST](text, metadata) {
            let vehicles;

            try {
                vehicles = root.CTVehicleListParser.parse(text);
            } catch (error) {
                return {
                    status: "review",
                    label: "Listagem identificada, mas sem viaturas válidas",
                    error: `${metadata.fileName}: não foi possível importar a listagem: ${error.message}`
                };
            }

            return publish(NAMES.VEHICLE_LIST_EXTRACTED, { ...metadata, vehicles }, metadata.fileName);
        },

        async [KINDS.IBAN](text, metadata, readResult, crop, file) {
            let result = root.CTIbanParser.extract(text);

            if (!result.valid) {
                const retried = await retryRead(file, readResult, "A reler o IBAN com outras definições", retryText => {
                    const retry = root.CTIbanParser.extract(retryText);
                    return retry.valid ? retry : null;
                });
                if (retried) result = retried;
            }

            if (result.valid) {
                const outcome = await publish(NAMES.IBAN_EXTRACTED, { ...metadata, iban: result.iban }, metadata.fileName);

                return outcome.status === "success"
                    ? { ...outcome, label: "IBAN validado e preenchido — confirma os dados" }
                    : outcome;
            }

            return {
                status: "review",
                label: "IBAN por confirmar manualmente",
                error: result.found
                    ? `${metadata.fileName}: o IBAN encontrado não passou a validação (MOD 97); confirma-o manualmente`
                    : `${metadata.fileName}: comprovativo de IBAN identificado, mas não foi encontrado um IBAN português`
            };
        },

        async [KINDS.IDENTITY](text, metadata, readResult, crop, file) {
            const Parser = root.CTIdentityParser;
            let identity = Parser.parse(text);

            // NIF label is there but the number didn't validate (e.g. residence permit
            // security background): re-read and fill in whatever is missing.
            if (!identity.nif && identity.kind !== "passport" && Parser.hasNifLabel(text)) {
                const retried = await retryRead(file, readResult, "A reler o NIF com outras definições", retryText => {
                    const retry = Parser.parse(retryText);
                    return retry.nif ? retry : null;
                });

                if (retried) {
                    const fill = (key, value) => identity[key] ? identity[key] : value;
                    identity = {
                        ...identity,
                        nif: retried.nif,
                        street: fill("street", retried.street),
                        postalCode: fill("postalCode", retried.postalCode),
                        locality: fill("locality", retried.locality),
                        ...(!identity.name && retried.name
                            ? { name: retried.name, partial: "", surname: retried.surname, givenNames: retried.givenNames, source: retried.source }
                            : {})
                    };
                }
            }
            const label = { passport: "Passaporte", nif: "Certidão de NIF", residence: "Título de Residência" }[identity.kind] || "Cartão de Cidadão";

            if (!identity.name && !identity.nif && !identity.street && !identity.postalCode) {
                const partial = identity.partial ? ` (só se leu "${identity.partial}")` : "";
                return {
                    status: "review",
                    label: `${label} identificado, nome por confirmar`,
                    error: `${metadata.fileName}: ${label} lido, mas o nome não ficou completo${partial}. ` +
                        (identity.kind === "cc"
                            ? "Junta o verso do CC (lê-se o nome pelas linhas com «<<») ou preenche-o à mão"
                            : "Preenche-o à mão")
                };
            }

            const outcome = await publish(NAMES.IDENTITY_EXTRACTED, { ...metadata, identity }, metadata.fileName);

            return outcome.status === "success"
                ? { ...outcome, label: `${label}: ${identity.name ? "nome lido" : "NIF lido"} — confirma os dados` }
                : outcome;
        },

        async [KINDS.UNKNOWN](text, metadata) {
            return {
                status: "review",
                label: "Não foi possível identificar automaticamente",
                error: `${metadata.fileName}: tipo de documento não identificado`
            };
        }
    };

    // Single document

    /**
     * Per-field OCR confidence for a DUA (0–100), or {} when there was no OCR.
     * Uses the words that make up the plate/model value, from that field's crops
     * (PDF) or the whole image (photo). If the value isn't in the words as is
     * (an O/0 fix was applied) it falls back to the crop or overall confidence,
     * which is usually below the threshold, so the user is asked to confirm.
     */
    function duaConfidence(readResult, crop, vehicle) {
        const Ocr = root.CTOcr;
        const result = {};
        const usedOcr = readResult.confidence !== null && readResult.confidence !== undefined;

        ["matricula", "modelo"].forEach(field => {
            const cropWords = crop?.words?.[field];
            const words = cropWords?.length ? cropWords : (usedOcr ? readResult.words : null);

            const wordConfidence = vehicle?.[field] ? Ocr.confidenceOf(words, vehicle[field]) : null;

            if (wordConfidence !== null) {
                result[field] = wordConfidence;
            } else if (crop?.confidence?.[field] !== undefined) {
                result[field] = crop.confidence[field];
            } else if (usedOcr) {
                result[field] = readResult.confidence;
            }
        });

        return result;
    }

    async function analyzeFile(file) {
        setState(file, { status: "processing", label: "A identificar documento" });

        const isPdf = Reader.isPdf(file);

        // Reading gets 80% of the bar for PDFs, 90% otherwise.
        const result = await Reader.read(file, phase(file, 0, isPdf ? 80 : 90));
        let text = String(result.text || "").trim();

        if (!text) throw new Error("Não foi encontrado texto.");

        let kind = root.CTDocumentClassifier.classify(text, file.name);
        let crop = null;

        // Unknown PDF or DUA: try the crop-based read.
        if (isPdf && (kind === KINDS.DUA || kind === KINDS.UNKNOWN)) {
            try {
                setState(file, { ...stateOf(file), status: "processing", kind, label: "A melhorar a leitura do PDF" });
                setStatus(`A melhorar a leitura do documento: ${file.name}`);

                const cropped = await root.CTDuaOcr.readRegions(file, text, phase(file, 80, 95));

                if (cropped.text) text = cropped.text;
                crop = cropped;
                kind = root.CTDocumentClassifier.classify(text, file.name);
            } catch (cropError) {
                // No crops, keep the full-page text.
            }
        }

        const metadata = {
            fileName: file.name,
            mimeType: file.type || "",
            method: result.method,
            pages: result.pages,
            totalPages: result.totalPages,
            kind,
            extractedAt: new Date().toISOString()
        };

        setState(file, { ...stateOf(file), status: "processing", kind, label: "A extrair e validar dados" });
        setProgress(file, 96, "A extrair e validar dados");

        const outcome = await HANDLERS[kind](text, metadata, result, crop, file);

        setState(file, { status: outcome.status, kind, label: outcome.label, progress: 100, progressLabel: outcome.label });

        return { kind, error: outcome.error, notes: outcome.notes || [] };
    }

    // All documents

    /**
     * The button re-analyses everything; adding files starts an analysis of the
     * new ones only (pendingOnly). Files added during a run are queued and
     * analysed right after.
     */
    async function analyzeAll({ pendingOnly = false } = {}) {
        const button = $("aiExtractDocument");
        const input = $("aiDocumentFile");

        if (isExtracting) {
            if (pendingOnly) queuedRun = true;
            return;
        }

        const targets = selectedFiles.filter(file => !pendingOnly || stateOf(file).status === "pending");
        if (!targets.length) return;

        isExtracting = true;

        if (button) {
            button.disabled = true;
            button.textContent = "A analisar documentos…";
        }

        if (input) input.disabled = true;

        const counts = { [KINDS.CERTIFICATE]: 0, [KINDS.IDENTITY]: 0, [KINDS.IBAN]: 0, [KINDS.DUA]: 0, [KINDS.VEHICLE_LIST]: 0, [KINDS.UNKNOWN]: 0 };
        const errors = [];
        const notes = [];

        try {
            for (let index = 0; index < targets.length; index++) {
                const file = targets[index];
                if (!selectedFiles.includes(file)) continue;   // removed meanwhile

                setStatus(`A analisar ${index + 1} de ${targets.length}: ${file.name}`);

                try {
                    const result = await analyzeFile(file);

                    counts[result.kind]++;
                    if (result.error) errors.push(result.error);
                    notes.push(...result.notes);

                } catch (error) {
                    console.error(`[Cartrack Document AI] Failed on ${file.name}:`, error);

                    errors.push(`${file.name}: ${error?.message || "erro de leitura"}`);
                    setState(file, { status: "error", label: "Erro de leitura", progress: 100, progressLabel: "Erro de leitura" });
                }
            }

            // Only what was found ("3 documentos lidos: 1 certidão, 2 DUA."),
            // and the unidentified ones apart, since they need a look.
            const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
            const found = [
                [KINDS.CERTIFICATE, "certidão", "certidões"],
                [KINDS.IDENTITY, "doc. de identificação", "docs. de identificação"],
                [KINDS.IBAN, "comprovativo de IBAN", "comprovativos de IBAN"],
                [KINDS.DUA, "DUA", "DUA"],
                [KINDS.VEHICLE_LIST, "listagem de viaturas", "listagens de viaturas"]
            ]
                .filter(([kind]) => counts[kind])
                .map(([kind, one, many]) => count(counts[kind], one, many));
            const unknown = counts[KINDS.UNKNOWN];

            const summary =
                count(targets.length - errors.length, "documento lido", "documentos lidos") +
                (found.length ? `: ${found.join(", ")}.` : ".") +
                (unknown ? ` ${count(unknown, "não identificado", "não identificados")}: confirma-o${unknown === 1 ? "" : "s"} na lista.` : "");

            // Final summary: counts, warnings and what was applied to the contract.
            // If this round came from queued files, keep the previous round's summary.
            setStatus(
                (carriedSummary ? carriedSummary + "\n\n" : "") +
                summary +
                (errors.length ? `\nAtenção: ${errors.join(" | ")}` : "") +
                (notes.length ? `\n${notes.join("\n")}` : ""),
                errors.length > 0
            );
            carriedSummary = "";

        } finally {
            isExtracting = false;

            if (button) {
                button.disabled = !selectedFiles.length;
                button.textContent = "Voltar a analisar documentos";
                button.hidden = !selectedFiles.length;
            }

            if (input) input.disabled = false;

            renderList();

            // Files that arrived during the analysis.
            if (queuedRun) {
                queuedRun = false;
                carriedSummary = $("aiDocumentStatus")?.textContent || "";
                setTimeout(() => analyzeAll({ pendingOnly: true }), 0);
            }
        }
    }

    // Init

    function init() {
        const input = $("aiDocumentFile");
        const button = $("aiExtractDocument");
        const dropzone = input?.closest(".document-picker");

        if (!input) return;

        if (button) {
            button.disabled = true;
            button.addEventListener("click", analyzeAll);
        }

        input.addEventListener("change", () => addFiles(input.files));

        if (dropzone) {
            ["dragenter", "dragover"].forEach(type => dropzone.addEventListener(type, event => {
                event.preventDefault();
                dropzone.classList.add("is-dragover");
            }));

            ["dragleave", "drop"].forEach(type => dropzone.addEventListener(type, event => {
                event.preventDefault();
                dropzone.classList.remove("is-dragover");
            }));

            dropzone.addEventListener("drop", event => addFiles(event.dataTransfer?.files));
        }
    }

    root.CTDocumentAI = {
        init,
        // Same as the button.
        analyze: analyzeAll,
        clear,
        detach,
        reattach,
        // Session files in list order, with the detected type once analysed.
        files: () => selectedFiles.map(file => ({ file, kind: stateOf(file).kind || null }))
    };

})(globalThis);
