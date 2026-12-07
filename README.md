# Cartrack Document Workspace

Chrome extension (Manifest V3, side panel) for preparing Cartrack proposals and contracts. It reads client documents locally (OCR included), fills the Word proposal templates and the PDF contract forms, and pre-fills emails in MiCRM and messages in WhatsApp Web.

Everything runs in the browser. No backend and no CDN: the libraries and OCR language data ship with the extension. The UI is in European Portuguese.

## Loading the extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Click the toolbar icon to open the side panel.

After you change the code, click reload on the extension card and reopen the panel.

## Permissions

| Permission | Used for |
|---|---|
| `sidePanel` | main UI (`sidepanel.html`) |
| `storage` | form state, settings, message templates |
| `downloads` | saving the generated `.docx` / `.pdf` |
| `scripting` + host `crm-pt.karooooo.com` | reading the lead page and filling the MiCRM email form |
| host `web.whatsapp.com` | opening a chat with the message filled in |

The CSP allows `wasm-unsafe-eval` for the Tesseract core. Nothing is sent anywhere on its own: the extension fills forms and the user reviews them and sends.

## Layout

```text
manifest.json, background.js   MV3 manifest; the service worker only opens the side panel
sidepanel.html                 main UI (all views, scripts loaded in order)
preview.html                   proposal preview page
assets/css/                    style, components, sharing, preview, theme-dark
templates/proposals/           template.docx, template-vision.docx, template-vision-tvde.docx
templates/contracts/           Contrato Fleet.pdf, Contrato Carwatch.pdf, Contrato Mota.pdf
lib/                           third-party code, do not edit
js/core/                       shared utilities, storage, events, navigation, startup
js/proposals/                  proposal form, pricing rules, DOCX generation
js/documents/                  file reading, OCR, document classification and parsers
js/contracts/                  contract form, vehicles, conditions, PDF filling
js/sharing/                    MiCRM email and WhatsApp messages
js/history/                    history of generated proposals and contracts (Início)
js/dashboard/, js/settings/    home view, user profile, message variable chips
```

Third-party libraries in `lib/`:

- **PDF.js** (`pdf.mjs`, `pdf.worker.mjs`, `standard_fonts/`), loaded on demand with `import()`
- **pdf-lib**, for filling AcroForm fields and adding annex pages
- **JSZip**, for reading and writing DOCX
- **Tesseract.js** with the `por` and `eng` traineddata, workers and WASM cores under `lib/tesseract/`

## Code conventions

- **Classic scripts, no bundler.** Each file is an IIFE that registers one global (`CTUtils`, `CTDuaParser`, …). The only ES module is PDF.js.
- **Load order** is set in `sidepanel.html`: `lib` → `core` → `proposals` → `documents` → `contracts` → `sharing` → `history` → `dashboard`/`settings` → `core/app.js`. A file may only use globals loaded before it.
- **Nothing starts by itself.** Modules only register. `app.js` calls each `init()` in order and restores saved state.
- **One-way dependencies.** `core` depends on nothing. `documents` doesn't know about `contracts`: it emits events (`core/events.js`) and `contracts` listens, applies the data and reports back through `event.detail.waitUntil`.
- **Pure functions where possible.** Parsers, `document-classifier.js`, `proposal-rules.js`, `contract-validation.js`, `formatters.js` and `validators.js` don't touch the DOM and can be tested on their own.
- **`CT` namespace.** `proposal-pricing`, `proposal-greeting`, `proposal-templates` and `proposal-rules` add to one `CT` object, shared by the panel, the preview page and the DOCX generator.
- Code and comments are in English. User-facing text and the stored data keys (`marca`, `modelo`, `matricula`, `tipologia`, …) stay in Portuguese.

## Globals

