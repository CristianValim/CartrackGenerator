/* ============================================================
   CARTRACK — CONTRATOS / CONTRATO A PARTIR DE UMA PROPOSTA

   Converte o estado de uma proposta (CTProposalForm.currentState())
   nos dados de um contrato Empresa / Frota:
   - cliente: nome, NIF e contacto (o contacto só entra como gerente
     se o campo Gerente estiver vazio);
   - fidelização;
   - serviço por defeito e o seu preço mensal, a partir das linhas
     da tabela (CN5, CTG3 + CAN, Road Vision, Dual Vision, Dual
     Vision AI);
   - Vision: câmara extra e sensor de porta;
   - adicionais: Tacógrafo, DID (Driver ID), Imobilização remota,
     Inibição de arranque e Trackfuel (tampas, sirene, adaptadores);
   - quantidade de viaturas (cartões vazios, se ainda não houver).

   Funções puras (sem DOM): quem aplica é contracts.js.
   notes: avisos para o utilizador confirmar (ex.: a proposta tem
   vários serviços Vision e foi escolhido o primeiro).

   Depende de: CTContractServices
   Global exposto: CTContractFromProposal
   ============================================================ */

(function (root) {
    "use strict";

    const Services = root.CTContractServices;

    // Linhas da tabela de serviços da proposta (tolerante a acentos e espaços).
    const LINES = {
        dualVisionAi: /dual\s*vision\s*a\.?i\b/i,
        dualVision: /dual\s*vision(?!\s*a\.?i\b)/i,
        roadVision: /road\s*vision/i,
        extraCamera: /c[âa]mara(s)?\s*extra/i,
        doorSensor: /sensor\s*(de\s*)?porta/i,
        unified: /(sistema|servi[çc]o)\s*base\s*\+\s*liga[çc][ãa]o\s*can/i,
        base: /sistema\s*base|servi[çc]o\s*base/i,
        can: /can[\s-]?bus/i,
        tacho: /tac[óo]grafo/i,
        driverId: /driver\s*id/i,
        immobilizer: /imobiliza[çc][ãa]o/i,
        starterInhibit: /inibi[çc][ãa]o\s*(de\s*)?arranque/i,
        trackfuel: /trackfuel/i
    };

    const find = (services, re) => services.find(line => re.test(line.description || ""));

    /** "9,00 €" -> "9,00"; "OFERTA" -> "0,00"; inválido -> "". */
    function priceOf(value) {
        const text = String(value || "").trim();
        if (/oferta/i.test(text)) return "0,00";
        return Services.formatPrice(text.replace(/[^\d,.\s]/g, ""));
    }

    /** Serviço do contrato e preço mensal, a partir das linhas da proposta. */
    function serviceFrom(proposal, services, notes) {
        const visionLines = [
            ["dualvisionai", find(services, LINES.dualVisionAi)],
            ["dualvision", find(services, LINES.dualVision)],
            ["roadvision", find(services, LINES.roadVision)]
        ].filter(([, line]) => line);

        if (visionLines.length) {
            // A proposta pode listar vários Vision como alternativas: usa a primeira da tabela.
            visionLines.sort((a, b) => services.indexOf(a[1]) - services.indexOf(b[1]));
            const [id, line] = visionLines[0];

            if (visionLines.length > 1) {
                notes.push(
                    `A proposta tem ${visionLines.length} serviços Vision; escolhi ${Services.getService(id).label}. ` +
                    "Confirma o serviço por defeito."
                );
            }

            return { id, price: priceOf(line.monthly) };
        }

        // Só localização (sem a linha Ligação CAN-BUS; antigo modelo "CN5"): CN5.
        if (proposal.template === "cn5" || !find(services, LINES.can)) {
            return { id: "cn5", price: priceOf(find(services, LINES.base)?.monthly) };
        }

        // Com a Ligação CAN-BUS: CTG3 + CAN.
        const unified = find(services, LINES.unified);
        if (unified) return { id: "ctg3can", price: priceOf(unified.monthly) };

        const base = Services.parsePrice(priceOf(find(services, LINES.base)?.monthly));
        const can = Services.parsePrice(priceOf(find(services, LINES.can)?.monthly));

        return {
            id: "ctg3can",
            price: Number.isFinite(base) ? Services.formatPrice(base + (Number.isFinite(can) ? can : 0)) : ""
        };
    }

    /**
     * proposal:   estado da proposta;
     * conditions: condições atuais do contrato (CTContractConditions.get()).
     *
     * Devolve { fields, conditions, vehicleCount, notes }:
     *   fields     — { idDoInput: valor } dos dados do cliente;
     *   conditions — novas condições (para CTContractConditions.load);
     *   vehicleCount — viaturas da proposta (número ou 0).
     */
    function map(proposal, conditions) {
        const services = proposal.services || [];
        const notes = [];

        const next = JSON.parse(JSON.stringify(conditions));

        if (Services.TERMS.includes(String(proposal.term))) next.term = String(proposal.term);

        const service = serviceFrom(proposal, services, notes);
        next.defaultService = service.id;
        if (service.price) next.prices[service.id] = service.price;

        // Vision: câmara extra e sensor de porta (só Dual Vision AI).
        if (Services.allowsVisionExtras(service.id)) {
            const camera = find(services, LINES.extraCamera);
            const sensor = find(services, LINES.doorSensor);

            if (camera) {
                next.vision.cameras = next.vision.cameras === "0" ? "1" : next.vision.cameras;
                if (priceOf(camera.monthly)) next.vision.cameraMonthly = priceOf(camera.monthly);
                if (priceOf(camera.unit)) next.vision.cameraInstallation = priceOf(camera.unit);
                notes.push("A proposta tem Câmara Extra: confirma o número de câmaras por viatura (máx. 2).");
            }

            if (sensor) {
                next.vision.doorSensor = true;
                if (priceOf(sensor.monthly)) next.vision.doorSensorMonthly = priceOf(sensor.monthly);
            }
        }

        if (Services.isVisionService(service.id)) {
            const line = find(services, LINES.dualVisionAi) || find(services, LINES.dualVision) || find(services, LINES.roadVision);
            if (priceOf(line?.unit)) next.vision.installation = priceOf(line.unit);
        }

        // Adicionais
        const tacho = find(services, LINES.tacho);
        if (tacho) next.extras.tacografo = { enabled: true, price: priceOf(tacho.monthly) || Services.EXTRAS.tacografo.price };

        const driverId = find(services, LINES.driverId);
        if (driverId) next.extras.did = { enabled: true, price: priceOf(driverId.monthly) || Services.EXTRAS.did.price };

        const immobilizer = find(services, LINES.immobilizer);
        if (immobilizer) {
            next.extras.imobilizacao = { enabled: true, price: priceOf(immobilizer.unit) || Services.EXTRAS.imobilizacao.price };
        }

        // Inibição de arranque (requer DID: ativa-o também).
        const inhibit = find(services, LINES.starterInhibit);
        if (inhibit) {
            next.extras.inibicao = { enabled: true, price: priceOf(inhibit.unit) || Services.EXTRAS.inibicao.price };
            if (!next.extras.did?.enabled) next.extras.did = { enabled: true, price: Services.EXTRAS.did.price };
        }

        // Trackfuel: linhas "Trackfuel – …" da proposta (tampas, sirene, adaptadores Scania).
        const trackfuelLines = services.filter(line => LINES.trackfuel.test(line.description || ""));
        if (trackfuelLines.length) {
            const quantityOf = re => trackfuelLines
                .filter(line => re.test(line.description))
                .reduce((sum, line) => sum + (Number.parseInt((/\((\d+)\s*unidades?\)/i.exec(line.description) || [])[1], 10) || 1), 0);

            next.extras.trackfuel = {
                enabled: true,
                price: priceOf(trackfuelLines.find(line => priceOf(line.monthly))?.monthly) || Services.EXTRAS.trackfuel.price,
                caps: String(Math.min(Services.TRACKFUEL_MAX.caps, Math.max(1, quantityOf(/tampa\s*do\s*dep/i)))),
                siren: trackfuelLines.some(line => /sirene/i.test(line.description)),
                adapters: String(Math.min(Services.TRACKFUEL_MAX.adapters, quantityOf(/adaptador/i)))
            };
        }

        // O Vision não admite periféricos: sem serviços adicionais.
        if (Services.isVisionService(next.defaultService)) {
            Object.values(next.extras).forEach(extra => { extra.enabled = false; });
        }

        // DID, Tacógrafo e Trackfuel exigem CTG3 + CAN.
        if (Services.canRequiredBy(next.extras).length && !Services.getService(next.defaultService).can) {
            notes.push(`${Services.getService(next.defaultService).label} não tem CAN: os adicionais da proposta (DID, Tacógrafo, Trackfuel) exigem CTG3 + CAN.`);
        }

        const fields = {
            contractCompany: proposal.company || "",
            contractNif: proposal.nif || ""
        };

        const vehicleCount = Math.max(0, Math.min(200, parseInt(proposal.vehicleCount, 10) || 0));

        return { fields, contact: proposal.contact || "", conditions: next, vehicleCount, notes };
    }

    root.CTContractFromProposal = { map, priceOf };

})(globalThis);
