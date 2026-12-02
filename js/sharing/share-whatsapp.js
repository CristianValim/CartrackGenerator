/* ============================================================
   CARTRACK — ENVIO / WHATSAPP (APLICAÇÃO OU WHATSAPP WEB)

   - "app" (por defeito): abre o WhatsApp instalado no computador
     com whatsapp://send?phone=…&text=… . Na primeira vez o Chrome
     pergunta "Abrir WhatsApp?" (pode marcar-se "Permitir sempre").
   - "web": abre https://web.whatsapp.com/send?… e reutiliza o
     separador do WhatsApp Web se já existir.

   Em ambos o utilizador carrega em enviar e arrasta o anexo
   (a extensão só descarrega o documento).

   Depende de: nada (chrome.tabs / chrome.windows)
   Global exposto: CTShareWhatsApp
   ============================================================ */

(function (root) {
    "use strict";

    const WA_ORIGIN = "https://web.whatsapp.com/";

    /**
     * Normaliza o número: só dígitos, sem "+", "00", espaços ou
     * parênteses; com 9 dígitos acrescenta o indicativo 351.
     * Devolve { phone, valid, landline }.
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
            // Números portugueses que não começam por 9 são fixos (sem WhatsApp, normalmente).
            landline: portuguese && !digits.startsWith("3519")
        };
    }

    const query = (phone, text) => `phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}`;

    const appUrl = (phone, text) => `whatsapp://send?${query(phone, text)}`;
    const webUrl = (phone, text) => `${WA_ORIGIN}send?${query(phone, text)}`;

    /**
     * Abre o WhatsApp instalado. Tem de ser chamado logo a seguir ao
     * clique do utilizador (o Chrome só abre aplicações externas com
     * um gesto do utilizador). Não mexe em nenhum separador.
     */
    function openApp(phone, text) {
        const link = document.createElement("a");
        link.href = appUrl(phone, text);
        link.rel = "noopener";
        link.hidden = true;
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    /** Abre (ou reutiliza) o separador do WhatsApp Web com a conversa e o texto. */
    async function openWeb(phone, text) {
        const url = webUrl(phone, text);
        let tabs = [];

        try {
            tabs = await chrome.tabs.query({ url: WA_ORIGIN + "*" });
        } catch (error) {
            console.warn("[Cartrack] Não foi possível procurar o WhatsApp Web:", error);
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

    /** mode: "app" | "web". */
    async function open(phone, text, mode = "app") {
        if (mode === "web") return openWeb(phone, text);
        openApp(phone, text);
        return { app: true };
    }

    root.CTShareWhatsApp = { normalizePhone, appUrl, webUrl, open };

})(globalThis);
