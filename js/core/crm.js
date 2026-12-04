// Reads the lead page open in the active tab (crm-pt.karooooo.com).
// Used by proposals and contracts; each picks the fields it needs.

(function (root) {
    "use strict";

    const { sleep } = root.CTUtils;

    // Lead id from a CRM URL, or null.
    function leadIdOf(url) {
        const match = (url || "").match(
            /^https:\/\/crm-pt\.karooooo\.com\/lead\/([0-9a-f-]{36})/i
        );

        return match ? match[1] : null;
    }

    async function activeTab() {
        const [tab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true
        });

        return tab;
    }

    // pageReader() is injected into the CRM page with
    // chrome.scripting.executeScript, so it must be self-contained.
    function pageReader() {
        const clean = value => {
            value = (value || "").trim();
            return value === "-" ? "" : value;
        };

        // Field content by data-testid.
        const field = id => clean(
            document.querySelector(
                `[data-testid="${id}"] [data-testid="field-info"]`
            )?.innerText
        );

        const companyInput =
            document.querySelector('input[readonly][font-weight="bold"][font-size="25"]') ||
            document.querySelector('input[readonly][font-weight="bold"]');

        // Value next to a given icon.
        function getValueFromIcon(iconSelector, regex) {
            const icons = document.querySelectorAll(iconSelector);

            for (const icon of icons) {
                let parent = icon;

                // Walk up the tree until the matching text shows up.
                for (let i = 0; i < 12 && parent; i++) {
                    const text = clean(parent.innerText || parent.textContent);
                    const match = text.match(regex);

                    if (match) {
                        return match[1] || match[0];
                    }

                    parent = parent.parentElement;
                }
            }

            return "";
        }

        // Normalise to 999 999 999.
        function normalizePhone(value) {
            let digits = (value || "").replace(/\D/g, "");

            if (digits.startsWith("351") && digits.length === 12) {
                digits = digits.slice(3);
            }

            if (digits.length === 9) {
                return digits.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
            }

            // Anything else is kept as is.
            return value.trim();
        }

        const email = getValueFromIcon(
            'svg[data-icon="envelope"]',
            /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/
        );

        const phone = getValueFromIcon(
            'svg[data-icon="phone-flip"]',
            /(?:Mobile|Telefone|Phone)?\s*[|:]?\s*(\+?[\d\s().-]{9,})/i
        );

        const vehicleCount = parseInt(field("market_potential"), 10);

        return {
            company: clean(companyInput?.value),
            nif: field("registration_number"),
            contact: clean(document.querySelector('[data-testid="contact-name"]')?.innerText),
            email: clean(email),
            phone: phone ? normalizePhone(phone) : "",
            vehicleCount: Number.isFinite(vehicleCount) && vehicleCount > 0
                ? String(vehicleCount)
                : ""
        };
    }

    /**
     * Reads the lead in the active tab. Returns { id, data }:
     *   id   null when the tab isn't a lead page
     *   data null when the page doesn't show the company name yet
     * retries: the CRM page loads asynchronously, so try again a few times.
     * rethrow: throw injection errors instead of treating them as "no data".
     */
    async function readActiveLead({ retries = 0, retryDelay = 700, rethrow = false } = {}) {
        const tab = await activeTab();
        const id = leadIdOf(tab?.url);

        if (!id) return { id: null, data: null };

        let data = null;

        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                [{ result: data }] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: pageReader
                });
            } catch (error) {
                if (rethrow) throw error;
                console.error("[Cartrack CRM] Failed to read the lead:", error);
                data = null;
            }

            if (data?.company) break;

            if (attempt < retries) await sleep(retryDelay);
        }

        return { id, data: data?.company ? data : null };
    }

    // Active lead id without injecting anything.
    async function activeLeadId() {
        const tab = await activeTab();
        return leadIdOf(tab?.url);
    }

    // Runs the callback when the user switches tab or page.
    function onTabChange(callback) {
        chrome.tabs.onActivated.addListener(callback);

        chrome.tabs.onUpdated.addListener((tabId, info) => {
            if (info.url || info.status === "complete") callback();
        });
    }

    root.CTCrm = {
        leadIdOf,
        readActiveLead,
        activeLeadId,
        onTabChange
    };

})(globalThis);
