/* ============================================================
   CARTRACK — DOCUMENTOS / CLASSIFICAÇÃO AUTOMÁTICA

   Identifica o tipo de documento a partir do texto extraído e
   do nome do ficheiro. Função pura (sem DOM).

   Tipos: "iban" | "certificate" | "identity" | "vehicle-list" | "dua" | "unknown"
   A ordem das verificações é relevante (IBAN primeiro).

   Global exposto: CTDocumentClassifier
   ============================================================ */

(function (root) {
    "use strict";

    const KINDS = Object.freeze({
        IBAN: "iban",
        CERTIFICATE: "certificate",
        IDENTITY: "identity",
        VEHICLE_LIST: "vehicle-list",
        DUA: "dua",
        UNKNOWN: "unknown"
    });

    function classify(text, fileName = "") {
        const source = `${fileName}\n${text}`
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase();

        // 1. Comprovativo de IBAN
        if (/\bIBAN\b|international bank account number|numero de identificacao bancaria|PT\s?\d{2}(?:[\s.-]?\d{4}){5}[\s.-]?\d{3}/i.test(source)) {
            return KINDS.IBAN;
        }

        // 2. Certidão Permanente
        if (/certidao permanente|codigo de acesso|registo comercial|conservatoria|\bnipc\b|\bfirma\s*:/i.test(source)) {
            return KINDS.CERTIFICATE;
        }

        // 3. Cartão de Cidadão / Passaporte (depois da Certidão, que pode citar um CC).
        // O verso do CC não diz "Cartão de Cidadão" de forma legível: reconhece-se
        // pela filiação + NIF/utente, ou pela linha do nome da MRZ ("APELIDO<<NOME<<").
        const mrzNameLine = /^[a-z]{2,}(?:<[a-z]{2,})*<<[a-z]{2,}(?:<[a-z]{2,})*<*\s*$/m.test(source.replace(/[ \t]+/g, ""));
        const ccBack = /filia[cg]ao|parents/.test(source) && /identificacao fiscal|tax id|utente|health id|seguranca social/.test(source);

        if (/cartao de cidadao|citizen card|carte de citoyen|passaporte|passport|autorizacao de residencia|titulo de residencia|cartao de residencia|residence permit|residence card|titre de sejour|^i<?[a-z]?<?prt|^p<[a-z]{3}/m.test(source) ||
            (/apelido|surname/.test(source) && /given name|nome\(s\)|nomes? propri/.test(source)) ||
            mrzNameLine || ccBack ||
            // Certidão de NIF das Finanças (clientes sem documento português).
            (/autoridade tributaria|servico de financas|finance service|portaldasfinancas/.test(source) &&
             /\bnif\b|contribuinte|tax identification/.test(source))) {
            return KINDS.IDENTITY;
        }

        // 4. Listagem de viaturas: cabeçalho com marca, matrícula, ano, modelo e cor.
        const plateCount = (source.match(
            /(?:\b\d{2}[\s-]*[a-z]{2}[\s-]*\d{2}\b|\b[a-z]{2}[\s-]*\d{2}[\s-]*[a-z]{2}\b)/gi
        ) || []).length;

        const header = source.split(/\r?\n/).find(line =>
            /\bmarca\b/i.test(line) &&
            /\bmatricula\b|\bregisto\b/i.test(line) &&
            /\bano\b/i.test(line) &&
            /\bmodelo\b|\bdesignacao\b/i.test(line)
        );

        if (header && plateCount >= 1 && /\bcor\b/i.test(header)) {
            return KINDS.VEHICLE_LIST;
        }

        // 5. DUA (título ou códigos de campo)
        if (/documento unico automovel|certificado de matr|registration certificate|certificat d.immatriculation|data da primeira matricula|designacao comercial|\bd\.\s*1\b|\bd\.\s*3\b/i.test(source)) {
            return KINDS.DUA;
        }

        // Frente do cartão novo (Certificado de Matrícula): códigos C.1.1, C.1.2, C.1.3…
        const ownerCodes = (source.match(/(?:^|\s)[c€]\.?\s?[13]\.?\s?[1-3]\b/gm) || []).length;
        if (ownerCodes >= 2 || /o titular e o proprietario/.test(source)) {
            return KINDS.DUA;
        }

        // DUA sem título: vários indícios dos campos do documento.
        const duaFieldCount = [
            /matricula/i,
            /marca/i,
            /modelo|designacao comercial/i,
            /cor/i,
            /primeira matricula/i
        ].filter(regex => regex.test(source)).length;

        return duaFieldCount >= 3 ? KINDS.DUA : KINDS.UNKNOWN;
    }

    root.CTDocumentClassifier = { KINDS, classify };

})(globalThis);
