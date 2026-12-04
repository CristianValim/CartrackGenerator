/*
 * Turns a proposal state (CTProposalForm.currentState()) into Empresa /
 * Frota contract data:
 *  - client name, NIF and contact (the contact only becomes the manager if
 *    that field is empty);
 *  - term;
 *  - default service and its monthly price, from the table rows (CN5,
 *    CTG3 + CAN, Road Vision, Dual Vision, Dual Vision AI);
 *  - Vision extra camera and door sensor;
 *  - add-ons: tachograph, Driver ID, remote immobilisation, start
 *    inhibition, Trackfuel (caps, siren, adapters);
 *  - number of vehicles (empty cards if there are none yet).
 * No DOM here, contracts.js applies the result. notes holds things the user
 * should double-check (e.g. several Vision services, the first was used).
 */

(function (root) {
    "use strict";

    const Services = root.CTContractServices;

    // Proposal service rows (accent and whitespace tolerant).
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

    // "9,00 €" -> "9,00"; "OFERTA" -> "0,00"; anything else -> ""
    function priceOf(value) {
        const text = String(value || "").trim();
        if (/oferta/i.test(text)) return "0,00";
        return Services.formatPrice(text.replace(/[^\d,.\s]/g, ""));
    }

    // Contract service + monthly price from the proposal rows.
    function serviceFrom(proposal, services, notes) {
        const visionLines = [
            ["dualvisionai", find(services, LINES.dualVisionAi)],
            ["dualvision", find(services, LINES.dualVision)],
            ["roadvision", find(services, LINES.roadVision)]
        ].filter(([, line]) => line);

        if (visionLines.length) {
            // A proposal can list several Vision options; take the first one.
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

        // Location only (no CAN-BUS row; the old "CN5" template): CN5.
        if (proposal.template === "cn5" || !find(services, LINES.can)) {
            return { id: "cn5", price: priceOf(find(services, LINES.base)?.monthly) };
        }

        // With the CAN-BUS row: CTG3 + CAN.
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
     * proposal:   proposal state
     * conditions: current contract conditions (CTContractConditions.get())
     * Returns { fields, conditions, vehicleCount, notes }:
     *   fields       { inputId: value } for the client section
     *   conditions   new conditions for CTContractConditions.load
     *   vehicleCount number of vehicles in the proposal, or 0
     */
    function map(proposal, conditions) {
        const services = proposal.services || [];
        const notes = [];

        const next = JSON.parse(JSON.stringify(conditions));

        if (Services.TERMS.includes(String(proposal.term))) next.term = String(proposal.term);

        const service = serviceFrom(proposal, services, notes);
        next.defaultService = service.id;
        if (service.price) next.prices[service.id] = service.price;

        // Vision: extra camera and door sensor (Dual Vision AI only).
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

        // Add-ons
        const tacho = find(services, LINES.tacho);
        if (tacho) next.extras.tacografo = { enabled: true, price: priceOf(tacho.monthly) || Services.EXTRAS.tacografo.price };

        const driverId = find(services, LINES.driverId);
        if (driverId) next.extras.did = { enabled: true, price: priceOf(driverId.monthly) || Services.EXTRAS.did.price };

        const immobilizer = find(services, LINES.immobilizer);
        if (immobilizer) {
            next.extras.imobilizacao = { enabled: true, price: priceOf(immobilizer.unit) || Services.EXTRAS.imobilizacao.price };
        }

        // Start inhibition needs DID, so turn that on too.
        const inhibit = find(services, LINES.starterInhibit);
        if (inhibit) {
            next.extras.inibicao = { enabled: true, price: priceOf(inhibit.unit) || Services.EXTRAS.inibicao.price };
            if (!next.extras.did?.enabled) next.extras.did = { enabled: true, price: Services.EXTRAS.did.price };
        }

        // Trackfuel: the proposal's "Trackfuel – …" rows (caps, siren, Scania adapters).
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

        // Vision takes no peripherals, so no add-ons.
        if (Services.isVisionService(next.defaultService)) {
            Object.values(next.extras).forEach(extra => { extra.enabled = false; });
        }

        // DID, tachograph and Trackfuel need CTG3 + CAN.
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
