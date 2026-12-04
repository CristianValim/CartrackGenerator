// Events between modules where one produces data and another consumes it
// (documents -> contracts, proposals -> contracts), so there are no import
// cycles. Event names are unchanged from older versions.

(function (root) {
    "use strict";

    const NAMES = Object.freeze({
        // detail: { fileName, kind, method, ..., candidates }
        CERTIFICATE_EXTRACTED: "ct:document-extracted",

        // detail: { fileName, ..., vehicle: {matricula, marca, modelo, ano, cor}, confidence }
        DUA_EXTRACTED: "ct:dua-extracted",

        // detail: { fileName, ..., vehicles: [...] }
        VEHICLE_LIST_EXTRACTED: "ct:vehicle-list-extracted",

        // detail: { fileName, ..., iban }
        IBAN_EXTRACTED: "ct:iban-extracted",

        // detail: { fileName, ..., identity: { kind: "cc"|"passport", name, surname, givenNames, nif } }
        IDENTITY_EXTRACTED: "ct:identity-extracted",

        // detail: { proposal: CTProposalForm.currentState() }
        // Contracts replies { ok, message } or { cancelled: true }.
        PROPOSAL_TO_CONTRACT: "ct:proposal-to-contract"
    });

    /**
     * Dispatches the event and waits for the listeners.
     *
     * Async listeners register their promise with event.detail.waitUntil().
     * Resolves with the values of those promises ({ ok: false, message } for a
     * rejected one), so the caller knows when the data was applied and can show
     * an accurate summary.
     */
    async function emit(name, detail = {}) {
        const pending = [];

        root.dispatchEvent(new CustomEvent(name, {
            detail: { ...detail, waitUntil: promise => pending.push(promise) }
        }));

        const settled = await Promise.allSettled(pending);

        return settled.map(result => result.status === "fulfilled"
            ? result.value
            : { ok: false, message: result.reason?.message || String(result.reason) });
    }

    function on(name, handler) {
        root.addEventListener(name, handler);
    }

    root.CTEvents = { NAMES, emit, on };

})(globalThis);
