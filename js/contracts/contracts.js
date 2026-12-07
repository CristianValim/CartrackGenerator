/*
 * Contracts view controller:
 *  - applies data coming from the documents module (certificate, ID, DUA,
 *    vehicle list, IBAN);
 *  - CRM import, add vehicle, clear (with the confirm modal);
 *  - contract template (Empresa/Frota, Carwatch, Mota): shows the right
 *    panels and texts, asks first if the vehicles won't fit the new template;
 *  - "Criar contrato a partir desta proposta" (event from proposals);
 *  - live review and summary (contract-review.js);
 *  - PDF generation once the data checks out (errors block, warnings ask).
 */

(function (root) {
    "use strict";

    const { $, fetchAsset, downloadBlob, safeFileName } = root.CTUtils;
    const { NAMES, on } = root.CTEvents;
    const Form = root.CTContractForm;
    const Vehicles = root.CTContractVehicles;
    const Conditions = root.CTContractConditions;
    const Services = root.CTContractServices;
    const Emergency = root.CTContractEmergency;
    const PrivateConditions = root.CTContractPrivateConditions;
    const Review = root.CTContractReview;

    // Data from documents. Each listener replies { ok, message } through
    // event.detail.waitUntil(); the documents module adds the messages to its
    // final summary.

    // Registers the listener's work so the emitter waits for it.
    function respond(event, work) {
        const promise = work();
        event.detail?.waitUntil?.(promise);
        promise.finally(() => Review.schedule());
        return promise;
    }

    async function applyCertificate(candidates) {
        try {
            const result = await Form.applyCertificate(candidates || {});
            applyClientView();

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
            console.error("[Cartrack Contracts] Failed to apply the certificate:", error);
            return { ok: false, message: "O documento foi lido, mas ocorreu um erro ao preencher os campos." };
        }
    }

    async function applyDua(candidate, confidence, sourceFile) {
        if (!candidate) return { ok: false, message: "O DUA não tem dados para aplicar." };

        let result;

        try {
            result = Vehicles.applyDua(candidate, confidence, sourceFile);
        } catch (error) {
            console.error("[Cartrack DUA] Failed to apply the data:", error);
            return { ok: false, message: `O DUA foi reconhecido, mas não foi possível aplicar os dados: ${error.message}` };
        }

        try {
            await Form.save();
        } catch (error) {
            console.error("[Cartrack DUA] Failed to save the vehicle:", error);
            return { ok: false, message: "Os dados do DUA foram reconhecidos, mas ocorreu um erro ao guardá-los." };
        }

        if (!result.hasValidPlate) {
            Form.setStatus("DUA importado para revisão. Confirma e corrige a matrícula da viatura.", "warning");

            return {
                ok: false,
                message: `${result.created ? "Viatura provisória criada" : "Viatura provisória atualizada"}. ` +
                    `${result.applied} outro(s) campo(s) preenchido(s). ` +
                    "A matrícula não foi validada. Confirma-a manualmente no DUA."
            };
        }

        Form.setStatus(result.created
            ? "DUA importado. A viatura foi adicionada ao contrato."
            : "DUA importado. Os dados da viatura existente foram atualizados.", "success");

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
                "Confirma os dados antes de gerar o contrato.",
                "success"
            );

            return {
                ok: true,
                message: `Listagem processada: ${list.length} viatura(s) identificada(s). ` +
                    `${created} adicionada(s) e ${updated} atualizada(s).`
            };
        } catch (error) {
            console.error("[Cartrack Vehicle list] Import failed:", error);
            return { ok: false, message: `Não foi possível importar a listagem: ${error.message}` };
        }
    }

    async function applyIban(iban) {
        return await Form.applyIban(String(iban || "").trim())
            ? { ok: true, message: "IBAN identificado, validado e preenchido automaticamente." }
            : { ok: false, message: "O IBAN foi identificado, mas não foi possível preenchê-lo." };
    }

    // Last ID document read (memory only, never saved). Used to fill in the NIF
    // and address when the contract is switched to private.
    let lastIdentity = null;

    // Contract fields an ID document can fill.
    const identityFields = (identity, { withNif }) => [
        withNif ? ["contractNif", identity.nif, "NIF"] : null,
        ["contractStreet", identity.street, "morada"],
        ["contractPostalCode", identity.postalCode, "código postal"],
        ["contractLocality", identity.locality, "localidade"]
    ].filter(Boolean);

    // The client was cleared or replaced: the session documents and the last
    // ID read are the previous client's and must not reach the next contract
    // (package, private mode). Returns a function that puts them back.
    function dropClientSession() {
        const identity = lastIdentity;
        const documents = root.CTDocumentAI?.detach?.() || null;
        lastIdentity = null;

        return () => {
            lastIdentity = lastIdentity || identity;
            root.CTDocumentAI?.reattach?.(documents);
        };
    }

    // Fills empty fields only. Returns the labels that were filled.
    function fillEmpty(fields) {
        return fields.filter(([id, value]) => {
            const field = $(id);
            if (!field || !value || field.value.trim()) return false;
            field.value = String(value).toLocaleUpperCase("pt-PT");
            return true;
        }).map(([, , label]) => label);
    }

    /**
     * CC / residence permit / passport / NIF certificate:
     *  - person client (private templates, or Empresa / Frota in private mode):
     *    client name, NIF and address (empty fields only);
     *  - company: the document is the manager's -> Gerente field; the address
     *    only fills empty fields (no company certificate).
     * In Empresa / Frota auto mode with no NIF yet, a personal NIF on the
     * document turns the contract into a private one.
     * A different name that's already filled is only replaced after confirming.
     */
    async function applyIdentity(identity) {
        const name = String(identity?.name || "").toLocaleUpperCase("pt-PT").trim();
        const hasAddress = Boolean(identity?.street || identity?.postalCode || identity?.locality);
        if (!name && !identity?.nif && !hasAddress) {
            return { ok: false, message: "Documento de identificação lido, mas sem nome legível: preenche-o à mão." };
        }

        const template = Form.getTemplate();
        const fleet = !Services.getTemplate(template).private;
        lastIdentity = identity;

        const docLabel = {
            passport: "Passaporte",
            nif: "Certidão de NIF",
            declaration: "Declaração de compra",
            residence: "Título de Residência"
        }[identity.kind] || "Cartão de Cidadão";

        let isPrivate = Form.isPerson(template);
        const notes = [];

        // Auto, no NIF and no company name yet: the document belongs to a person.
        const nifInput = $("contractNif");
        if (fleet && !isPrivate && Form.getClientType() === "auto" && Services.isPersonalNif(identity.nif) &&
            !nifInput?.value.trim() && !root.CT?.isCompanyName?.($("contractCompany")?.value || "")) {
            isPrivate = true;
            notes.push(`${docLabel} com NIF de pessoa singular: contrato de particular (muda em "Tipo de cliente" se for uma empresa).`);
        }

        // NIF certificate and purchase declaration describe a private holder; on a
        // company contract the holder may be the company itself, so skip them.
        if (!isPrivate && (identity.kind === "nif" || identity.kind === "declaration")) {
            return { ok: true, message: `${docLabel}: dados do titular não aplicados (contrato de empresa).` };
        }

        const fieldId = isPrivate ? "contractCompany" : "contractContact";
        const fieldLabel = isPrivate ? "nome do cliente" : "gerente";
        const input = $(fieldId);
        if (!input) return { ok: false, message: "Campo do nome não encontrado." };

        const current = input.value.trim();

        const simplify = value => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").toUpperCase();

        // The MRZ abbreviates long names ("ANATIARA P DE O QUINT D SILVA"), so it
        // never replaces a full name that's already there.
        const abbreviated = identity.source === "mrz" &&
            name.split(" ").some(word => word.length === 1 && word !== "E");

        if (!name) {
            if (identity.nif || hasAddress) notes.push(`${docLabel}: nome ilegível neste ficheiro.`);
        } else if (abbreviated && current) {
            notes.push(`${docLabel}: o nome lido está abreviado ("${name}"); mantido "${current}".`);
        } else if (abbreviated) {
            input.value = name;
            notes.push(`${docLabel}: ${fieldLabel} preenchido com o nome abreviado da zona de leitura ótica ("${name}"): corrige-o para o nome completo.`);
        } else if (!current || simplify(current) !== simplify(name)) {
            let replace = true;

            // "RICARDO SANTOS" (CRM) inside "RICARDO JOSÉ SILVA SANTOS": same person.
            const docWords = new Set(simplify(name).split(" "));
            const sameperson = current && simplify(current).split(" ").every(word => docWords.has(word));

            if (current && !sameperson) {
                replace = await root.CTDialog.confirm({
                    title: `Substituir o ${fieldLabel}?`,
                    message: `${docLabel}: o nome é "${name}", mas o contrato tem "${current}". Usar o nome do documento?`,
                    confirmLabel: "Usar o do documento"
                });
            }

            if (replace) {
                input.value = name;
                notes.push(`${docLabel}: ${fieldLabel} preenchido (${name}).`);
            } else {
                notes.push(`${docLabel}: mantido o ${fieldLabel} "${current}".`);
            }
        } else if (current !== name && name !== simplify(name)) {
            // Same name, but the document has the accents (the MRZ doesn't).
            input.value = name;
            notes.push(`${docLabel}: ${fieldLabel} acentuado (${name}).`);
        } else {
            notes.push(`${docLabel}: o ${fieldLabel} já coincide com o documento.`);
        }

        // NIF (back of the CC, residence permit, certificate, declaration): private
        // clients only, and only into an empty field.
        if (isPrivate && identity.nif && nifInput) {
            if (!nifInput.value.trim()) {
                nifInput.value = identity.nif;
                notes.push(`NIF ${identity.nif} preenchido (${docLabel}).`);
            } else if (nifInput.value.replace(/\D/g, "") !== identity.nif) {
                notes.push(`Atenção: ${docLabel} tem o NIF ${identity.nif}, diferente do preenchido.`);
            }
        }

        // Address: empty fields only (a company certificate wins if there is one).
        const filled = fillEmpty(identityFields(identity, { withNif: false }));
        if (filled.length) notes.push(`Preenchido (${docLabel}): ${filled.join(", ")}.`);

        applyClientView();
        await Form.save();

        return { ok: true, message: notes.join(" ") + " Confirma os dados." };
    }

    // "Criar contrato a partir desta proposta": applies the proposal's client,
    // term, service and add-ons to an Empresa / Frota contract
    // (see contract-from-proposal.js).
    async function applyProposal(proposal) {
        if (!String(proposal.company || "").trim()) {
            return { ok: false, message: "A proposta não tem nome do cliente." };
        }

        const current = Form.getData();
        const company = String(proposal.company).toLocaleUpperCase("pt-PT");

        if (current.contractCompany && current.contractCompany !== company) {
            const confirmed = await root.CTDialog.confirm({
                title: "Substituir o contrato atual?",
                message: `O contrato tem dados de ${current.contractCompany}. ` +
                    "Os dados atuais (cliente, viaturas, contactos e condições) vão ser apagados " +
                    `e substituídos pelos da proposta de ${company}.`,
                confirmLabel: "Substituir",
                danger: true
            });

            if (!confirmed) return { cancelled: true };

            // Different client: nothing from the previous contract may stay
            // (vehicles, contacts, IBAN, session documents…).
            await Form.clear();
            dropClientSession();
            Object.assign(current, Form.getData());
        }

        const mapped = root.CTContractFromProposal.map(proposal, Conditions.get());

        // Empresa / Frota template (proposal services are the fleet ones).
        const select = $("contractTemplate");
        if (select) select.value = "fleet";

        Object.entries(mapped.fields).forEach(([id, value]) => {
            const input = $(id);
            if (input) input.value = String(value).toLocaleUpperCase("pt-PT");
        });

        const contactFilled = Boolean(!current.contractContact && mapped.contact);
        if (contactFilled) $("contractContact").value = mapped.contact.toLocaleUpperCase("pt-PT");

        Conditions.load(mapped.conditions);

        // Empty cards for the proposal's vehicles if the contract has none yet.
        let created = 0;
        if (!Vehicles.serialize().length && mapped.vehicleCount) {
            Vehicles.load(Array.from({ length: mapped.vehicleCount }, () => ({})));
            created = mapped.vehicleCount;
        }

        applyTemplateView();
        Conditions.refreshPrices();
        Emergency.render();
        await Form.save();
        Review.schedule(0);

        const notes = [
            ...mapped.notes,
            ...(contactFilled ? ["O contacto da proposta entrou como Gerente: confirma-o na Certidão Permanente."] : []),
            ...(created ? [`Criei ${created} cartão(ões) de viatura vazio(s): completa-os com os DUA.`] : [])
        ];

        Form.setStatus(
            `Contrato preparado a partir da proposta de ${company}.` +
            (notes.length ? "\n" + bulletList(notes) : ""),
            notes.length ? "warning" : "success"
        );

        return { ok: true, message: "Contrato preparado a partir da proposta." };
    }

    // View actions

    async function importFromCrm() {
        const button = $("importContractCrm");
        if (!button) return;

        button.disabled = true;
        button.textContent = "A importar dados...";

        try {
            const { id, data } = await root.CTCrm.readActiveLead({ rethrow: true });

            if (!id) {
                Form.setStatus("Abre uma ficha de lead no CRM e tenta novamente.", "warning");
                return;
            }

            if (!data) {
                Form.setStatus("Não foi possível encontrar os dados do cliente no CRM.", "warning");
                return;
            }

            const { filled, different } = await Form.applyCrm(data);
            applyClientView();
            await root.CTStorage.set({ [root.CTStorage.KEYS.CONTRACT_LEAD_ID]: id });

            const lines = [
                filled.length
                    ? `Importado do CRM: ${filled.join(", ")}.`
                    : "Os campos que o CRM tem já estavam preenchidos: nada foi alterado.",
                ...(different.length
                    ? [`Mantive o que já estava no contrato (${different.join(", ")}), diferente do CRM: confirma.`]
                    : [])
            ];

            Form.setStatus(lines.join("\n"), different.length ? "warning" : "success");
            Review.schedule(0);

        } catch (error) {
            console.error("[Cartrack Contracts] CRM import failed:", error);
            Form.setStatus("Erro ao importar dados: " + error.message, "error");

        } finally {
            button.disabled = false;
            button.replaceChildren(root.CTIcons ? root.CTIcons.element("refresh") : "↻", " Importar dados do CRM");
        }
    }

    // No confirmation: the toast offers "Desfazer" instead.
    async function clearContract() {
        const undo = await root.CTStorage.withUndo(() => Form.clear());
        const putBackSession = dropClientSession();

        Form.setStatus("Dados do contrato limpos.", "info");
        root.CTSharing?.hideNext?.("contracts");
        Review.resetAttempted();
        Review.schedule(0);

        root.CTToast.undoable("Dados do contrato limpos.", async () => {
            await undo();
            putBackSession();
            await root.CTContracts.restore();
            Form.setStatus("Dados do contrato repostos.", "success");
        });
    }

    // PDF generation

    const { formatPhone } = root.CTFormat;

    // Splits a PT number into mobile (9…) or landline (2…/3…), formatted.
    function splitPhone(phone) {
        const formatted = formatPhone(phone);
        const digits = formatted.replace(/\D/g, "");

        if (!digits) return { mobile: "", landline: "" };

        return /^[23]\d{8}$/.test(digits)
            ? { mobile: "", landline: formatted }
            : { mobile: formatted, landline: "" };
    }

    // "11,00 €" (euro sign after the value). 0 prints as OFERTA, except for the
    // installation cost (zeroAsOffer: false -> "0,00 €").
    function money(value, { zeroAsOffer = true } = {}) {
        const price = Services.parsePrice(value);
        if (zeroAsOffer && price === 0) return "OFERTA";
        return `${Services.formatPrice(value) || value || "0,00"} €`;
    }

    // Add-on value: "3,00 € / MÊS", "100,00 € INSTALAÇÃO" or "OFERTA".
    function extraAmount(price, billing) {
        const text = money(price);
        if (text === "OFERTA") return text;
        return billing === "instalacao" ? `${text} INSTALAÇÃO` : `${text} / MÊS`;
    }

    // "Serviço Mensal" text: TOTAL monthly per vehicle (service + Vision options
    // + monthly add-ons: DID, tachograph, Trackfuel, other).
    // One value: "13,00 €". Per service: "11,00 € (CN5) / 13,00 € (CTG3 + CAN)".
    // Vision configs with different values: "VER COMENTÁRIOS" (details there).
    function monthlyText(vehicles, serviceIds) {
        const totals = [...new Set(vehicles.map(vehicle => vehicle.monthlyTotal))];
        if (totals.length === 1) return money(totals[0]);

        const perService = serviceIds.map(id => [
            id,
            [...new Set(vehicles.filter(vehicle => vehicle.serviceId === id).map(vehicle => vehicle.monthlyTotal))]
        ]);

        if (perService.some(([, values]) => values.length > 1)) return "VER COMENTÁRIOS";

        return perService
            .map(([id, [total]]) => `${money(total)} (${Services.getService(id).label})`)
            .join(" / ");
    }

    // Manager: first and last name only ("JOÃO MANUEL SILVA" -> "JOÃO SILVA").
    function shortName(fullName) {
        const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
        return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : parts.join(" ");
    }

    // Emergency contact rows: the manager (company) or the client themself
    // (private, "TITULAR") with the client's phone first, then the added contacts.
    function emergencyRows(data, template) {
        const rows = [];
        const isPrivate = Form.isPerson(template);
        const primary = shortName(isPrivate ? data.contractCompany : data.contractContact);

        if (primary) {
            rows.push({
                name: primary,
                relation: isPrivate ? "TITULAR" : "GERENTE",
                phone: formatPhone(data.contractPhone),
                primary: true
            });
        }

        Emergency.filled().forEach(contact => rows.push({ ...contact, phone: formatPhone(contact.phone) }));

        return rows;
    }

    // Active add-ons with their PDF text.
    //   didText / immobilizerText: dedicated PDF fields
    //   others: "Outros" rows (page 1)
    //   vehicleLabels: each vehicle's "Outros" peripherals column
    function extrasValues(extras) {
        const result = {
            did: false, didText: "", immobilizerText: "", others: [], vehicleLabels: [],
            installationTotal: 0, monthlyTotal: 0, equipmentTotal: 0, trackfuelComment: ""
        };

        if (extras.did?.enabled) {
            result.did = true;
            result.didText = extraAmount(extras.did.price, "mensal");
            result.monthlyTotal += Services.parsePrice(extras.did.price) || 0;
        }

        if (extras.tacografo?.enabled) {
            result.others.push({ label: Services.EXTRAS.tacografo.short, value: extraAmount(extras.tacografo.price, "mensal") });
            result.vehicleLabels.push(Services.EXTRAS.tacografo.vehicleLabel);
            result.monthlyTotal += Services.parsePrice(extras.tacografo.price) || 0;
        }

        if (extras.imobilizacao?.enabled) {
            result.immobilizerText = extraAmount(extras.imobilizacao.price, "instalacao");
            result.installationTotal += Services.parsePrice(extras.imobilizacao.price) || 0;
            result.vehicleLabels.push(Services.EXTRAS.imobilizacao.vehicleLabel);
        }

        if (extras.inibicao?.enabled) {
            result.others.push({ label: Services.EXTRAS.inibicao.short, value: extraAmount(extras.inibicao.price, "instalacao") });
            result.installationTotal += Services.parsePrice(extras.inibicao.price) || 0;
            result.vehicleLabels.push(Services.EXTRAS.inibicao.vehicleLabel);
        }

        // Trackfuel: monthly fee on an "Outros" row; per-vehicle equipment in "Custo do Equipamento".
        if (extras.trackfuel?.enabled) {
            const equipment = Services.trackfuelEquipment(extras.trackfuel);
            result.others.push({ label: Services.EXTRAS.trackfuel.short, value: extraAmount(extras.trackfuel.price, "mensal") });
            result.vehicleLabels.push(Services.EXTRAS.trackfuel.vehicleLabel);
            result.monthlyTotal += Services.parsePrice(extras.trackfuel.price) || 0;
            result.equipmentTotal = equipment.total;
            result.trackfuelComment =
                `TRACKFUEL (MONITORIZAÇÃO DA ABERTURA DA TAMPA DO DEPÓSITO): ${extraAmount(extras.trackfuel.price, "mensal")} POR VIATURA. ` +
                "EQUIPAMENTO POR VIATURA: " +
                equipment.parts
                    .map(part => `${part.qty > 1 ? part.qty + " × " : ""}${part.name.toLocaleUpperCase("pt-PT")} ${money(part.unit, { zeroAsOffer: false })}`)
                    .join(" + ") +
                ` = ${money(equipment.total, { zeroAsOffer: false })}.`;
        }

        if (extras.outro?.enabled) {
            const billing = extras.outro.billing === "instalacao" ? "instalacao" : "mensal";
            result.others.push({ label: extras.outro.name, value: extraAmount(extras.outro.price, billing) });
            result.vehicleLabels.push(extras.outro.name);
            if (billing === "instalacao") result.installationTotal += Services.parsePrice(extras.outro.price) || 0;
            else result.monthlyTotal += Services.parsePrice(extras.outro.price) || 0;
        }

        return result;
    }

    // Client values shared by every template (keys used in contract-registry.js).
    async function clientValues(data, template) {
        const profile = await root.CTSettings.getProfile();
        const definition = root.CTContractRegistry.get(template);

        return {
            template,
            // Account manager = signature name (Settings), uppercase.
            accountManager: (profile?.name || "").toLocaleUpperCase("pt-PT"),
            company: data.contractCompany,
            nif: data.contractNif,
            street: data.contractStreet,
            postalCode: data.contractPostalCode,
            locality: data.contractLocality,
            email: data.contractEmail,
            invoiceEmail: data.contractEmail,
            iban: data.contractIban,
            // Contract date stays blank for the client.

            // Person client (private templates or Empresa / Frota in private mode).
            person: Form.isPerson(template),
            emergencyContacts: emergencyRows(data, template),
            // No annex sheets: only the PDF rows fit.
            maxVehicles: definition.vehicles.annexCheckbox ? null : definition.vehicles.rows
        };
    }

    // Private contract values (Carwatch and Mota).
    // Carwatch: each vehicle with its plan (planId) and term (termId).
    async function buildPrivateValues(data, template) {
        const conditions = PrivateConditions.get(template);

        const vehicles = Vehicles.forContract().map(vehicle => {
            if (template !== "carwatch") return vehicle;

            const planId = vehicle.plan || conditions.plan;
            const termId = vehicle.planTerm || conditions.term;

            return {
                ...vehicle,
                planId,
                termId,
                planLabel: Services.CARWATCH_PLANS[planId]?.label || "",
                termLabel: Services.CARWATCH_TERMS[termId]?.label || ""
            };
        });

        return {
            ...await clientValues(data, template),
            // Private templates only have "Telemóvel": use whichever number there is.
            mobile: formatPhone(data.contractPhone),
            landline: "",
            conditions,
            vehicles
        };
    }

    async function buildContractValues(template) {
        const data = Form.getData();

        return Services.getTemplate(template).private
            ? buildPrivateValues(data, template)
            : buildFleetValues(data);
    }

    // Fleet contract values (Contrato Fleet.pdf).
    const price = value => Services.parsePrice(value) || 0;
    const cents = value => Math.round(value * 100) / 100;

    // Vehicle Vision setup: extra cameras and door sensor (Dual Vision AI only;
    // "" on the card = contract default), monthly and installation per vehicle.
    // Monthly and installation include the contract's monthly and installation
    // add-ons respectively.
    function vehicleVision(vehicle, service, conditions, extrasInstallation, extrasMonthly = 0) {
        const vision = conditions.vision;
        const extrasAllowed = Boolean(service.visionExtras);

        const cameras = extrasAllowed
            ? Number(vehicle.visionCameras !== "" ? vehicle.visionCameras : vision.cameras) || 0
            : 0;
        const doorSensor = extrasAllowed &&
            (vehicle.visionDoorSensor ? vehicle.visionDoorSensor === "sim" : Boolean(vision.doorSensor));

        const monthlyTotal = cents(
            price(conditions.prices[service.id]) +
            cameras * price(vision.cameraMonthly) +
            (doorSensor ? price(vision.doorSensorMonthly) : 0) +
            extrasMonthly
        );

        const installationTotal = cents(
            (service.vision ? price(vision.installation) : 0) +
            cameras * price(vision.cameraInstallation) +
            // Dual Vision AI "Outros" (e.g. custom bracket per extra camera).
            (extrasAllowed ? Services.visionOtherCost(vision.other, cameras) : 0) +
            extrasInstallation
        );

        return { cameras, doorSensor, monthlyTotal, installationTotal };
    }

    // "DUAL VISION AI + 2 CÂMARAS EXTRA + SENSOR DE PORTA"
    function configurationLabel(vehicle) {
        return [
            String(vehicle.serviceLabel || "").toLocaleUpperCase("pt-PT"),
            vehicle.cameras ? `${vehicle.cameras} ${vehicle.cameras > 1 ? "CÂMARAS" : "CÂMARA"} EXTRA` : "",
            vehicle.doorSensor ? "SENSOR DE PORTA" : ""
        ].filter(Boolean).join(" + ");
    }

    // "2 CÂMARAS EXTRAS" / "1 CÂMARA EXTRA"
    const extraCamerasLabel = n => `${n} ${n > 1 ? "CÂMARAS EXTRAS" : "CÂMARA EXTRA"}`;

    // Installation line for one Vision setup, for the comments:
    //   all 0,00 €  -> "INSTALAÇÕES: CÂMARA DUAL VISION AI + 2 CÂMARAS EXTRAS: OFERTA"
    //   with prices -> "INSTALAÇÃO DUAL VISION AI: 90,00 € + CÂMARA EXTRA: 50,00 € / CADA"
    function visionInstallationLine(serviceLabel, cameras, vision) {
        const label = String(serviceLabel || "").toLocaleUpperCase("pt-PT");
        const free = price(vision.installation) === 0 && (!cameras || price(vision.cameraInstallation) === 0);

        if (free) {
            return `${cameras ? "INSTALAÇÕES" : "INSTALAÇÃO"}: CÂMARA ${label}` +
                (cameras ? ` + ${extraCamerasLabel(cameras)}` : "") + ": OFERTA";
        }

        return `INSTALAÇÃO ${label}: ${money(vision.installation)}` +
            (cameras ? ` + CÂMARA EXTRA: ${money(vision.cameraInstallation)} / CADA` : "");
    }

    // Contract comments when there are Vision services:
    //  - installation per setup (service + extra cameras), OFERTA at 0,00 €;
    //  - Dual Vision AI "Outros" (description + price, e.g. a custom bracket);
    //  - monthly and installation per setup, only when "Serviço Mensal" or
    //    "Custo da Instalação" say "VER COMENTÁRIOS".
    function visionComments(vehicles, conditions, { detail = false } = {}) {
        const visionVehicles = vehicles.filter(vehicle => Services.isVisionService(vehicle.serviceId));
        if (!visionVehicles.length) return "";

        const vision = conditions.vision;
        const lines = [...new Set(visionVehicles.map(vehicle =>
            visionInstallationLine(vehicle.serviceLabel, vehicle.cameras, vision)))];

        // Dual Vision AI "Outros": only if some vehicle uses it (per camera needs cameras).
        const other = vision.other;
        const otherUsed = other?.enabled && visionVehicles.some(vehicle =>
            Services.allowsVisionExtras(vehicle.serviceId) && (other.per === "vehicle" || vehicle.cameras > 0));

        if (otherUsed) {
            const text = String(other.description || "").trim().toLocaleUpperCase("pt-PT") || "OUTROS";
            const value = String(other.price || "").trim()
                ? `: ${money(other.price)}${price(other.price) === 0 ? "" : other.per === "vehicle" ? " POR VIATURA" : " / CADA"}`
                : "";
            lines.push(text.replace(/[.:]\s*$/, "") + value);
        }

        if (detail) {
            const groups = new Map();
            vehicles.forEach(vehicle => {
                const key = `${vehicle.serviceId}|${vehicle.cameras}|${vehicle.doorSensor}`;
                const group = groups.get(key) || { vehicle, count: 0 };
                group.count++;
                groups.set(key, group);
            });

            [...groups.values()].forEach(({ vehicle, count }) => lines.push(
                `${configurationLabel(vehicle)} (${count} ${count > 1 ? "VIATURAS" : "VIATURA"}): ` +
                `MENSALIDADE ${money(vehicle.monthlyTotal)} · INSTALAÇÃO ${money(vehicle.installationTotal, { zeroAsOffer: false })} POR VIATURA.`
            ));
        }

        return lines.join("\n");
    }

    // "CÂMARA EXTRA" peripheral row: monthly only, one term per camera
    // ("2,00 € / MÊS", "2,00 € + 2,00 € / MÊS"); installation goes to the
    // comments. Vehicles with different camera counts: "2,00 € / MÊS CADA".
    function extraCameraMonthly(vehicles, vision) {
        const counts = [...new Set(vehicles.filter(vehicle => vehicle.cameras).map(vehicle => vehicle.cameras))];
        const each = money(vision.cameraMonthly);

        if (each === "OFERTA") return each;
        if (counts.length !== 1) return `${each} / MÊS CADA`;
        return `${Array(counts[0]).fill(each).join(" + ")} / MÊS`;
    }

    async function buildFleetValues(data) {
        const conditions = Conditions.get();
        const contractVehicles = Vehicles.forContract();
        const serviceOf = vehicle => vehicle.service || conditions.defaultService;

        // Vision takes no peripherals: add-ons only apply to vehicles on another
        // service (none of those, none on the contract).
        const withPeripherals = contractVehicles.length
            ? contractVehicles.some(vehicle => !Services.isVisionService(serviceOf(vehicle)))
            : !Services.isVisionService(conditions.defaultService);
        const extras = extrasValues(withPeripherals ? conditions.extras : {});

        const vehicles = contractVehicles.map(vehicle => {
            const serviceId = serviceOf(vehicle);
            const service = Services.getService(serviceId);
            const type = Services.VEHICLE_TYPES.find(item => item.id === vehicle.tipologia);
            const ownExtras = !service.vision;
            const vision = vehicleVision(
                vehicle, service, conditions,
                ownExtras ? extras.installationTotal : 0,
                ownExtras ? extras.monthlyTotal : 0
            );

            // "Outros" peripherals column: the Vision service and its options, then the
            // add-ons (CTG3 + CAN already has its own CAN column).
            const peripherals = [
                service.vision ? service.label : "",
                vision.cameras ? `${vision.cameras} CÂM. EXTRA` : "",
                vision.doorSensor ? "SENSOR PORTA" : "",
                ...(ownExtras ? extras.vehicleLabels : [])
            ].filter(Boolean).join(" / ");

            return {
                ...vehicle,
                serviceId,
                serviceLabel: service.label,
                can: service.can,
                did: ownExtras && extras.did,
                ...vision,
                peripheralsText: peripherals,
                tipologiaText: vehicle.tipologia === "outros" ? vehicle.tipologiaOutros : "",
                tipologiaLabel: type
                    ? (type.id === "outros" ? vehicle.tipologiaOutros || "OUTROS" : `${type.group} ${type.label}`)
                    : ""
            };
        });

        // Services in catalogue order, only the ones in use.
        const serviceIds = Services.SERVICE_ORDER.filter(id => vehicles.some(v => v.serviceId === id));

        // Installation cost per vehicle; when it differs between vehicles (e.g.
        // Vision with and without extra cameras) the details go into the comments.
        const installations = [...new Set(vehicles.map(vehicle => vehicle.installationTotal))];
        const installation = installations.length > 1
            ? "VER COMENTÁRIOS"
            : money(installations[0] ?? extras.installationTotal, { zeroAsOffer: false });

        // Extra camera on an "Outros" peripherals row.
        const otherExtras = [...extras.others];
        if (vehicles.some(vehicle => vehicle.cameras)) {
            otherExtras.push({
                label: "CÂMARA EXTRA",
                value: extraCameraMonthly(vehicles, conditions.vision)
            });
        }

        const monthly = serviceIds.length ? monthlyText(vehicles, serviceIds) : "";

        return {
            ...await clientValues(data, "fleet"),
            ...splitPhone(data.contractPhone),

            term: conditions.term,
            prices: conditions.prices,
            serviceIds,
            monthly,
            canbus: vehicles.some(vehicle => vehicle.can) ? "OFERTA" : "",

            // Add-ons
            extras: conditions.extras,
            didText: extras.didText,
            immobilizerText: extras.immobilizerText,
            otherExtras,
            // Installation per vehicle: Vision, extra cameras and installation add-ons ("0,00 €" if none).
            installation,
            // Equipment cost per vehicle (Trackfuel); empty means filled in by hand on the PDF.
            equipment: extras.equipmentTotal ? money(extras.equipmentTotal, { zeroAsOffer: false }) : "",
            doorSensorText: vehicles.some(vehicle => vehicle.doorSensor)
                ? extraAmount(conditions.vision.doorSensorMonthly, "mensal")
                : "",

            vision: conditions.vision,
            comments: [visionComments(vehicles, conditions, { detail: monthly === "VER COMENTÁRIOS" || installation === "VER COMENTÁRIOS" }), extras.trackfuelComment].filter(Boolean).join("\n"),

            vehicles
        };
    }

    // Status line summary after generating.
    function generatedMessage(values, result) {
        const annex = result.annexPages ? `, com ${result.annexPages} folha(s) anexa(s).` : ".";

        if (values.template === "carwatch") {
            const plans = [...new Set(values.vehicles.map(v => `${v.planLabel} (${v.termId} meses)`))].join(", ");
            return `Contrato Carwatch preenchido e descarregado: ${result.vehicleCount} viatura(s), ${plans}.` +
                "\nCompleta no PDF a data, o local, as passwords dos contactos e as assinaturas.";
        }

        if (values.template === "mota") {
            return `Contrato Mota preenchido e descarregado: ${result.vehicleCount} mota(s), ` +
                `${Services.motaOptionLabel(values.conditions.option)}.` +
                "\nCompleta no PDF a data, o local e as assinaturas.";
        }

        return `Contrato PDF preenchido e descarregado: ${result.vehicleCount} viatura(s), ` +
            `fidelização de ${values.term} meses, serviço mensal ${values.monthly}${annex}` +
            (values.equipment
                ? "\nCompleta no PDF a modalidade e as assinaturas."
                : "\nCompleta no PDF a modalidade, o custo do equipamento e as assinaturas.");
    }

    const bulletList = items => items.map(item => `• ${item}`).join("\n");

    // "Resumo do contrato" rows: [label, value, { multiline }], i.e. what goes
    // into the main PDF fields.
    function describeContract(values) {
        const template = Services.getTemplate(values.template);
        const noun = template.vehicleNoun.toLocaleLowerCase("pt-PT");
        const count = (values.vehicles || []).length;

        const rows = [
            ["Modelo", template.label],
            [values.person ? "Cliente" : "Empresa", values.company],
            [`${template.vehicleNoun}s`, count ? `${count} ${noun}${count > 1 ? "s" : ""}` + (
                Number.isFinite(values.maxVehicles) ? ` (máx. ${values.maxVehicles})` : ""
            ) : ""]
        ];

        if (template.id === "fleet") {
            rows.push(
                ["Fidelização", values.term ? `${values.term} meses` : ""],
                ["Serviço mensal", values.monthly],
                ["Custo da instalação", values.installation]
            );

            if (values.equipment) rows.push(["Custo do equipamento", `${values.equipment} por viatura`]);

            const extras = [
                values.didText && `DID ${values.didText}`,
                values.immobilizerText && `Imobilização ${values.immobilizerText}`,
                values.doorSensorText && `Sensor de porta ${values.doorSensorText}`,
                ...(values.otherExtras || []).map(extra => `${extra.label} ${extra.value}`)
            ].filter(Boolean);

            if (extras.length) rows.push(["Adicionais", extras.join(" · ")]);
            if (values.comments) rows.push(["Comentários", values.comments, { multiline: true }]);
        }

        if (template.id === "carwatch") {
            const plans = {};
            (values.vehicles || []).forEach(vehicle => {
                const key = `${vehicle.planLabel} · ${vehicle.termId} meses`;
                plans[key] = (plans[key] || 0) + 1;
            });

            rows.push(["Planos", Object.entries(plans).map(([plan, n]) => `${plan} (${n})`).join("\n"), { multiline: true }]);
        }

        if (template.id === "mota") {
            const conditions = values.conditions || {};
            rows.push(
                ["Fidelização e custos", Services.motaOptionLabel(conditions.option)],
                ["Instalação", Services.MOTA_BATTERY[conditions.battery]?.label || ""],
                ["Alertas telefónicos", conditions.alerts === "horario"
                    ? `${conditions.alertStart || "--:--"} às ${conditions.alertEnd || "--:--"}`
                    : "24 horas por dia"]
            );
        }

        rows.push(["IBAN", values.iban]);

        return rows;
    }

    // History (Início): what was generated, with the whole contract form (not the
    // PDF), so it can be opened or generated again later.
    async function recordHistory(values, { editable = false } = {}) {
        if (!root.CTHistory) return;

        try {
            const saved = await root.CTHistory.snapshot("contrato");
            const template = Services.getTemplate(values.template);

            await root.CTHistory.add({
                type: "contrato",
                template: values.template,
                templateLabel: template.label + (editable ? " (PDF editável)" : ""),
                editable,
                client: values.company || "",
                nif: Form.getData().contractNif || "",
                vehicles: (values.vehicles || []).length,
                leadId: saved.leadId,
                state: saved.state
            });
        } catch (error) {
            console.error("[Cartrack Contracts] Could not save to the history:", error);
        }
    }

    const GENERATE_BUTTONS = {
        compressed: "generateContract",
        editable: "generateContractEditable",
        preview: "previewContract",
        package: "packageContract"
    };

    // Final message: on a flattened PDF the blank fields are filled in by hand.
    function generatedStatus(values, result) {
        const message = generatedMessage(values, result);
        return result.editable
            ? message + "\n(PDF editável.)"
            : message.replace("Completa no PDF", "PDF final, não editável: completa no papel");
    }

    /**
     * mode: "compressed" | "editable" -> download right away
     *       "preview"  -> flattened contract in the preview
     *       "package"  -> flattened contract + session documents, in the preview
     */
    async function generateContract(mode = "compressed") {
        const editable = mode === "editable";
        const button = $(GENERATE_BUTTONS[mode]);
        const buttons = Object.values(GENERATE_BUTTONS).map(id => $(id)).filter(Boolean);
        const template = Form.getTemplate();
        const definition = root.CTContractRegistry.get(template);

        if (!button || !definition) return;

        const originalLabel = button.innerHTML;
        buttons.forEach(item => { item.disabled = true; });
        button.textContent = "A verificar dados…";

        // From now on missing fields show as errors (not "Faltam N campos").
        Review.markAttempted();

        try {
            await Form.save();

            const values = await buildContractValues(template);
            const { errors, warnings, issues } = root.CTContractValidation.checkContract(values);

            if (errors.length) {
                // Short message: the full list is one click away in the bar
                // (kept closed so the form stays visible). Jump to the first error.
                await Review.now();

                // Name the button that opens the (closed) list, instead of
                // pointing at a list that isn't showing.
                const listLabel = ($("contractIssuesToggle")?.textContent || "").replace(/\s+/g, " ").trim();
                const where = listLabel ? ` A lista completa abre em "${listLabel}", por cima.` : "";
                Form.setStatus((errors.length === 1
                    ? "Não é possível gerar: falta 1 campo. Saltei para ele."
                    : `Não é possível gerar: faltam ${errors.length} campos. Saltei para o primeiro.`) + where, "error");

                Review.reveal(issues.find(issue => issue.level === "error" && issue.target)?.target);
                return;
            }

            if (warnings.length) {
                const confirmed = await root.CTDialog.confirm({
                    title: "Gerar o contrato com avisos?",
                    message: bulletList(warnings),
                    confirmLabel: "Gerar mesmo assim"
                });

                if (!confirmed) {
                    Form.setStatus("Geração cancelada. Revê os avisos e volta a gerar.", "warning");
                    return;
                }
            }

            button.textContent = "A preencher o contrato…";

            const pdfBytes = await fetchAsset(definition.file);
            const result = await root.CTContractGen.fill(definition, values, pdfBytes, { editable });
            const fileName = definition.downloadName(safeFileName(values.company));

            if (mode === "compressed" || mode === "editable") {
                downloadBlob(new Blob([result.bytes], { type: "application/pdf" }), fileName);
                await recordHistory(values, { editable });
                Form.setStatus(generatedStatus(values, result), "success");
                root.CTSharing?.offerNext?.("contracts");
                return;
            }

            if (mode === "preview") {
                button.textContent = "A abrir…";
                const downloaded = await root.CTContractPreview.show({
                    bytes: result.bytes,
                    fileName,
                    title: "Pré-visualização do contrato",
                    note: "PDF final (não editável). Para o editável, usa \"Mais › Gerar PDF editável\".",
                    downloadLabel: "Descarregar contrato"
                });

                if (downloaded) {
                    await recordHistory(values);
                    root.CTSharing?.offerNext?.("contracts");
                }

                Form.setStatus(downloaded
                    ? generatedStatus(values, result)
                    : "Pré-visualização fechada sem descarregar. Corrige o que for preciso e volta a gerar.",
                downloaded ? "success" : "info");
                return;
            }

            // Client package
            button.textContent = "A juntar documentos…";
            const pack = await root.CTContractPackage.build(result.bytes);

            const notes = [
                pack.included.length
                    ? `Documentos juntos ao contrato (${pack.included.length}): ${pack.included.join(", ")}.`
                    : "Não há documentos na sessão: o pacote tem só o contrato. Adiciona-os em \"Importar documentos do cliente\".",
                ...pack.skipped.map(item => `${item.name}: não incluído (${item.reason}).`)
            ];

            const downloaded = await root.CTContractPreview.show({
                bytes: pack.bytes,
                fileName: fileName.replace(/\.pdf$/i, " + documentos.pdf"),
                title: "Pacote do cliente",
                note: notes.join("\n"),
                downloadLabel: "Descarregar pacote"
            });

            if (downloaded) await recordHistory(values);

            Form.setStatus(downloaded
                ? "Pacote do cliente descarregado (PDF final do contrato + documentos).\n" + notes.join("\n")
                : "Pacote fechado sem descarregar.",
            downloaded ? (pack.skipped.length ? "warning" : "success") : "info");

        } catch (error) {
            console.error("[Cartrack Contracts] Contract generation failed:", error);
            Form.setStatus("Erro ao gerar o contrato: " + error.message, "error");

        } finally {
            buttons.forEach(item => { item.disabled = false; });
            button.innerHTML = originalLabel;
        }
    }

    // Contract template. Elements with data-templates="fleet" / "carwatch mota"
    // only show on those templates. Texts with data-text-<template> or
    // data-text-private change per template; the original is kept in
    // data-text-default.

    function applyTemplateView() {
        const template = Services.getTemplate(Form.getTemplate());
        const panel = $("contractsPanel");
        if (!panel) return;

        panel.querySelectorAll("[data-templates]").forEach(element => {
            element.hidden = !element.dataset.templates.split(/\s+/).includes(template.id);
        });

        applyClientView();
        Vehicles.render();
    }

    // Texts and fields that depend on the client being a person (private
    // templates and Empresa / Frota in private mode): "Dados do cliente",
    // "Nome completo", "Morada", no manager (the person is the TITULAR).
    function applyClientView() {
        const template = Services.getTemplate(Form.getTemplate());
        const panel = $("contractsPanel");
        if (!panel) return;

        const person = Form.isPerson(template.id);
        const key = `text${template.id[0].toUpperCase()}${template.id.slice(1)}`;

        panel.querySelectorAll("[data-text-private], [data-text-carwatch], [data-text-mota]").forEach(element => {
            if (element.dataset.textDefault === undefined) element.dataset.textDefault = element.textContent;

            element.textContent = element.dataset[key]
                ?? (person ? element.dataset.textPrivate : undefined)
                ?? element.dataset.textDefault;
        });

        // Manager: companies only (data-templates already hides it outside Empresa / Frota).
        panel.querySelectorAll("[data-company-only]").forEach(element => {
            if (!element.dataset.templates || element.dataset.templates.split(/\s+/).includes(template.id)) {
                element.hidden = person;
            }
        });

        const hint = $("contractClientTypeHint");
        if (hint) {
            const auto = Form.getClientType() === "auto";
            hint.textContent = auto
                ? (Form.autoClientMode().hint || `${person ? "Particular" : "Empresa"} (${Form.autoClientMode().reason}).`)
                : (person ? "O cliente é o TITULAR: não há gerente." : "");
            hint.hidden = !hint.textContent;
        }

        Emergency.render();
    }

    // Switched to private: the person is the holder. If only "Gerente" was read
    // (e.g. a CC read before picking private), move it to the client name and
    // apply the NIF and address from the last ID document.
    function adoptPersonData() {
        if (!Form.isPerson()) return;

        const company = $("contractCompany");
        const contact = $("contractContact");
        if (company && contact && !company.value.trim() && contact.value.trim()) company.value = contact.value.trim();

        if (lastIdentity) fillEmpty(identityFields(lastIdentity, { withNif: true }));
    }

    // Init

    function init() {
        Vehicles.configure({
            getTemplate: () => Form.getTemplate(),
            getCarwatchDefaults: () => PrivateConditions.get("carwatch"),
            getMaxVehicles: () => {
                const definition = root.CTContractRegistry.get(Form.getTemplate());
                return definition && !definition.vehicles.annexCheckbox ? definition.vehicles.rows : null;
            },
            getDefaultService: () => Conditions.get().defaultService,
            getVisionDefaults: () => Conditions.get().vision,
            getCanRequired: () => Conditions.canRequired(),
            onChange: change => {
                Form.saveInBackground();
                Review.schedule();
                // A vehicle switched service: show that service's price.
                if (change?.serviceChanged) Conditions.refreshPrices();
            }
        });

        Conditions.init({
            getServicesInUse: () => Vehicles.servicesInUse(),
            onChange: change => {
                if (change?.canRequired && Conditions.canRequired()) {
                    // Vehicles with a hand-picked CN5 move to the contract service (with CAN).
                    Vehicles.enforceCanService();
                    Conditions.refreshPrices();
                } else if (change?.defaultServiceChanged || change?.canRequired || change?.visionDefaultsChanged) {
                    // Cards show "Igual ao contrato (<service>)", the available options and,
                    // for Dual Vision AI, the default extra cameras/sensor.
                    Vehicles.render();
                }

                // In auto mode, a Vision service without a company NIF means a private client.
                if (change?.defaultServiceChanged) applyClientView();

                Form.saveInBackground();
                Review.schedule();
            }
        });

        PrivateConditions.init({
            onChange: change => {
                // Cards show "Igual ao contrato (<plan>)".
                if (change?.defaultsChanged) Vehicles.render();
                Form.saveInBackground();
                Review.schedule();
            }
        });

        Emergency.init({
            onChange: () => { Form.saveInBackground(); Review.schedule(); },
            getPrimary: () => {
                const data = Form.getData();
                const template = Form.getTemplate();
                const [primary] = emergencyRows(data, template).filter(row => row.primary);
                return primary || {
                    missing: Form.isPerson(template)
                        ? "Preenche o nome do cliente para aparecer aqui (TITULAR)."
                        : "Preenche o gerente para aparecer aqui (GERENTE)."
                };
            }
        });

        Form.init();

        // The automatic row follows the name, manager and phone; in auto mode the
        // NIF and name also decide whether the client is a company or a person.
        ["contractCompany", "contractNif", "contractContact", "contractPhone"].forEach(id => {
            $(id)?.addEventListener("input", () => applyClientView());
            $(id)?.addEventListener("change", () => applyClientView());
        });

        // Client type (Empresa / Frota): company, private or auto.
        $("contractClientType")?.addEventListener("change", () => {
            adoptPersonData();
            applyClientView();
            Form.saveInBackground();
            Review.schedule();
        });

        Review.init({
            buildValues: () => buildContractValues(Form.getTemplate()),
            check: values => root.CTContractValidation.checkContract(values),
            describe: describeContract
        });

        // Switching to a template with fewer rows than vehicles asks first.
        let previousTemplate = Form.getTemplate();

        $("contractTemplate")?.addEventListener("change", async () => {
            const select = $("contractTemplate");
            const next = Form.getTemplate();
            const definition = root.CTContractRegistry.get(next);
            const max = definition && !definition.vehicles.annexCheckbox ? definition.vehicles.rows : null;
            const count = Vehicles.forContract().length;

            if (Number.isFinite(max) && count > max) {
                const template = Services.getTemplate(next);
                const confirmed = await root.CTDialog.confirm({
                    title: `Mudar para ${template.label}?`,
                    message: `Este modelo só tem ${max} linhas e o contrato tem ${count} viaturas: ` +
                        `${count - max} ficam de fora até as removeres (ou fazes um segundo contrato).`,
                    confirmLabel: "Mudar de modelo"
                });

                if (!confirmed) {
                    select.value = previousTemplate;
                    return;
                }
            }

            previousTemplate = next;
            applyTemplateView();
            Review.schedule(0);
            Form.saveInBackground();
        });

        applyTemplateView();

        $("addContractVehicle")?.addEventListener("click", () => Vehicles.add());
        $("clearContract")?.addEventListener("click", clearContract);
        $("importContractCrm")?.addEventListener("click", importFromCrm);
        $("generateContract")?.addEventListener("click", () => generateContract("compressed"));
        $("generateContractEditable")?.addEventListener("click", () => generateContract("editable"));
        $("previewContract")?.addEventListener("click", () => generateContract("preview"));
        $("packageContract")?.addEventListener("click", () => generateContract("package"));

        on(NAMES.CERTIFICATE_EXTRACTED, event =>
            respond(event, () => applyCertificate(event.detail.candidates)));

        on(NAMES.DUA_EXTRACTED, event =>
            respond(event, () => applyDua(event.detail.vehicle, event.detail.confidence, event.detail.fileName)));

        on(NAMES.VEHICLE_LIST_EXTRACTED, event =>
            respond(event, () => applyVehicleList(event.detail.vehicles || [])));

        on(NAMES.IBAN_EXTRACTED, event =>
            respond(event, () => applyIban(event.detail.iban)));

        on(NAMES.IDENTITY_EXTRACTED, event =>
            respond(event, () => applyIdentity(event.detail.identity || {})));

        on(NAMES.PROPOSAL_TO_CONTRACT, event =>
            respond(event, () => applyProposal(event.detail.proposal || {})));
    }

    root.CTContracts = {
        init,
        // "Gerar de novo" from the history (same path as the button).
        generate: mode => generateContract(mode),
        // Opening another client's contract from the history.
        dropClientSession,
        restore: async () => {
            await Form.restore();
            applyTemplateView();
            Emergency.render();
            Review.resetAttempted();
            Review.schedule(0);
        }
    };

})(globalThis);
