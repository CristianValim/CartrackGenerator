/* ============================================================
   CARTRACK — DOCUMENTOS / IMPORTAÇÃO E ANÁLISE (orquestrador)

   Fluxo de cada documento da sessão:
   1. Leitura do texto (document-reader.js: TXT, DOCX, PDF, OCR).
   2. Classificação (document-classifier.js).
   3. PDFs de DUA (ou não identificados): leitura por zonas (dua-ocr.js).
   4. Interpretação com o parser do tipo (certidão, CC/passaporte,
      DUA, listagem, IBAN).
   5. Emissão de um evento com os dados (core/events.js); o módulo
      de contratos aplica-os e responde com o resultado, que entra
      no resumo final.

   Mantém a lista de ficheiros da sessão (só em memória; os bytes
   não são guardados no chrome.storage) e o estado de cada um.

   PRIVACIDADE: tudo é processado localmente; o texto extraído
   não é guardado nem registado na consola.

   Depende de: CTDocumentReader, CTDocumentClassifier, CTDuaOcr,
               CT*Parser, CTDocumentList, CTEvents, CTUtils
   Global exposto: CTDocumentAI
   ============================================================ */

(function (root) {
    "use strict";

    const { $ } = root.CTUtils;
    const Reader = root.CTDocumentReader;
    const List = root.CTDocumentList;
    const { KINDS } = root.CTDocumentClassifier;
    const { NAMES, emit } = root.CTEvents;

    let selectedFiles = [];
    let isExtracting = false;
    let queuedRun = false;   // ficheiros adicionados durante uma análise
    let carriedSummary = ""; // resumo da ronda anterior (quando há fila)
    const documentStates = new Map();

    const PENDING = () => ({ status: "pending", label: "A aguardar processamento" });

    /* ------------------------------------------------------------
       ESTADO E MENSAGENS
       ------------------------------------------------------------ */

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

    /** Atualiza a barra de progresso de um ficheiro sem redesenhar a lista. */
    function setProgress(file, percent, progressLabel) {
        const state = { ...stateOf(file), progress: percent, progressLabel };
        documentStates.set(file, state);
        List.updateProgress(file, state);
        if (progressLabel) setStatus(progressLabel);
    }

    /** Converte o progresso de uma fase (0–100) para o intervalo [from, to]. */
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
        if (button) button.disabled = !selectedFiles.length || isExtracting;

        const selected = $("aiSelectedFiles");
        if (selected) {
            selected.textContent = selectedFiles.length
                ? `${selectedFiles.length} documento(s) na sessão`
                : "";
        }

        if (!selectedFiles.length) setStatus("Seleciona ou arrasta documentos para começar.");
    }

    /* ------------------------------------------------------------
       GESTÃO DA LISTA DE FICHEIROS
       ------------------------------------------------------------ */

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

        // A análise começa sozinha (só os ficheiros novos).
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

    /* ------------------------------------------------------------
       INTERPRETAÇÃO POR TIPO

       Cada função interpreta o texto, emite o evento do tipo e
       espera que o módulo de contratos aplique os dados.
       Devolve o estado final do cartão:
       { status, label, error?, notes? }
       ------------------------------------------------------------ */

    const PROCESSED = { status: "success", label: "Processado — confirme os dados" };

    /*
     * Segunda leitura OCR, só para documentos digitalizados/fotografados em
     * que o IBAN ou o NIF não validou. Tenta cada variante pela ordem e
     * para na primeira que dá um valor válido:
     * - alta resolução (Título de Residência: números sobre o fundo de segurança);
     * - preto e branco (comprovativos com letra fina e cinzenta e tabelas);
     * - letra engrossada (o mesmo, digitalizações mais claras).
     */
    const RETRY_VARIANTS = [
        { maxSide: 4200, filter: "contrast", psm: "3" },
        { maxSide: 2400, filter: "threshold", threshold: 215, psm: "6" },
        { maxSide: 3200, filter: "bold", threshold: 200, psm: "3" }
    ];

    /** Relê o documento até accept(texto) devolver um valor; senão, null. */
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
                console.warn(`[Cartrack Document AI] Segunda leitura falhou (${file.name}):`, error);
            }
        }

        return null;
    }

    /** Emite e converte as respostas dos ouvintes no estado do cartão. */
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

            // Declaração de compra (moto/carro ainda sem DUA): traz também o titular.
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
                    ? { ...outcome, label: "IBAN validado e preenchido — confirme os dados" }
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

            // Rótulo do NIF lido mas número inválido (ex.: Título de Residência
            // com o fundo de segurança): relê e completa o que faltar.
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
                ? { ...outcome, label: `${label}: ${identity.name ? "nome lido" : "NIF lido"} — confirme os dados` }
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

    /* ------------------------------------------------------------
       ANÁLISE DE UM DOCUMENTO
       ------------------------------------------------------------ */

    /**
     * Confiança OCR por campo do DUA (0–100), ou {} se não houve OCR.
     *
     * 1. Confiança das palavras que formam o valor lido (matrícula/modelo),
     *    nas zonas desse campo (PDF) ou na imagem inteira (fotografia).
     * 2. Se o valor não aparecer tal e qual (ex.: foi corrigido 0→O),
     *    usa a confiança da zona (PDF) ou a geral (fotografia) — e, como
     *    houve correção, normalmente fica abaixo do limite e pede confirmação.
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

        // Leitura: até 80% (PDF) ou 90% (restantes).
        const result = await Reader.read(file, phase(file, 0, isPdf ? 80 : 90));
        let text = String(result.text || "").trim();

        if (!text) throw new Error("Não foi encontrado texto.");

        let kind = root.CTDocumentClassifier.classify(text, file.name);
        let crop = null;

        // PDF não identificado ou DUA: tenta a leitura por zonas.
        if (isPdf && (kind === KINDS.DUA || kind === KINDS.UNKNOWN)) {
            try {
                setState(file, { ...stateOf(file), status: "processing", kind, label: "A melhorar a leitura do PDF" });
                setStatus(`A melhorar a leitura do documento: ${file.name}`);

                const cropped = await root.CTDuaOcr.readRegions(file, text, phase(file, 80, 95));

                if (cropped.text) text = cropped.text;
                crop = cropped;
                kind = root.CTDocumentClassifier.classify(text, file.name);
            } catch (cropError) {
                // Sem recortes, mantém-se a extração integral.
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

    /* ------------------------------------------------------------
       ANÁLISE DE TODOS OS DOCUMENTOS
       ------------------------------------------------------------ */

    /**
     * Analisa os documentos da sessão. O botão analisa todos (de novo); ao
     * adicionar ficheiros a análise começa sozinha só para os que ainda não
     * foram analisados (pendingOnly). Ficheiros adicionados durante uma
     * análise ficam em fila e são analisados logo a seguir.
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
                if (!selectedFiles.includes(file)) continue;   // removido entretanto

                setStatus(`A analisar ${index + 1} de ${targets.length}: ${file.name}`);

                try {
                    const result = await analyzeFile(file);

                    counts[result.kind]++;
                    if (result.error) errors.push(result.error);
                    notes.push(...result.notes);

                } catch (error) {
                    console.error(`[Cartrack Document AI] Erro em ${file.name}:`, error);

                    errors.push(`${file.name}: ${error?.message || "erro de leitura"}`);
                    setState(file, { status: "error", label: "Erro de leitura", progress: 100, progressLabel: "Erro de leitura" });
                }
            }

            const summary = [
                `${targets.length} ficheiro(s) analisado(s)`,
                `${counts[KINDS.CERTIFICATE]} Certidão(ões)`,
                ...(counts[KINDS.IDENTITY] ? [`${counts[KINDS.IDENTITY]} doc. de identificação (CC, passaporte, NIF)`] : []),
                `${counts[KINDS.IBAN]} comprovativo(s) de IBAN`,
                `${counts[KINDS.DUA]} DUA`,
                `${counts[KINDS.VEHICLE_LIST]} listagem(ns) de viaturas`,
                `${counts[KINDS.UNKNOWN]} não identificado(s)`
            ].join(" · ");

            // Resumo final: contagens, avisos e o que foi aplicado ao contrato.
            // Se esta ronda veio de ficheiros em fila, mantém o resumo da ronda anterior.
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
            }

            if (input) input.disabled = false;

            renderList();

            // Ficheiros que chegaram durante a análise.
            if (queuedRun) {
                queuedRun = false;
                carriedSummary = $("aiDocumentStatus")?.textContent || "";
                setTimeout(() => analyzeAll({ pendingOnly: true }), 0);
            }
        }
    }

    /* ------------------------------------------------------------
       INICIALIZAÇÃO
       ------------------------------------------------------------ */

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
        /** Analisa os documentos da sessão (o mesmo que o botão). */
        analyze: analyzeAll,
        /** Remove todos os documentos da sessão. */
        clear,
        /** Ficheiros da sessão, pela ordem da lista, com o tipo reconhecido (se já analisados). */
        files: () => selectedFiles.map(file => ({ file, kind: stateOf(file).kind || null }))
    };

})(globalThis);
