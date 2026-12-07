// User signature: first-run setup card (name + phone) and editing under
// Settings. Email is derived as first.last@cartrack.com.
// Stored in chrome.storage.local -> userProfile { name, phone, email, configured }

(function (root) {
    "use strict";

    const { $, stripAccents, showStatus } = root.CTUtils;
    const { KEYS } = root.CTStorage;

    // Signature messages have their own status line inside the signature
    // panel (the main #status sits in the Proposals bar, hidden here).
    const setStatus = (message, state = "info") => showStatus($("profileStatus"), message, state);

    function clearStatus() {
        const status = $("profileStatus");
        if (!status) return;
        status.textContent = "";
        delete status.dataset.state;
    }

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

    // First-run setup: resolves once the signature is saved. Until then the
    // panel shows only the signature card (no tabs, no templates).
    let finishSetup = null;
    const inSetup = () => typeof finishSetup === "function";

    function setSetupMode(on) {
        document.body.classList.toggle("is-setup", on);
        $("profileIntro").hidden = !on;
        $("profileHeading").textContent = on ? "Configuração inicial" : "Editar assinatura";

        const save = $("saveProfile");
        save.textContent = on ? "Guardar e começar" : "Guardar assinatura";
        save.classList.toggle("secondary", !on);
    }

    function startSetup() {
        return new Promise(resolve => {
            finishSetup = resolve;
            setSetupMode(true);
            root.CTNavigation.go("settings");
            $("shareTemplatesEditor").hidden = true;
            $("profileName").focus();
        });
    }

    async function ensureProfile() {
        const profile = await getProfile();
        return profile?.configured ? true : startSetup();
    }

    // Shows the email the signature will use while the name is typed.
    function updateEmailHint() {
        const hint = $("profileEmailHint");
        if (!hint) return;
        const name = $("profileName").value.trim();
        hint.textContent = name ? "Email na assinatura: " + generateEmail(name) : "";
    }

    function markInvalid(id, invalid) {
        const field = $(id);
        if (invalid) field.setAttribute("aria-invalid", "true");
        else field.removeAttribute("aria-invalid");
    }

    async function loadForm() {
        const profile = await getProfile();
        if (!profile) return;

        $("profileName").value = profile.name || "";
        $("profilePhone").value = profile.phone || "";
        updateEmailHint();
    }

    async function saveForm() {
        const name = $("profileName").value.trim();
        const phone = $("profilePhone").value.trim();

        markInvalid("profileName", !name);
        markInvalid("profilePhone", !phone);

        if (!name) {
            setStatus("Preenche o nome completo.", "error");
            $("profileName").focus();
            return false;
        }

        if (!phone) {
            setStatus("Preenche o número de telemóvel.", "error");
            $("profilePhone").focus();
            return false;
        }

        await root.CTStorage.set({ [KEYS.USER_PROFILE]: buildProfile(name, phone) });
        return true;
    }

    async function onSave() {
        if (!(await saveForm())) return;

        if (inSetup()) {
            const done = finishSetup;
            finishSetup = null;
            setSetupMode(false);
            clearStatus();
            root.CTNavigation.go("dashboard");
            root.CTToast?.show({ message: "Assinatura guardada. Já podes começar.", duration: 5000 });
            done(true);
            return;
        }

        setStatus("Assinatura guardada.", "success");
    }

    function init() {
        $("saveProfile")?.addEventListener("click", onSave);

        // Enter in either field saves (it's a two-field form).
        ["profileName", "profilePhone"].forEach(id => {
            $(id)?.addEventListener("keydown", event => {
                if (event.key !== "Enter" || event.ctrlKey || event.metaKey) return;
                event.preventDefault();
                onSave();
            });
            $(id)?.addEventListener("input", () => {
                markInvalid(id, false);
                if (id === "profileName") updateEmailHint();
                if ($("profileStatus")?.dataset.state === "success") clearStatus();
            });
        });

        root.CTNavigation.onEnter("settings", () => {
            if (inSetup()) {
                // Setup shows the signature card alone.
                $("shareTemplatesEditor").hidden = true;
                return;
            }
            clearStatus();
            loadForm();
        });
    }

    root.CTSettings = {
        init,
        ensureProfile,
        loadForm,
        getProfile
    };

})(globalThis);
