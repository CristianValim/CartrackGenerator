/*
 * Opens a WhatsApp chat with the message filled in.
 *   "app" (default): whatsapp://send?phone=…&text=… on the desktop app.
 *                    Chrome asks "Abrir WhatsApp?" the first time.
 *   "web":           web.whatsapp.com/send?…, reusing an open WhatsApp tab.
 * The user presses send and drags the attachment in; we only download it.
 */

(function (root) {
    "use strict";

    const WA_ORIGIN = "https://web.whatsapp.com/";

    /**
     * Digits only (no "+", "00", spaces, brackets); 9 digits get 351 prepended.
     * Returns { phone, valid, landline }.
     */
    function normalizePhone(value) {
        let digits = String(value || "").replace(/\D/g, "");

        if (digits.startsWith("00")) digits = digits.slice(2);
        if (digits.length === 9) digits = "351" + digits;

        const portuguese = digits.startsWith("351") && digits.length === 12;
        const valid = portuguese || (digits.length >= 10 && digits.length <= 15 && !digits.startsWith("351"));

        return {
            phone: digits,
            valid,
            // PT numbers not starting with 9 are landlines (usually no WhatsApp).
            landline: portuguese && !digits.startsWith("3519")
        };
    }

    const query = (phone, text) => `phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}`;

    const appUrl = (phone, text) => `whatsapp://send?${query(phone, text)}`;
    const webUrl = (phone, text) => `${WA_ORIGIN}send?${query(phone, text)}`;

    // Must run right after the click: Chrome only opens external apps on a
    // user gesture. Doesn't touch any tab.
    function openApp(phone, text) {
        const link = document.createElement("a");
        link.href = appUrl(phone, text);
        link.rel = "noopener";
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    // Opens (or reuses) the WhatsApp Web tab with the chat and text.
    async function openWeb(phone, text) {
        const url = webUrl(phone, text);
        let tabs = [];

        try {
            tabs = await chrome.tabs.query({ url: WA_ORIGIN + "*" });
        } catch (error) {
            console.warn("[Cartrack] Could not look for a WhatsApp Web tab:", error);
        }

        const existing = tabs[0];

        if (existing) {
            await chrome.tabs.update(existing.id, { url, active: true });
            await chrome.windows.update(existing.windowId, { focused: true });
            return { reused: true };
        }

        await chrome.tabs.create({ url });
        return { reused: false };
    }

    async function open(phone, text, mode = "app") {
        if (mode === "web") return openWeb(phone, text);
        openApp(phone, text);
        return { app: true };
    }

    root.CTShareWhatsApp = { normalizePhone, appUrl, webUrl, open };

})(globalThis);
