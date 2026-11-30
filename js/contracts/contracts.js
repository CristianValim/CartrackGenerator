/* ============================================================
   CARTRACK — CONTRATOS / CONTROLADOR DO MÓDULO

   Liga a vista "Contratos":
   - recebe os dados extraídos pelo módulo de documentos
     (Certidão, DUA, listagem de viaturas, IBAN) e aplica-os;
   - importação do CRM, adicionar viatura e limpar dados
     (com o modal de confirmação da extensão).

   - geração do contrato PDF (AcroForm) depois de verificados
     os dados (erros impedem; avisos pedem confirmação).

   Depende de: CTContractForm, CTContractVehicles, CTEvents,
               CTCrm, CTDialog, CTUtils, CTContractValidation,
               CTContractRegistry, CTContractGen, CTSettings,
               CTContractConditions, CTContractServices, CTContractEmergency
   Global exposto: CTContracts
   ============================================================ */

(function (root) {
    "use strict";

    const { $, fetchAsset, downloadBlob, safeFileName } = root.CTUtils;
    const { NAMES, on } = root.CTEvents;
    const Form = root.CTContractForm;
    const Vehicles = root.CTContractVehicles;
    const Conditions = root.CTContractConditions;
    const Services = root.CTContractServices;
    const Emergency = root.CTContractEmergency;

    /* ------------------------------------------------------------
       DADOS VINDOS DOS DOCUMENTOS

       Cada ouvinte devolve { ok, message } através de
       event.detail.waitUntil(); o módulo de documentos junta as
       mensagens ao resumo final da análise.
       ------------------------------------------------------------ */

    /** Regista o trabalho do ouvinte para que o emissor espere por ele. */
    function respond(event, work) {
        const promise = work();
        event.detail?.waitUntil?.(promise);
        return promise;
    }

    async function applyCertificate(candidates) {
        try {
            const result = await Form.applyCertificate(candidates || {});

            return result.applied > 0
                ? {
                    ok: true,
                    message: `Certidão analisada: ${result.applied} campo(s) preenchido(s). ` +
                        "Revê e valida os dados diretamente nos campos do contrato."
                }
                : {
                    ok: false,
                    message: "A certidão foi lida, mas não foram identificados dados suficientes para preencher o contrato."
                };
        } catch (error) {
            console.error("[Cartrack Contratos] Erro ao aplicar a certidão:", error);
            return { ok: false, message: "O documento foi lido, mas ocorreu um erro ao preencher os campos." };
        }
    }

    async function applyDua(candidate, confidence, sourceFile) {
        if (!candidate) return { ok: false, message: "O DUA não tem dados para aplicar." };

        let result;

        try {
            result = Vehicles.applyDua(candidate, confidence, sourceFile);
        } catch (error) {
            console.error("[Cartrack DUA] Erro ao aplicar os dados:", error);
            return { ok: false, message: `O DUA foi reconhecido, mas não foi possível aplicar os dados: ${error.message}` };
        }

        try {
            await Form.save();
        } catch (error) {
            console.error("[Cartrack DUA] Erro ao guardar viatura:", error);
            return { ok: false, message: "Os dados do DUA foram reconhecidos, mas ocorreu um erro ao guardá-los." };
        }

        if (!result.hasValidPlate) {
            Form.setStatus("DUA importado para revisão. Confirma e corrige a matrícula da viatura.");

            return {
                ok: false,
                message: `${result.created ? "Viatura provisória criada" : "Viatura provisória atualizada"}. ` +
                    `${result.applied} outro(s) campo(s) preenchido(s). ` +
                    "A matrícula não foi validada. Confirma-a manualmente no DUA."
            };
        }

        Form.setStatus(result.created
            ? "DUA importado. A viatura foi adicionada ao contrato."
            : "DUA importado. Os dados da viatura existente foram atualizados.");

        const action = result.created ? "Nova viatura adicionada" : "Viatura existente atualizada";
        const fieldsText = result.applied
            ? `${result.applied} outro(s) campo(s) preenchido(s)`
            : "apenas a matrícula foi validada";

        return { ok: true, message: `${action}: ${result.plate} — ${fieldsText}.` };
    }

    async function applyVehicleList(list) {
        try {
            const { created, updated } = Vehicles.applyList(list);

            await Form.save();

            Form.setStatus(
                `${list.length} viatura(s) importada(s) da listagem. ` +
                "Confirma os dados antes de gerar o contrato."
            );

            return {
                ok: true,
                message: `Listagem processada: ${list.length} viatura(s) identificada(s). ` +
                    `${created} adicionada(s) e ${updated} atualizada(s).`
            };
        } catch (error) {
            console.error("[Cartrack Listagem] Erro ao importar viaturas:", error);
            return { ok: false, message: `Não foi possível importar a listagem: ${error.message}` };
        }
    }

    async function applyIban(iban) {
        return await Form.applyIban(String(iban || "").trim())
            ? { ok: true, message: "IBAN identificado, validado e preenchido automaticamente." }
            : { ok: false, message: "O IBAN foi identificado, mas não foi possível preenchê-lo." };
    }

    /* ------------------------------------------------------------
       AÇÕES DA VISTA
       ------------------------------------------------------------ */

    async function importFromCrm() {
        const button = $("importContractCrm");
        if (!button) return;

        button.disabled = true;
        button.textContent = "A importar dados...";

        try {
            const { id, data } = await root.CTCrm.readActiveLead({ rethrow: true });

            if (!id) {
                Form.setStatus("Abre uma ficha de lead no CRM e tenta novamente.");
                return;
            }

            if (!data) {
                Form.setStatus("Não foi possível encontrar os dados do cliente no CRM.");
                return;
            }

            await Form.applyCrm(data);
            await root.CTStorage.set({ [root.CTStorage.KEYS.CONTRACT_LEAD_ID]: id });

            Form.setStatus("Dados importados do CRM. Completa os campos em falta.");

        } catch (error) {
            console.error("Erro ao importar contrato:", error);
            Form.setStatus("Erro ao importar dados: " + error.message);

        } finally {
            button.disabled = false;
            button.textContent = "↻ Importar dados do CRM";
        }
    }

    async function clearContract() {
        const confirmed = await root.CTDialog.confirm({
            title: "Limpar dados do contrato?",
            message: "Tens a certeza de que pretendes limpar todos os dados do contrato? Esta ação não pode ser anulada.",
            confirmLabel: "Limpar dados"
        });

        if (!confirmed) return;

        await Form.clear();
        Form.setStatus("Dados do contrato limpos.");
    }

    /* ------------------------------------------------------------
       GERAÇÃO DO CONTRATO PDF
       ------------------------------------------------------------ */

    const { formatPhone } = root.CTFormat;

    /** Separa um número português em telemóvel (9…) ou telefone fixo (2…/3…), já formatado. */
    function splitPhone(phone) {
        const formatted = formatPhone(phone);
        const digits = formatted.replace(/\D/g, "");

        if (!digits) return { mobile: "", landline: "" };

        return /^[23]\d{8}$/.test(digits)
            ? { mobile: "", landline: formatted }
            : { mobile: formatted, landline: "" };
    }

    /** "€ 11,00"; um valor de 0 é escrito como OFERTA. */
    function money(value, { zeroAsOffer = true } = {}) {
        const price = Services.parsePrice(value);
        if (zeroAsOffer && price === 0) return "OFERTA";
        return `€ ${Services.formatPrice(value) || value || "0,00"}`;
    }

    /** Valor de um adicional: "€ 3,00 / MÊS", "€ 100,00 INSTALAÇÃO" ou "OFERTA". */
    function extraAmount(price, billing) {
        const text = money(price);
        if (text === "OFERTA") return text;
        return billing === "instalacao" ? `${text} INSTALAÇÃO` : `${text} / MÊS`;
    }

    /**
     * Texto do "Serviço Mensal" (valor por viatura).
     * Um só serviço: "€ 11,00". Vários: "€ 9,00 (CN5) / € 11,00 (CTG3 + CAN)".
     */
    function monthlyText(serviceIds, prices) {
        if (serviceIds.length === 1) return money(prices[serviceIds[0]]);

        return serviceIds
            .map(id => `${money(prices[id])} (${Services.getService(id).label})`)
            .join(" / ");
    }

    /** Gerente: só o primeiro e o último nome ("JOÃO MANUEL SILVA" -> "JOÃO SILVA"). */
    function shortName(fullName) {
        const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
        return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts.join(" ");
    }

    /**
     * Linhas dos contactos de emergência: o gerente primeiro (com o
     * telefone da empresa), depois os contactos adicionados.
     */
    function emergencyRows(data) {
        const rows = [];
        const manager = shortName(data.contractContact);

        if (manager) {
            rows.push({ name: manager, relation: "GERENTE", phone: formatPhone(data.contractPhone), manager: true });
        }

        Emergency.filled().forEach(contact => rows.push({ ...contact, phone: formatPhone(contact.phone) }));

        return rows;
    }

    /**
     * Serviços adicionais ativos, já com o texto para o PDF.
     * didText / immobilizerText: campos próprios do PDF;
     * others: linhas "Outros" (página 1);
     * vehicleLabels: coluna "Outros" dos periféricos de cada viatura.
     */
    function extrasValues(extras) {
        const result = { did: false, didText: "", immobilizerText: "", others: [], vehicleLabels: [], installationTotal: 0 };

        if (extras.did?.enabled) {
            result.did = true;
            result.didText = extraAmount(extras.did.price, "mensal");
        }

        if (extras.tacografo?.enabled) {
            result.others.push({ label: Services.EXTRAS.tacografo.short, value: extraAmount(extras.tacografo.price, "mensal") });
            result.vehicleLabels.push(Services.EXTRAS.tacografo.vehicleLabel);
        }

        if (extras.imobilizacao?.enabled) {
            result.immobilizerText = extraAmount(extras.imobilizacao.price, "instalacao");
            result.installationTotal += Services.parsePrice(extras.imobilizacao.price) || 0;
            result.vehicleLabels.push(Services.EXTRAS.imobilizacao.vehicleLabel);
        }

        if (extras.outro?.enabled) {
            const billing = extras.outro.billing === "instalacao" ? "instalacao" : "mensal";
            result.others.push({ label: extras.outro.name, value: extraAmount(extras.outro.price, billing) });
            result.vehicleLabels.push(extras.outro.name);
            if (billing === "instalacao") result.installationTotal += Services.parsePrice(extras.outro.price) || 0;
        }

        return result;
    }

    /** Valores do contrato (chaves usadas em contract-registry.js). */
    async function buildContractValues() {
        const data = Form.getData();
        const profile = await root.CTSettings.getProfile();
        const conditions = Conditions.get();
        const extras = extrasValues(conditions.extras);

        // Coluna "Outros" dos periféricos: adicionais (o serviço CTG3 + CAN já é a coluna CAN).
        const peripherals = extras.vehicleLabels.filter(Boolean).join(" / ");

        const vehicles = Vehicles.forContract().map(vehicle => {
            const serviceId = vehicle.service || conditions.defaultService;
            const service = Services.getService(serviceId);
            const type = Services.VEHICLE_TYPES.find(item => item.id === vehicle.tipologia);

            return {
                ...vehicle,
                serviceId,
                serviceLabel: service.label,
                can: service.can,
                did: extras.did,
                peripheralsText: peripherals,
                tipologiaText: vehicle.tipologia === "outros" ? vehicle.tipologiaOutros : "",
                tipologiaLabel: type
                    ? (type.id === "outros" ? vehicle.tipologiaOutros || "OUTROS" : `${type.group} ${type.label}`)
                    : ""
            };
        });

        // Serviços na ordem do catálogo, só os usados pelas viaturas.
        const serviceIds = Services.SERVICE_ORDER.filter(id => vehicles.some(v => v.serviceId === id));

        return {
            // Gestor de Conta = nome da assinatura (Config.), em maiúsculas.
            accountManager: (profile?.name || "").toLocaleUpperCase("pt-PT"),
            company: data.contractCompany,
            nif: data.contractNif,
            street: data.contractStreet,
            postalCode: data.contractPostalCode,
            locality: data.contractLocality,
            ...splitPhone(data.contractPhone),
            email: data.contractEmail,
            invoiceEmail: data.contractEmail,
            iban: data.contractIban,
            // A data do contrato fica em branco, para o cliente preencher.

            term: conditions.term,
            prices: conditions.prices,
            serviceIds,
            monthly: serviceIds.length ? monthlyText(serviceIds, conditions.prices) : "",
            canbus: vehicles.some(vehicle => vehicle.can) ? "OFERTA" : "",

            // Serviços adicionais
            extras: conditions.extras,
            didText: extras.didText,
            immobilizerText: extras.immobilizerText,
            otherExtras: extras.others,
            // Instalação por viatura: soma dos adicionais com instalação ("€ 0,00" se nenhum).
            installation: money(extras.installationTotal, { zeroAsOffer: false }),

            emergencyContacts: emergencyRows(data),
            vehicles
        };
    }

    const bulletList = items => items.map(item => `• ${item}`).join("\n");

    async function generateContract() {
        const button = $("generateContract");
        const definition = root.CTContractRegistry.get($("contractTemplate")?.value || "fleet");

        if (!button || !definition) return;

        button.disabled = true;
        button.textContent = "A verificar dados…";

        try {
            await Form.save();

            const values = await buildContractValues();
            const { errors, warnings } = root.CTContractValidation.checkContract(values);

            if (errors.length) {
                Form.setStatus("Não é possível gerar o contrato:\n" + bulletList(errors));
                return;
            }

            if (warnings.length) {
                const confirmed = await root.CTDialog.confirm({
                    title: "Gerar o contrato com avisos?",
                    message: bulletList(warnings),
                    confirmLabel: "Gerar mesmo assim"
                });

                if (!confirmed) {
                    Form.setStatus("Geração cancelada. Revê os avisos e volta a gerar.");
                    return;
                }
            }

            button.textContent = "A preencher o contrato…";

            const template = await fetchAsset(definition.file);
            const result = await root.CTContractGen.fill(definition, values, template);

            downloadBlob(
                new Blob([result.bytes], { type: "application/pdf" }),
                definition.downloadName(safeFileName(values.company))
            );

            Form.setStatus(
                `Contrato PDF preenchido e descarregado: ${result.vehicleCount} viatura(s), ` +
                `fidelização de ${values.term} meses, serviço mensal ${values.monthly}` +
                (result.annexPages ? `, com ${result.annexPages} folha(s) anexa(s).` : ".") +
                "\nCompleta no PDF a modalidade, o custo do equipamento e as assinaturas."
            );

        } catch (error) {
            console.error("[Cartrack Contratos] Erro ao gerar o contrato:", error);
            Form.setStatus("Erro ao gerar o contrato: " + error.message);

        } finally {
            button.disabled = false;
            button.textContent = "Gerar contrato PDF";
        }
    }

    /* ------------------------------------------------------------
       INICIALIZAÇÃO
       ------------------------------------------------------------ */

    function init() {
        Vehicles.configure({
            getDefaultService: () => Conditions.get().defaultService,
            getCanRequired: () => Conditions.canRequired(),
            onChange: change => {
                Form.saveInBackground();
                // Uma viatura passou a usar outro serviço: mostra o respetivo preço.
                if (change?.serviceChanged) Conditions.refreshPrices();
            }
        });

        Conditions.init({
            getServicesInUse: () => Vehicles.servicesInUse(),
            onChange: change => {
                if (change?.canRequired && Conditions.canRequired()) {
                    // Viaturas com CN5 escolhido à mão passam para o serviço do contrato (com CAN).
                    Vehicles.enforceCanService();
                    Conditions.refreshPrices();
                } else if (change?.defaultServiceChanged || change?.canRequired) {
                    // Os cartões mostram "Igual ao contrato (<serviço>)" e as opções disponíveis.
                    Vehicles.render();
                }

                Form.saveInBackground();
            }
        });

        Emergency.init({ onChange: () => Form.saveInBackground() });

        Form.init();

        $("addContractVehicle")?.addEventListener("click", () => Vehicles.add());
        $("clearContract")?.addEventListener("click", clearContract);
        $("importContractCrm")?.addEventListener("click", importFromCrm);
        $("generateContract")?.addEventListener("click", generateContract);

        on(NAMES.CERTIFICATE_EXTRACTED, event =>
            respond(event, () => applyCertificate(event.detail.candidates)));

        on(NAMES.DUA_EXTRACTED, event =>
            respond(event, () => applyDua(event.detail.vehicle, event.detail.confidence, event.detail.fileName)));

        on(NAMES.VEHICLE_LIST_EXTRACTED, event =>
            respond(event, () => applyVehicleList(event.detail.vehicles || [])));

        on(NAMES.IBAN_EXTRACTED, event =>
            respond(event, () => applyIban(event.detail.iban)));
    }

    root.CTContracts = {
        init,
        restore: () => Form.restore()
    };

})(globalThis);
