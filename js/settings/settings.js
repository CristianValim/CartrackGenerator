// User signature: first-run setup (name + phone) and editing under Settings.
// Email is derived as first.last@cartrack.com.
// Stored in chrome.storage.local -> userProfile { name, phone, email, configured }

(function (root) {
    "use strict";

    const { $, stripAccents } = root.CTUtils;
    const { KEYS } = root.CTStorage;

    // Signature messages go to the panel status line.
    const setStatus = message => {
        const status = $("status");
        if (status) status.textContent = message;
    };

    // first.last@cartrack.com, accents and symbols stripped.
    function generateEmail(name) {
        const parts = name.trim().split(/\s+/);

        const normalize = value => stripAccents(value)
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "");

        const first = normalize(parts[0]);
        const last = normalize(parts[parts.length - 1]);

        return `${first}.${last}@cartrack.com`;
    }

    const buildProfile = (name, phone) => ({
        name,
        phone,
        email: generateEmail(name),
        configured: true
    });

    const getProfile = () => root.CTStorage.getValue(KEYS.USER_PROFILE);

    // Asks for name and phone; false if the user cancels.
    async function promptProfileSetup() {
        let name = "";
        let phone = "";

        while (!name.trim()) {
            name = prompt("Configuração inicial\n\nIntroduza o seu nome completo:");
            if (name === null) return false;
        }

        while (!phone.trim()) {
            phone = prompt("Introduza o seu número de telemóvel:");
            if (phone === null) return false;
        }

        await root.CTStorage.set({
            [KEYS.USER_PROFILE]: buildProfile(name.trim(), phone.trim())
        });

        return true;
    }

    async function ensureProfile() {
        const profile = await getProfile();
        return profile?.configured ? true : promptProfileSetup();
    }

    async function loadForm() {
        const profile = await getProfile();
        if (!profile) return;

        $("profileName").value = profile.name || "";
        $("profilePhone").value = profile.phone || "";
    }

    async function saveForm() {
        const name = $("profileName").value.trim();
        const phone = $("profilePhone").value.trim();

        if (!name) {
            setStatus("Introduza o nome completo.");
            return false;
        }

        if (!phone) {
            setStatus("Introduza o número de telemóvel.");
            return false;
        }

        await root.CTStorage.set({ [KEYS.USER_PROFILE]: buildProfile(name, phone) });
        setStatus("Assinatura atualizada.");

        return true;
    }

    function init() {
        $("saveProfile")?.addEventListener("click", async () => {
            if (await saveForm()) {
                root.CTNavigation.go("dashboard");
            }
        });

        root.CTNavigation.onEnter("settings", loadForm);
    }

    root.CTSettings = {
        init,
        ensureProfile,
        loadForm,
        getProfile
    };

})(globalThis);
