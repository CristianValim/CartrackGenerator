/* ============================================================
   CARTRACK — CORE / CATÁLOGO PARTILHADO DE PREÇOS

   Preços usados ao mesmo tempo pelas propostas e pelos
   contratos. Mudar um preço aqui muda-o nos dois módulos
   (modelo de proposta Vision e serviços Vision do contrato),
   para a proposta e o contrato nunca deixarem de bater certo.

   Valores sem IVA, no formato "18,00".

   Global exposto: CTCatalog
   ============================================================ */

(function (root) {
    "use strict";

    const VISION = Object.freeze({
        // Instalação de cada viatura com um serviço Vision.
        installation: "90,00",

        services: Object.freeze({
            road: Object.freeze({ name: "Cartrack Road Vision", short: "Road Vision", monthly: "18,00" }),
            dual: Object.freeze({ name: "Cartrack Dual Vision", short: "Dual Vision", monthly: "24,00" }),
            dualai: Object.freeze({ name: "Cartrack Dual Vision AI", short: "Dual Vision AI", monthly: "42,00" })
        }),

        // Só com Dual Vision AI.
        extraCamera: Object.freeze({ monthly: "2,00", installation: "50,00", max: 2 }),
        doorSensor: Object.freeze({ monthly: "1,50" })
    });

    // Trackfuel (controlo de combustível no depósito) — propostas de empresas.
    // Preço por unidade de cada peça; mensalidade fixa por viatura.
    const TRACKFUEL = Object.freeze({
        monthly: "2,00",
        // Máximo de tampas do depósito e de adaptadores Scania por camião.
        maxPerVehicle: 4,
        items: Object.freeze({
            cap: Object.freeze({ name: "Tampa do depósito", unit: "113,00" }),
            receiver: Object.freeze({ name: "Recetor", unit: "54,00" }),
            button: Object.freeze({ name: "Botão de desativação temporária", unit: "31,00" }),
            siren: Object.freeze({ name: "Sirene de segurança (Opcional)", unit: "49,00" }),
            adapter: Object.freeze({ name: "Adaptador de tampa Scania", unit: "49,00" })
        })
    });

    /** "18,00" -> "18,00 €" (formato das propostas Word). */
    const euro = value => `${value} €`;

    root.CTCatalog = Object.freeze({ VISION, TRACKFUEL, euro });

})(globalThis);
