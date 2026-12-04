/*
 * Suggests light/heavy x goods/passengers for a vehicle.
 *  1. DUA data when we have it: EU category (M1, N3…), max mass F.1/F.2
 *     over 3500 kg means heavy (G when F is missing), use J.1/J.2.
 *  2. Brand/model rules below for whatever is still missing.
 * Returns null when unsure and the user picks by hand. Add models to
 * MODEL_RULES / BRAND_RULES to tune it.
 */

(function (root) {
    "use strict";

    const LIGHT_LIMIT_KG = 3500;

    // [brand regex or null, model regex, class, use]. First match wins, so keep
    // the specific ones on top.
    const MODEL_RULES = [
        // Buses and minibuses
        [null, /\b(CITARO|TOURISMO|TRAVEGO|INTOURO|CONECTO|INTEGRO|SPRINTER\s+CITY|IRIZAR|EVADYS|CROSSWAY|URBANWAY|LIONS?\s*(?:CITY|COACH)|B[5-9]R?L?E?|B1[0-3][MR]|9700|9900|7900|8900)\b/, "pesado", "passageiros"],
        [/\b(SETRA|IRIZAR|VDL|SOLARIS|NEOPLAN|TEMSA|OTOKAR|CAETANOBUS|CAETANO|ISUZU\s+BUS)\b/, null, "pesado", "passageiros"],

        // Light commercial (vans, pick-ups)
        [null, /\b(MASTER|TRAFIC|KANGOO|EXPRESS|TRANSIT|TOURNEO\s+CUSTOM|RANGER|DUCATO|DOBLO|FIORINO|SCUDO|TALENTO|PARTNER|BOXER|EXPERT|BERLINGO|JUMPY|JUMPER|NEMO|SPRINTER|VITO|CITAN|CRAFTER|TRANSPORTER|CADDY|AMAROK|DAILY|VIVARO|MOVANO|COMBO|NV\s?200|NV\s?250|NV\s?300|NV\s?400|PRIMASTAR|INTERSTAR|NAVARA|CABSTAR|NT400|HILUX|PROACE|HIACE|DYNA|L200|CANTER|D-?MAX|TGE|DOKKER|TOWNSTAR|ETRANSIT|E-?DELIVER|DELIVER\s?9|MAXUS)\b/, "ligeiro", "mercadorias"],

        // Heavy goods by model
        [null, /\b(ACTROS|AROCS|ATEGO|ANTOS|AXOR|ECONIC|UNIMOG|ZETROS|STRALIS|S-?WAY|X-?WAY|T-?WAY|EUROCARGO|TRAKKER|TECTOR|FH\d*|FMX?\d*|FL\d*|FE\d*|XF\d*|XG\+?|CF\d*|LF\d*|TGX|TGS|TGM|TGL|PREMIUM|MAGNUM|KERAX|MIDLUM)\b/, "pesado", "mercadorias"],

        // Renault Trucks: everything is heavy except the Master (handled above)
        [/\bRENAULT\s+TRUCKS\b/, null, "pesado", "mercadorias"],

        // Scania: R, S, G, P, L + power (R450, S500…) or series
        [/\bSCANIA\b/, null, "pesado", "mercadorias"],
        [/\b(DAF|MAN)\b/, null, "pesado", "mercadorias"]
    ];

    // Passenger car brands, when the model isn't a commercial one.
    const PASSENGER_CAR_BRANDS = /\b(ALFA\s+ROMEO|AUDI|BMW|CUPRA|DACIA|DS|FIAT|FORD|HONDA|HYUNDAI|JAGUAR|JEEP|KIA|LAND\s+ROVER|LEXUS|MAZDA|MERCEDES(?:-BENZ)?|MINI|MITSUBISHI|NISSAN|OPEL|PEUGEOT|PORSCHE|RENAULT|SEAT|SKODA|SMART|SUBARU|SUZUKI|TESLA|TOYOTA|VOLKSWAGEN|VW|VOLVO|CITRO[EË]N|BYD|MG|POLESTAR)\b/;

    const typeId = (vehicleClass, use) =>
        vehicleClass && use ? `${vehicleClass}-${use === "passageiros" ? "pass" : "merc"}` : null;

    function fromModel(marca, modelo) {
        const brand = String(marca || "").toUpperCase();
        const model = String(modelo || "").toUpperCase();
        const both = `${brand} ${model}`;

        for (const [brandRule, modelRule, vehicleClass, use] of MODEL_RULES) {
            if (brandRule && !brandRule.test(brand)) continue;
            if (modelRule && !modelRule.test(model) && !(brandRule === null && modelRule.test(both))) continue;

            return { vehicleClass, use };
        }

        if (brand && PASSENGER_CAR_BRANDS.test(brand)) {
            return { vehicleClass: "ligeiro", use: "passageiros" };
        }

        return {};
    }

    function fromDua(hints) {
        if (!hints) return {};

        const byCategory = {
            M1: ["ligeiro", "passageiros"], M2: ["pesado", "passageiros"], M3: ["pesado", "passageiros"],
            N1: ["ligeiro", "mercadorias"], N2: ["pesado", "mercadorias"], N3: ["pesado", "mercadorias"]
        }[hints.category];

        if (byCategory) return { vehicleClass: byCategory[0], use: byCategory[1] };

        let vehicleClass = null;

        if (Number.isFinite(hints.maxMass) && hints.maxMass > 0) {
            vehicleClass = hints.maxMass > LIGHT_LIMIT_KG ? "pesado" : "ligeiro";
        } else if (Number.isFinite(hints.runningMass) && hints.runningMass > LIGHT_LIMIT_KG) {
            vehicleClass = "pesado";
        }

        return { vehicleClass, use: hints.use || null };
    }

    // Returns { tipologia: "pesado-merc" | …, source: "dua" | "modelo" | "dua+modelo" }
    // or null.
    function classify({ marca: make, modelo: modelName, typeHints } = {}) {
        const dua = fromDua(typeHints);
        const model = fromModel(make, modelName);

        const vehicleClass = dua.vehicleClass || model.vehicleClass;
        const use = dua.use || model.use;

        const typeKey = typeId(vehicleClass, use);
        if (!typeKey) return null;

        const usedDua = Boolean(dua.vehicleClass || dua.use);
        const usedModel = Boolean((!dua.vehicleClass && model.vehicleClass) || (!dua.use && model.use));

        return {
            tipologia: typeKey,
            source: usedDua && usedModel ? "dua+modelo" : usedDua ? "dua" : "modelo"
        };
    }

    root.CTVehicleClassifier = { classify, fromModel, fromDua };

})(globalThis);