| Folder | Globals |
|---|---|
| `core` | `CTTheme`, `CTCatalog`, `CTToast`, `CTUtils`, `CTFormat`, `CTValidators`, `CTEvents`, `CTStorage`, `CTDialog`, `CTCrm`, `CTIcons`, `CTUI`, `CTNavigation` |
| `proposals` | `CT`, `CTStore`, `CTDoc`, `CTProposalServices`, `CTProposalForm`, `CTProposals` |
| `documents` | `CTOcr`, `CTDocumentReader`, `CTDuaOcr`, `CTDocumentClassifier`, `CTCertificateParser`, `CTDuaParser`, `CTVehicleListParser`, `CTIbanParser`, `CTIdentityParser`, `CTDocumentList`, `CTDocumentAI` |
| `contracts` | `CTContractServices`, `CTContractValidation`, `CTContractConditions`, `CTContractPrivateConditions`, `CTContractEmergency`, `CTVehicleClassifier`, `CTContractVehicles`, `CTContractForm`, `CTContractRegistry`, `CTContractGen`, `CTContractFromProposal`, `CTContractReview`, `CTContracts` |
| `sharing` | `CTShareTemplates`, `CTShareStore`, `CTShareCrm`, `CTShareWhatsApp`, `CTSharing` |
| other | `CTHistory`, `CTDashboard`, `CTSettings`, `CTTokenChips` |

## Document pipeline

`CTDocumentAI` runs each dropped file through read → classify → parse → emit.

1. **Read** (`document-reader.js`)
   - TXT: decoded as is.
   - DOCX: the text of `word/document.xml`.
   - PDF: PDF.js text layer. Pages with fewer than 8 characters are rendered at up to 3200 px and OCR'd. At most 40 pages.
   - Images: OCR.
   - Files over 25 MB are rejected.
2. **OCR** (`document-ocr.js`)
   - Tesseract `por+eng` worker, greyscale + contrast pre-processing.
   - Returns the text, the overall confidence and per-word confidence. `confidenceOf()` maps a parsed value back to its words.
3. **DUA PDFs** (`dua-ocr.js`): fields are also read from fixed crop regions (`DUA_REGIONS`), which is more reliable than full-page OCR.
4. **Classify** (`document-classifier.js`): certificate (Certidão Permanente), DUA, vehicle list, IBAN proof, identity document (CC, passport, residence permit, tax certificate).
5. **Parse**

   | Parser | Extracts |
   |---|---|
   | `certificate-parser.js` | company name, NIF, registered address, managers |
   | `dua-parser.js` | plate (A), date (B), make (D.1), model (D.3), colour (R), type hints for the classifier |
   | `vehicle-list-parser.js` | tables with make / plate / year / model / colour columns in any order |
   | `iban-parser.js` | Portuguese IBAN with MOD-97 check; rebuilds `PT50` + NIB when only the NIB is legible |
   | `identity-parser.js` | name (visual zone or MRZ), NIF, address and postal code |

6. **Second pass.** If a scanned IBAN proof gives no valid IBAN, or an identity document shows a NIF label but no NIF, `CTDocumentReader.reread()` runs OCR again with `RETRY_VARIANTS`. These are different resolutions, filters (contrast, fixed threshold, stroke thickening) and page segmentation modes. Missing fields are merged in.
7. **Emit** (`core/events.js`)

   | Event | Payload |
   |---|---|
   | `ct:document-extracted` | certificate `candidates` |
   | `ct:dua-extracted` | `vehicle` { matricula, marca, modelo, ano, cor }, `confidence` |
   | `ct:vehicle-list-extracted` | `vehicles[]` |
   | `ct:iban-extracted` | validated `iban` |
   | `ct:identity-extracted` | `identity` { kind, name, surname, givenNames, nif, street, postalCode, locality } |
   | `ct:proposal-to-contract` | proposal state; replies `{ ok, message }` or `{ cancelled }` |

## Proposals

