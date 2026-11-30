/* ============================================================
   CARTRACK — CONTRATOS / CATÁLOGO DO CONTRATO

   Dados de negócio do contrato de Gestão de Frotas:
   - serviços disponíveis por viatura e preço mensal base;
   - serviços adicionais (DID, Tacógrafo, Imobilização, Outro);
   - períodos de fidelização;
   - tipologias de viatura (colunas Ligeiro/Pesado/Outros do anexo).

   Para acrescentar um serviço ou alterar um preço base, é aqui.

   Global exposto: CTContractServices
   ============================================================ */

(function (root) {
    "use strict";

    // can: true -> assinala a coluna CAN da viatura e escreve OFERTA em "Canbus".
    const SERVICES = {
        cn5: { id: "cn5", label: "CN5", price: "9,00", can: false },
        ctg3can: { id: "ctg3can", label: "CTG3 + CAN", price: "11,00", can: true }
    };

    const SERVICE_ORDER = ["cn5", "ctg3can"];
    const DEFAULT_SERVICE = "cn5";

    /*
     * Serviços adicionais do contrato (aplicam-se a todas as viaturas).
     * billing: "mensal"     -> valor mensal por viatura
     *          "instalacao" -> custo de instalação por viatura, sem mensalidade
     *          "escolha"    -> o utilizador escolhe mensal ou instalação (Outro)
     * requiresCan: o adicional só é possível com CTG3 + CAN.
     * vehicleLabel: texto na coluna "Outros" dos periféricos de cada viatura.
     * Um valor de 0,00 é escrito no contrato como OFERTA.
     */
    const EXTRAS = {
        did: { id: "did", label: "DID — Identificação de condutor", short: "DID", billing: "mensal", price: "0,00", requiresCan: true },
        tacografo: { id: "tacografo", label: "Tacógrafo", short: "TACÓGRAFO", vehicleLabel: "TACÓGRAFO", billing: "mensal", price: "3,00", requiresCan: true },
        imobilizacao: { id: "imobilizacao", label: "Imobilização remota", short: "IMOB. REMOTA", vehicleLabel: "IMOB. REMOTA", billing: "instalacao", price: "100,00", requiresCan: false },
        outro: { id: "outro", label: "Outro", short: "", billing: "escolha", price: "", requiresCan: true }
    };

    const EXTRA_ORDER = ["did", "tacografo", "imobilizacao", "outro"];

    /** Estado inicial dos adicionais (todos desligados, preços base). */
    const defaultExtras = () => ({
        did: { enabled: false, price: EXTRAS.did.price },
        tacografo: { enabled: false, price: EXTRAS.tacografo.price },
        imobilizacao: { enabled: false, price: EXTRAS.imobilizacao.price },
        outro: { enabled: false, name: "", price: "", billing: "mensal" }
    });

    /** Adicionais ativos que exigem CTG3 + CAN (para avisos e bloqueios). */
    const canRequiredBy = extras =>
        EXTRA_ORDER.filter(id => EXTRAS[id].requiresCan && extras?.[id]?.enabled);

    /** Primeiro serviço com CAN (para onde se muda automaticamente). */
    const canService = () => SERVICE_ORDER.find(id => SERVICES[id].can);

    const TERMS = ["24", "36"];
    const DEFAULT_TERM = "36";

    // Tipologias (a chave é usada no registo do PDF para escolher a caixa).
    const VEHICLE_TYPES = [
        { id: "ligeiro-merc", group: "Ligeiro", label: "Mercadorias" },
        { id: "ligeiro-pass", group: "Ligeiro", label: "Passageiros" },
        { id: "pesado-merc", group: "Pesado", label: "Mercadorias" },
        { id: "pesado-pass", group: "Pesado", label: "Passageiros" },
        { id: "outros", group: "Outros", label: "Outros" }
    ];

    const getService = id => SERVICES[id] || SERVICES[DEFAULT_SERVICE];
    const isService = id => Boolean(SERVICES[id]);
    const isVehicleType = id => VEHICLE_TYPES.some(type => type.id === id);

    /** "11" / "11.5" / "11,50 €" -> 11.5 (ou NaN). */
    function parsePrice(value) {
        const text = String(value ?? "").replace(/[€\s]/g, "");
        if (!text) return NaN;

        // 1.234,56 -> 1234.56 ; 11,5 -> 11.5 ; 11.5 -> 11.5
        const normalized = text.includes(",")
            ? text.replace(/\./g, "").replace(",", ".")
            : text;

        return /^\d+(?:\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
    }

    /** 11.5 -> "11,50" (ou "" se inválido). */
    function formatPrice(value) {
        const number = typeof value === "number" ? value : parsePrice(value);
        if (!Number.isFinite(number)) return "";

        let [int, dec] = number.toFixed(2).split(".");
        int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

        return `${int},${dec}`;
    }

    /** Preços base de todos os serviços. */
    const basePrices = () =>
        Object.fromEntries(SERVICE_ORDER.map(id => [id, SERVICES[id].price]));

    root.CTContractServices = {
        SERVICES,
        SERVICE_ORDER,
        DEFAULT_SERVICE,
        TERMS,
        DEFAULT_TERM,
        VEHICLE_TYPES,
        getService,
        isService,
        isVehicleType,
        parsePrice,
        formatPrice,
        basePrices,
        EXTRAS,
        EXTRA_ORDER,
        defaultExtras,
        canRequiredBy,
        canService
    };

})(globalThis);
