// Prices used by both proposals and contracts (Vision proposal template and
// Vision contract services), so the two can't drift apart.
// Values without VAT, formatted like "18,00".

(function (root) {
    "use strict";

    const VISION = Object.freeze({
        // Installation per vehicle with a Vision service.
        installation: "90,00",

        services: Object.freeze({
            road: Object.freeze({ name: "Cartrack Road Vision", short: "Road Vision", monthly: "18,00" }),
            dual: Object.freeze({ name: "Cartrack Dual Vision", short: "Dual Vision", monthly: "24,00" }),
            dualai: Object.freeze({ name: "Cartrack Dual Vision AI", short: "Dual Vision AI", monthly: "42,00" })
        }),

        // Dual Vision AI only.
        extraCamera: Object.freeze({ monthly: "2,00", installation: "50,00", max: 2 }),
        doorSensor: Object.freeze({ monthly: "1,50" })
    });

    // Trackfuel (fuel tank monitoring), company proposals. Unit price per part,
    // fixed monthly fee per vehicle.
    const TRACKFUEL = Object.freeze({
        monthly: "2,00",
        // Max tank caps and Scania adapters per truck.
        maxPerVehicle: 4,
        items: Object.freeze({
            cap: Object.freeze({ name: "Tampa do depósito", unit: "113,00" }),
            receiver: Object.freeze({ name: "Recetor", unit: "54,00" }),
            button: Object.freeze({ name: "Botão de desativação temporária", unit: "31,00" }),
            siren: Object.freeze({ name: "Sirene de segurança (Opcional)", unit: "49,00" }),
            adapter: Object.freeze({ name: "Adaptador de tampa Scania", unit: "49,00" })
        })
    });

    // Cartrack figures in the "A Cartrack é uma empresa líder…" paragraph of
    // every Word proposal. The generator writes them into the document, so the
    // three templates can't drift apart: change them here only.
    const COMPANY_STATS = Object.freeze({
        countries: "24",
        vehiclesWorld: "2.100.000",
        vehiclesPortugal: "90.000",
        clientsPortugal: "12.000"
    });

    // "18,00" -> "18,00 €" (Word proposals)
    const euro = value => `${value} €`;

    root.CTCatalog = Object.freeze({ VISION, TRACKFUEL, COMPANY_STATS, euro });

})(globalThis);