- **Templates and defaults.** `proposal-templates.js` holds the templates, default services and preset prices. Vision prices are in `core/catalog.js`, shared with the contracts.
- **Rules.** `proposal-rules.js` covers the cover page, required fields, validation and service ordering.
- **Generation.** `proposal-generator.js` opens the DOCX with JSZip and fills the cover, the service tables and the signature directly in the XML, then zips it again.
- **Preview.** `preview.html` renders the same state without generating a file.

## Contracts

- **Templates.** There are three AcroForm templates:
  - **Fleet** for companies, with annex pages when there are more vehicles than table rows;
  - **Carwatch** for private cars, up to 5 vehicles;
  - **Mota** for motorcycles, up to 3.
- **Building the values.** `buildContractValues()` in `contracts.js` builds a flat values object from the form, the vehicles, the conditions and the emergency contacts.
- **Field mapping.** `contract-registry.js` maps PDF field names to those values. Each template has `textFields`, plus optional `formTexts(values)`, `formChecks(values)` and per-vehicle checkboxes. Fields that aren't mapped keep their template value and stay editable.
- **Filling.** `contract-generator.js` fills the PDF with pdf-lib. The output is either flattened or left as an editable form.
- **Checks before generating.** `checkContract()` in `contract-validation.js` returns blocking errors and warnings, each linked to the section that needs attention. Low OCR confidence (below 75%) on a plate or model also raises a warning.
- **Vehicle type.** `vehicle-classifier.js` suggests light or heavy, and goods or passengers. It uses DUA data first (EU category, maximum mass, use) and falls back to make and model rules.

## Sharing

- **MiCRM email.** `share-crm.js` runs in the CRM tab (`world: "MAIN"`) and fills the email form there.
- **WhatsApp.** `share-whatsapp.js` normalises the phone number and opens WhatsApp Web or the desktop app.
- **Message templates.** The built-ins are defined in code. User changes are stored as overrides.

## Storage (`chrome.storage.local`)

| Key | Content |
|---|---|
| `company`, `nif`, `contact`, `date`, `vehicleCount`, `template`, `greeting`, `clientType`, `term`, `servicesByTpl`, `leadId` | proposal state (`services`, the old v1.2 format, is still read) |
| `contractData` | client fields, `contractIban`, `conditions`, `emergencyContacts[]`, `vehicles[]` |
| `contractLeadId` | last lead imported into the contract |
| `userProfile` | `{ name, phone, email, configured }` |
| `shareTemplates` | `{ overrides, custom }` |
| `shareSettings` | `{ whatsappSignature, whatsappMode }` |
| `shareFixedDocs` | fixed attachments for the send dialog |
| `history` | (2.17.0) last 100 generated documents, newest first: `{ id, type: "proposta"|"contrato", template, templateLabel, editable, client, nif, vehicles, leadId, createdAt, state }`. `state` is the whole form as saved (proposal keys / `{ contractData }`); the generated file is not kept. |

Changes to a stored shape must migrate the old data when it is read. Don't rename keys.

## Testing

There is no build step and no test runner. Parsers and rules are pure functions, so you can test them in a plain HTML page that loads `js/core/*` and the parser under test, or from the side panel's DevTools console:

```js
CTIbanParser.extract("IBAN PT50 0036 0082 9910 0060 7875 9");
CTDuaParser.parse(text);
CTDocumentClassifier.classify(text);
```

To debug the panel, right-click it and choose **Inspect**. OCR and PDF.js need the extension origin (`chrome.runtime.getURL`), so test file reading inside the loaded extension.

## Known limitations

- **Unfilled contract fields.** The contract PDF doesn't fill the rental mode, equipment cost or other peripherals; edit them in the PDF.
- **IBANs.** Only Portuguese IBANs (25 characters, valid check digits) are filled in automatically.
- **Document list.** It is kept in memory only. File contents are never stored.
- **Private-client vehicles.** Carwatch and Mota have no annex pages, so they are limited to the rows in the PDF.
- **Addresses.** They are only read from documents that print them; the CC has none. Identity data from photos depends on image quality, so always check the name and NIF.
