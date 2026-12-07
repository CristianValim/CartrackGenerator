/*
 * Single entry point to chrome.storage.local.
 *
 * Keys are the same as in older versions so saved data keeps loading
 * without a migration:
 *   proposals: company, nif, contact, date, vehicleCount, template, greeting,
 *              clientType, term, servicesByTpl, services (v1.2), leadId
 *              (full list in js/proposals/proposal-store.js)
 *   contracts: contractData { contract*, vehicles[] }, contractLeadId
 *   settings:  userProfile { name, phone, email, configured }
 *   history:   history [ { id, type, template, templateLabel, client, nif,
 *              vehicles, leadId, createdAt, state } ] (2.17.0, newest first,
 *              at most 100; js/history/history.js)
 *   sharing:   shareTemplates { overrides, custom },
 *              shareSettings { whatsappSignature, whatsappMode }
 *              (shareFixedDocs is from old versions and gets removed on start)
 */

(function (root) {
    "use strict";

    const KEYS = Object.freeze({
        USER_PROFILE: "userProfile",
        CONTRACT_DATA: "contractData",
        CONTRACT_LEAD_ID: "contractLeadId",
        PROPOSAL_LEAD_ID: "leadId",
        SHARE_TEMPLATES: "shareTemplates",
        SHARE_SETTINGS: "shareSettings",
        SHARE_FIXED_DOCS: "shareFixedDocs",
        HISTORY: "history"
    });

    const area = () => chrome.storage.local;

    root.CTStorage = {
        KEYS,

        get: keys => area().get(keys),

        set: values => area().set(values),

        remove: keys => area().remove(keys),

        // Runs change() and returns a function that puts back every key it
        // changed, added or removed (used by the "Desfazer" toasts).
        async withUndo(change) {
            const before = await area().get(null);
            await change();
            const after = await area().get(null);

            const restoreValues = {};
            const added = [];
            new Set([...Object.keys(before), ...Object.keys(after)]).forEach(key => {
                if (JSON.stringify(before[key]) === JSON.stringify(after[key])) return;
                if (key in before) restoreValues[key] = before[key];
                else added.push(key);
            });

            return async () => {
                if (added.length) await area().remove(added);
                if (Object.keys(restoreValues).length) await area().set(restoreValues);
            };
        },

        async getValue(key, fallback = undefined) {
            const result = await area().get(key);
            return result[key] ?? fallback;
        },

        onChanged: listener => chrome.storage.onChanged.addListener(listener)
    };

})(globalThis);
