# CARTRACK DOCUMENT WORKSPACE — v2.16.1

Extensão Chrome (Manifest V3, painel lateral) para gerar propostas comerciais em Word e preparar contratos a partir de documentos do cliente. Todo o processamento é local: os documentos não são enviados para serviços externos.

---

## Instalação e atualização

1. Extrai o ZIP para uma pasta.
2. No Chrome, abre `chrome://extensions` e ativa o **Modo de programador**.
3. Clica em **Carregar expandida** e seleciona a pasta extraída (a que contém o `manifest.json`).
4. Para atualizar: **substitui a pasta inteira** pela nova e clica em **Recarregar** na extensão.
   Na v2.1.0 os ficheiros mudaram de sítio, por isso não copies os novos ficheiros por cima dos antigos.

Os dados já guardados (propostas, contrato, assinatura) são mantidos: as chaves do `chrome.storage.local` não mudaram.

## Utilização

- **Início**: atalhos para uma nova proposta ou um novo contrato.
- **Propostas**: escolhe o modelo, importa os dados do CRM (ou preenche-os à mão), ajusta os serviços e gera o Word. A pré-visualização abre num separador e atualiza-se sozinha enquanto editas.
  - **Linhas fixas**: Instalação, Lembretes e Formação da Plataforma aparecem sempre, com os mesmos valores. No painel aparecem numa linha compacta só informativa (marcada "Fixo"; não se editam nem removem), mantendo a numeração.
  - **Serviços adicionais** (menu "Adicionar serviço adicional", só com o nome de cada serviço): a proposta começa com o serviço base de localização. Uma proposta só de localização com a Ligação CAN-BUS fica com as duas linhas separadas (Sistema Base 9,00 € + Ligação CAN-BUS 2,00 €). Ao adicionar um serviço extra que requer CAN-BUS (todos, exceto a Inibição de arranque e a Imobilização remota), as duas linhas passam a uma só: **"Serviço Base + Ligação CAN-BUS – Localização + Controlo de Combustível"** a 11,00 €.
  - **Trackfuel** (monitorização da abertura da tampa do depósito, contra roubos de combustível): no mesmo menu. Acrescenta à tabela uma linha por peça: tampa do depósito (113,00 €), recetor (54,00 €), botão de desativação temporária (31,00 €), sirene de segurança (49,00 €, opcional) e adaptador de tampa Scania (49,00 €). Apaga as linhas que não interessam. No Word, a coluna da subscrição mensal destas linhas aparece unida, com 2,00 € para todo o Trackfuel. Para camiões com 2 depósitos, acrescenta a quantidade na descrição (ex.: "(2 unidades)"). O Word ganha a secção **Funcionalidades TrackFuel**; o ponto da sirene só entra se a linha da sirene estiver na tabela. Os preços estão em `js/core/catalog.js`.
  - Cada linha de serviço é um cartão (descrição; preços com etiqueta; ▲ ▼ ×). Remover uma linha mostra **"Desfazer"** durante alguns segundos.
  - Ao gerar, aparecem **todos** os problemas de uma vez; os campos em falta ficam assinalados a vermelho e o painel leva ao primeiro.
  - A data aceita só dígitos ("01122026" → "01/12/2026") e tem de ser uma data real.
  - Serviços prontos do Vision: **Câmara Extra** e **Sensor de porta** (acrescentam a linha Dual Vision AI se faltar).
  - **Criar contrato**: passa a proposta para um contrato Empresa / Frota (cliente, NIF, fidelização, serviço e preço, câmara extra/sensor, Tacógrafo, Driver ID, Imobilização e cartões vazios para as viaturas). Se o contrato tiver outro cliente, pede confirmação e limpa-o primeiro.
  - "Limpar proposta" pede confirmação.
- **Contratos** (resumo das ajudas ao preenchimento):
  - Cada secção (Dados do Cliente, Condições, Viaturas) tem um indicador ("✓", "1 aviso", "2 erros") e pode ser recolhida.
  - A **barra fixa** no fundo mostra os pendentes ("4 erros · 2 avisos por rever"): cada um leva ao campo ou à viatura. A verificação é a mesma de "Gerar contrato" e corre enquanto se preenche.
  - O **Resumo do contrato** mostra o que vai para os campos principais do PDF (serviço mensal, instalação, adicionais, comentários…).
  - Viaturas: cartões que se recolhem numa linha de resumo ("AA-11-BB · RENAULT CLIO · CN5 · Ligeiro Merc."), Marca/Modelo e Ano/Cor lado a lado, e **"Aplicar a todas"** (tipologia e serviço no Fleet; plano e tempo no Carwatch), com "Desfazer". Remover uma viatura ou um contacto também tem "Desfazer".
  - A 1.ª linha dos contactos de emergência (gerente ou titular) aparece no painel, só de leitura.
  - Mudar para um modelo com menos linhas do que as viaturas do contrato pede confirmação.
- **Contratos**: escolhe o **modelo de contrato** (Empresa / Frota, Particular — Carro (Carwatch) ou Particular — Mota), arrasta a Certidão Permanente (empresas), o Cartão de Cidadão ou Passaporte, os DUA, as listagens de viaturas e o comprovativo de IBAN. A análise começa sozinha assim que os ficheiros entram (ficheiros adicionados durante uma análise ficam em fila) e **Voltar a analisar documentos** repete a leitura de todos. Revê os dados preenchidos. Depois clica em **Gerar contrato comprimido** (PDF não editável) ou **Gerar contrato editável** (ver abaixo). O modelo escolhido fica guardado com os restantes dados do contrato.
  - **Importar dados do CRM** só preenche os campos vazios (nome, NIF, telemóvel, email). O que já está no contrato fica como está; se o CRM tiver um valor diferente, a linha de estado avisa.
  - **Pré-visualizar** mostra o contrato (comprimido) dentro da extensão; clicar numa página amplia-a. Só descarrega se carregares em "Descarregar contrato".
  - **Pacote do cliente** junta num único PDF o contrato comprimido e os documentos do painel "Importar documentos do cliente", por ordem: certidão, identificação, IBAN, DUA, listagens e restantes. As fotografias ficam uma por página A4 (reduzidas para o ficheiro ficar leve); os PDFs protegidos entram como imagem; ficheiros Word, de texto e TIFF não entram (a janela diz quais). Abre na pré-visualização antes de descarregar.

### Enviar pelo CRM (MiCRM) e por WhatsApp

Nas barras de ações de Propostas e Contratos há **Enviar pelo CRM** e **Enviar por WhatsApp**; na vista Propostas, **Propostas de particulares (documento fixo)** → **Carro particular** / **Moto particular** abre a janela já com esse modelo; no Início, **Enviar mensagem** (ex.: prospeção, sem documento). **A extensão nunca envia nada**: no MiCRM carregas tu em "Save and Send", no WhatsApp carregas tu em enviar.

- A janela sugere o **modelo de texto** pelo documento (Standard/CN5/Máquinas → Empresas, ou TrackFuel se a proposta incluir o Trackfuel; Tacógrafos; Vision; Vision TVDE; contrato com NIF e IBAN → Envio de contrato; contrato ainda sem esses dados → Documentos contrato empresa/particular; sem documento → Prospeção fria). Podes escolher outro.
- **O texto segue os serviços da proposta gerada**: uma proposta Vision só com Dual Vision fala só do Dual Vision; sem CAN-BUS (CN5) não se fala de combustível; Driver ID, imobilização, inibição de arranque, câmara extra e sensor de porta só aparecem se estiverem na proposta. Nos modelos isto faz-se com linhas `{?condição}` (ver Config.).
- **Nome do contacto** e **Sr./Sra.** (sugerido pelo nome) entram na saudação e nas concordâncias ("tê-lo/tê-la", "Exmo./Exma."). A Prospeção fria não usa nome ("Bom dia!"). O assunto e os textos são editáveis antes de enviar.
- **O documento anexa-se sempre à mão** (proposta, contrato ou PDF fixo de carro/moto). Nos modelos que levam anexo, a janela lembra-o ("📎 …").
- **MiCRM**: abre primeiro a ficha do lead (`crm-pt.karooooo.com`). A extensão abre "Email → Send an email", preenche o assunto, põe o texto **por cima da assinatura automática** e assinala o contacto do cliente em "To" (se houver vários e nenhum corresponder ao email do cliente, fica por assinalar e a lista aparece na janela). Cada passo é reportado; o documento anexas tu no botão "(Max 20MB)".
- **WhatsApp**: usa o telemóvel do contacto (9 dígitos → +351). Por defeito abre a **aplicação instalada no computador** (`whatsapp://`; na primeira vez o Chrome pergunta "Abrir WhatsApp?" — marca "Permitir sempre"); o documento arrastas tu para a conversa. Em Config. podes escolher o WhatsApp Web (reutiliza o separador se existir).
- **Config. → Modelos de mensagem**: editar, criar e repor modelos (com a opção "Leva anexo", que só mostra o lembrete); "Nome para assinatura WhatsApp" (por defeito "Primeiro Último – Cartrack"); aplicação ou WhatsApp Web. As alterações são guardadas à parte dos predefinidos, por isso as atualizações da extensão não as apagam.

### Contrato PDF

Ao clicar em **Gerar contrato comprimido** ou **Gerar contrato editável**, a extensão verifica primeiro os dados:

- **Impedem a geração** (aparecem na linha de estado): faltar o nome, NIF válido, morada, código postal (0000-000) ou localidade; não haver viaturas; uma viatura sem matrícula válida (incluindo as provisórias); IBAN preenchido mas inválido.
- **Pedem confirmação** (janela "Gerar o contrato com avisos?"): sem IBAN, telefone ou e-mail; e-mail com formato estranho; viatura sem marca, modelo, ano, cor ou tipologia; tipologia "Outros" sem descrição; serviço a 0,00 €; leitura OCR ainda por confirmar.
- Também impede a geração um valor mensal inválido num serviço usado pelas viaturas.

**Condições do contrato** (painel no separador Contratos):

- Período de fidelização: 24 ou 36 meses (assinala a caixa correspondente no PDF).
- Serviço por defeito das viaturas (CN5 a 9,00 € ou CTG3 + CAN a 11,00 €), com o valor mensal por viatura ao lado, editável. Se uma viatura usar outro serviço, aparece também o valor desse serviço.
- Serviços adicionais (para todas as viaturas): DID (0,00 €/mês por defeito), Tacógrafo (3,00 €/mês), Imobilização remota (100,00 € de instalação, sem mensalidade), **Inibição de arranque** (100,00 € de instalação; requer Driver ID, que é ativado sozinho — e desligar o DID desliga a inibição) e "Outro" (nome, valor e se é mensal ou de instalação). Os valores são editáveis; **um valor de 0,00 € sai como OFERTA** no contrato.
- **Serviços Vision** (preços do modelo de proposta Vision): Road Vision (18,00 €/mês), Dual Vision (24,00 €/mês) e Dual Vision AI (42,00 €/mês), todos com **90,00 € de instalação por viatura**. Podem ser o serviço por defeito ou o serviço de uma viatura. Quando há Vision aparece no painel o bloco **Vision**, com o valor da instalação e, se houver Dual Vision AI:
  - **Câmaras extra** (0, 1 ou 2 por viatura): 2,00 €/mês e 50,00 € de instalação cada;
  - **Sensor de porta**: 1,50 €/mês.

  As câmaras e o sensor do bloco Vision são o valor por defeito das viaturas Dual Vision AI. Cada cartão Dual Vision AI pode escolher outro ("Igual ao contrato" por defeito). As câmaras extra e o sensor só existem no Dual Vision AI.
- **DID, Tacógrafo e Outro exigem CTG3 + CAN**: ao ativá-los, o serviço do contrato passa automaticamente para CTG3 + CAN, as viaturas com CN5 escolhido à mão voltam ao serviço do contrato e o CN5 fica indisponível. A Imobilização remota funciona com CN5.

**Contactos de emergência** (Dados do Cliente, a seguir ao e-mail): adiciona contactos com nome, relação/posição e número (normalizado para "123 456 789"). No PDF, o gerente entra sempre em 1.º lugar (primeiro e último nome, telefone da empresa, "GERENTE"), seguido dos contactos adicionados (o PDF tem 3 linhas).

**Em cada viatura:**

- Tipologia: Ligeiro ou Pesado × Mercadorias ou Passageiros, ou Outros (com descrição). É **sugerida automaticamente** (etiqueta "sugerida pelo DUA" ou "sugerida pelo modelo — confirma"): primeiro pelos dados do DUA (categoria, massa máxima F.1/F.2 acima de 3 500 kg = pesado, utilização J.1/J.2), depois pela marca e modelo (`js/contracts/vehicle-classifier.js`). Uma escolha manual nunca é substituída.
- Serviço: "Igual ao contrato" (por defeito) ou outro serviço só para essa viatura.

Campos preenchidos no PDF (`Contrato Fleet.pdf`):

| No PDF | Origem |
|---|---|
| Gestor de Conta | Nome da assinatura (Config.) |
| Nome, Morada, Código Postal, Localidade, NIF | Dados do Cliente |
| Telemóvel **ou** Telefone Fixo | Telefone, no formato "123 456 789" (2…/3… vai para Fixo; restantes para Telemóvel) |
| E-mail para comunicações **e** E-mail para fatura eletrónica | E-mail |
| IBAN | IBAN da empresa |
| Período de fidelização (12/24/36/48) | Fidelização escolhida (só essa caixa fica assinalada) |
| Serviço Mensal | Valor por viatura: "€ 11,00"; com serviços diferentes, "€ 9,00 (CN5) / € 11,00 (CTG3 + CAN)" |
| Canbus | "OFERTA" quando alguma viatura tem CTG3 + CAN |
| Custo da Instalação | Instalação por viatura: Vision (90,00 €) + câmaras extra + adicionais com instalação (ex.: € 190,00); € 0,00 se nenhum. Se for diferente entre viaturas: "VER COMENTÁRIOS" |
| Identificação de condutor | Valor do DID ("OFERTA" a 0,00 €), e coluna DID assinalada em cada viatura |
| Imobilização de viatura | "€ 100,00 INSTALAÇÃO" com o adicional Imobilização remota |
| Linhas "Outros" dos periféricos | Tacógrafo, o adicional "Outro", a câmara extra ("€ 2,00 / MÊS + € 50,00 INST.") e a Inibição de arranque ("€ 100,00 INSTALAÇÃO"): nome alinhado à direita, valor ao lado |
| Sensor de porta | "€ 1,50 / MÊS" quando alguma viatura Dual Vision AI tem sensor |
| Comentários | Só com Vision: uma linha por configuração (ex.: "DUAL VISION AI + 2 CÂMARAS EXTRA (3 VIATURAS): MENSALIDADE € 46,00 · INSTALAÇÃO € 190,00 POR VIATURA") e os valores da instalação Vision, da câmara extra e do sensor de porta. O texto é quebrado em linhas e a letra reduzida até caber |
| Contactos de emergência | Gerente (1.ª linha) e contactos adicionados: Nome, Relação/Posição, Nº Prioritário |
| Matrícula, Marca, Modelo, Ano, Cor (21 linhas) | Viaturas |
| Ligeiro/Pesado — Merc/Pass | Tipologia da viatura (caixa) |
| Outros — Indique Tipologia | Descrição quando a tipologia é "Outros" |
| Tipos de Periféricos — CAN | Assinalado se o serviço da viatura inclui CAN |
| Tipos de Periféricos — Outros | Serviço Vision e as suas opções ("DUAL VISION AI / 2 CÂM. EXTRA / SENSOR PORTA") e os adicionais da viatura: "TACÓGRAFO", "IMOB. REMOTA" e o nome do "Outro" (vazio se não houver) |

Com mais de 21 viaturas, as restantes vão para folhas anexas a seguir à página do anexo, e fica assinalada a caixa "listagem de Veículos preenchida em folha Anexa".

As **datas** (páginas 1, 2 e 4) ficam **em branco**, para o cliente preencher.

O PDF continua editável. Ficam como no modelo, para completar à mão: Agente, Modalidade (Aluguer), custo do equipamento, restantes periféricos, autocolante, comentários (quando não há Vision), Nº secundário dos contactos, Local, assinaturas e contorno do corta-corrente de cada viatura. O gerente identificado na Certidão não tem campo próprio neste modelo.

### Contratos de particulares (Carwatch e Mota)

Com um modelo de particular, o painel adapta-se: os Dados do Cliente passam a "Nome completo" (sem Gerente), o **titular** entra como 1.º contacto de emergência (primeiro e último nome, o seu telefone, "TITULAR"), as Condições do contrato mudam para as do modelo e os cartões das viaturas deixam de ter tipologia e serviço. Não há folhas anexas: o número de viaturas fica limitado às linhas do PDF (o botão "Adicionar" desativa-se no limite e a geração é bloqueada se houver a mais).

A verificação antes de gerar é a mesma do Fleet (nome, NIF, morada, código postal, localidade, matrículas, IBAN…), mais:

- **Valores fixos**: no Carwatch a tabela de preços é só de leitura (o cliente escolhe o plano e 36 meses sem instalação ou 12 meses com instalação); na Mota escolhe-se uma das 4 opções impressas (fidelização e se paga instalação).
- **Cartão de Cidadão / Passaporte**: o nome do cliente é lido da zona visual (com acentos) ou da zona de leitura ótica (linhas com "<<"); do verso do CC também o NIF, se o campo estiver vazio. Se o contrato já tiver outro nome, pede confirmação (uma forma curta do mesmo nome, ex.: do CRM, é substituída sem perguntar). No Fleet, o nome vai para o Gerente.
- **Mota**: com alertas temporários, a hora de início e a de fim são obrigatórias.

**Particular — Carro** (`Contrato Carwatch.pdf`, até **5 viaturas**):

- Plano por defeito: Quick Base, Quick Silver ou Quick Gold; fidelização por defeito: 36 meses ou 12 meses + instalação. Cada viatura pode escolher outro plano ou tempo de contrato no seu cartão ("Igual ao contrato" por defeito).
- Tabela de preços (€ + IVA) editável, com os valores do modelo por defeito:

| Plano | 36 meses · mensalidade | 12 meses · instalação | 12 meses · mensalidade |
|---|---|---|---|
| Quick Base | 8,50 | 79,90 | 6,00 |
| Quick Silver | 10,50 | 79,90 | 8,00 |
| Quick Gold | 12,50 | 109,90 | 9,00 |

**Particular — Mota** (`Contrato Mota.pdf`, até **3 motas**, sem cor):

- Opção de fidelização (as 4 colunas impressas no PDF): 12 meses (80 € + 13 €/mês), 24 meses (80 € + 11 €/mês), 36 meses (80 € + 8 €/mês) ou 36 meses sem instalação (0 € + 11 €/mês, por defeito). Os valores estão impressos no PDF e não são editáveis.
- Tipo de instalação: com (por defeito) ou sem ligação direta na bateria.
- Janela dos alertas telefónicos: 24 horas por dia (por defeito) ou alertas temporários com hora de início e de fim.

Campos preenchidos nos PDF dos particulares:

| No PDF | Origem |
|---|---|
| Nome, Morada, Código Postal (2 campos: código e localidade), Nº Contribuinte | Dados do Cliente |
| Telemóvel | Telefone, no formato "123 456 789" (qualquer número: o modelo só tem Telemóvel) |
| e-mail envio de fatura **e** e-mail envio de alertas | E-mail |
| Gestor de conta | Nome da assinatura (Config.) |
| IBAN | IBAN do cliente |
| Contactos de emergência (Nome, Relação/Posição, N.º Prioritário) | Titular (1.ª linha) e contactos adicionados |
| Carwatch — quadro de preços (Mensalidade 36 m, Instalação e Mensalidade 12 m) | Tabela de preços: "8,50€ + IVA" |
| Carwatch — Matrícula, Marca, Modelo, Ano, Cor (5 linhas) | Viaturas |
| Carwatch — Serviço (Quick Base/Silver/Gold) e Tempo de Contrato (36/12 meses) | Plano e tempo de cada viatura (caixas) |
| Mota — Período de fidelização, custo de instalação e serviço mensal | Opção escolhida (as 3 caixas da coluna) |
| Mota — Tipo de instalação | Com/sem ligação direta na bateria (caixa) |
| Mota — Janela horária | "24 horas por dia" (caixa) ou hora de início/fim (h e m) |
| Mota — Matrícula, Marca, Modelo, Ano (3 linhas) | Motas |

Ficam para completar à mão: Data, Local, assinaturas, Observações, N.º Secundário dos contactos e, no Carwatch, a Password Segurança e a Password Emergência.
- **Config.**: edita a assinatura (nome e telemóvel; o e-mail é gerado automaticamente).
- **Mensagens**: a linha de estado tem cor e ícone conforme o tipo (informação, sucesso, aviso, erro); é anunciada por leitores de ecrã.
- **Modo escuro**: por defeito segue o tema do Chrome/sistema (também na pré-visualização da proposta). O botão ☾/☀ no cabeçalho (à direita de CARTRACK) troca entre claro e escuro, e a escolha fica guardada. Se voltares ao tema do sistema, a escolha é apagada e o painel volta a segui-lo.

---

## Arquitetura (v2.1.0)

```text
Cartrack-Document-Workspace/
├── manifest.json
├── background.js              abre o painel lateral ao clicar no ícone
├── sidepanel.html             interface principal
├── preview.html               pré-visualização da proposta
│
├── assets/
│   ├── css/
│   │   ├── style.css          base, layout, navegação, dashboard, propostas, tema
│   │   ├── components.css     documentos, viaturas, dados do cliente, modal, progresso
│   │   ├── theme-dark.css     cores do modo escuro (html[data-theme="dark"])
│   │   └── preview.css        pré-visualização
│   └── icons/
│
├── templates/
│   ├── proposals/             template.docx, template-vision.docx, template-vision-tvde.docx
│   └── contracts/             Contrato Fleet.pdf, Contrato Carwatch.pdf, Contrato Mota.pdf
│
├── lib/                       bibliotecas externas (JSZip, PDF.js, pdf-lib, Tesseract) — não editar
│
└── js/
    ├── core/                  partilhado por todos os módulos
    │   ├── theme.js           modo claro/escuro (carregado no <head>)
    │   ├── catalog.js         preços partilhados por propostas e contratos (Vision)
    │   ├── toast.js           aviso temporário com "Desfazer"
    │   ├── utils.js           $, datas, IDs, leitura de recursos, descargas
    │   ├── formatters.js      maiúsculas, nome da empresa, matrículas, cores
    │   ├── validators.js      NIF, matrícula, IBAN (MOD 97)
    │   ├── events.js          eventos entre módulos (documentos → contratos)
    │   ├── storage.js         acesso ao chrome.storage.local e chaves
    │   ├── dialog.js          modal de confirmação da extensão
    │   ├── crm.js             leitura da ficha de lead do CRM
    │   ├── navigation.js      Início / Propostas / Contratos / Config.
    │   └── app.js             arranque (último script)
    │
    ├── proposals/
    │   ├── proposal-pricing.js    formato dos preços (9,00 € / OFERTA / N.A)
    │   ├── proposal-greeting.js   saudação automática Sr./Sra.
    │   ├── proposal-templates.js  modelos, serviços e preços predefinidos, serviços prontos
    │   ├── proposal-rules.js      capa, campos obrigatórios, validação, ordenação
    │   ├── proposal-store.js      chaves guardadas e conversão para o estado
    │   ├── proposal-generator.js  preenchimento do Word (.docx)
    │   ├── proposal-services.js   editor da tabela de serviços
    │   ├── proposal-form.js       formulário, troca de modelo, gravação/recuperação
    │   ├── proposals.js           ações: CRM, gerar, pré-visualizar, limpar
    │   └── proposal-preview.js    página preview.html
    │
    ├── documents/
    │   ├── document-reader.js     texto de TXT, DOCX, PDF (PDF.js) e imagens
    │   ├── document-ocr.js        Tesseract local, pré-processamento, confiança
    │   ├── dua-ocr.js             leitura do DUA em PDF por zonas (recortes)
    │   ├── document-classifier.js tipo do documento
    │   ├── certificate-parser.js  Certidão Permanente
    │   ├── dua-parser.js          campos A, B, D.1, D.3 e R do DUA
    │   ├── vehicle-list-parser.js listagens de viaturas
    │   ├── iban-parser.js         IBAN português (validado)
    │   ├── identity-parser.js     Cartão de Cidadão / Passaporte: nome (zona visual ou MRZ) e NIF
    │   ├── document-list.js       cartões dos documentos e barras de progresso
    │   └── document-ai.js         orquestrador: ler → classificar → interpretar → emitir
    │
    ├── contracts/
    │   ├── contract-services.js   modelos de contrato; Fleet: serviços, preços, fidelizações, tipologias;
    │   │                          Carwatch: planos e preços; Mota: opções e tipo de instalação
    │   ├── contract-conditions.js fidelização, serviço por defeito, preços e adicionais (Fleet)
    │   ├── contract-private-conditions.js condições do Carwatch e da Mota
    │   ├── contract-emergency.js  contactos de emergência
    │   ├── vehicle-classifier.js  tipologia automática (DUA e marca/modelo)
    │   ├── contract-validation.js avisos das viaturas e verificação antes de gerar
    │   ├── contract-vehicles.js   viaturas: cartões, DUA, listagens
    │   ├── contract-form.js       dados do cliente, IBAN, gravação/recuperação
    │   ├── contract-registry.js   campos do PDF ↔ dados do contrato
    │   ├── contract-generator.js  preenchimento do PDF AcroForm (pdf-lib) e folhas anexas
    │   ├── contract-from-proposal.js proposta -> dados do contrato (funções puras)
    │   ├── contract-review.js     indicadores das secções, pendentes, resumo
    │   └── contracts.js           liga documentos, CRM, gerar PDF, adicionar e limpar
    │
    ├── sharing/                   envio pelo MiCRM (email) e WhatsApp Web
    │   ├── share-templates.js     modelos predefinidos, marcadores, sugestão, texto -> HTML
    │   ├── share-store.js         alterações aos modelos e definições (storage)
    │   ├── share-crm.js           preenchimento do email no MiCRM (world: "MAIN")
    │   ├── share-whatsapp.js      número e abertura do WhatsApp Web
    │   └── sharing.js             janela "Enviar" e editor de modelos (Config.)
    │
    ├── dashboard/dashboard.js     atalhos do Início
    └── settings/settings.js       assinatura e configuração inicial
```

### Onde alterar cada coisa

| Quero alterar… | Ficheiro |
|---|---|
| Um preço, serviço por omissão ou serviço pronto | `js/proposals/proposal-templates.js` |
| Um modelo Word | `templates/proposals/` e, se for um modelo novo, `proposal-templates.js` |
| Regras de capa, campos obrigatórios ou validações da proposta | `js/proposals/proposal-rules.js` |
| O que é escrito no Word (tabelas, capa, assinatura) | `js/proposals/proposal-generator.js` |
| A tabela de serviços no painel | `js/proposals/proposal-services.js` |
| A leitura de um campo do DUA | `js/documents/dua-parser.js` |
| As zonas de recorte do DUA em PDF | `DUA_REGIONS` em `js/documents/dua-ocr.js` |
| O OCR (idiomas, pré-processamento) | `js/documents/document-ocr.js` |
| A deteção do tipo de documento | `js/documents/document-classifier.js` |
| A leitura da Certidão Permanente | `js/documents/certificate-parser.js` |
| Quando aparecem avisos nas viaturas (limiar de 75%) | `js/contracts/contract-validation.js` |
| Os campos do cliente do contrato | `js/contracts/contract-form.js` e `sidepanel.html` |
| Um serviço do contrato ou adicional, o seu preço base ou as fidelizações | `js/contracts/contract-services.js` |
| Que dados vão para cada campo do contrato PDF | `js/contracts/contract-registry.js` (e `buildContractValues` em `contracts.js`) |
| Um novo modelo de contrato | `templates/contracts/`, `TEMPLATES` em `contract-services.js`, o registo em `contract-registry.js` e a opção em `sidepanel.html` |
| Os planos/preços do Carwatch ou as opções da Mota | `js/contracts/contract-services.js` |
| Os preços Vision (propostas **e** contratos: serviços, instalação, câmara extra, sensor de porta) | `js/core/catalog.js` |
| O que passa de uma proposta para o contrato | `js/contracts/contract-from-proposal.js` |
| O resumo do contrato | `describeContract` em `js/contracts/contracts.js` |
| Para onde leva cada pendente | o 2.º argumento de cada `errors.push`/`warnings.push` em `checkContract` (`contract-validation.js`) |
| O texto dos Comentários do contrato (Vision) | `visionComments` em `js/contracts/contracts.js` |
| As cores do modo escuro | `assets/css/theme-dark.css` |
| O painel de condições dos particulares | `js/contracts/contract-private-conditions.js` |
| O que muda no painel com o modelo escolhido | atributos `data-templates` e `data-text-*` em `sidepanel.html` (aplicados por `applyTemplateView` em `contracts.js`) |
| A sugestão de ligeiro/pesado e mercadorias/passageiros | `js/contracts/vehicle-classifier.js` |
| O que impede ou avisa antes de gerar o contrato | `checkContract` em `js/contracts/contract-validation.js` |
| A leitura do CRM | `js/core/crm.js` |
| A navegação ou uma nova vista | `js/core/navigation.js` e `sidepanel.html` |
| As chaves do armazenamento | `js/core/storage.js` e `js/proposals/proposal-store.js` |

### Regras da arquitetura

1. **Sem ES modules.** Os scripts são clássicos, como antes: cada ficheiro é uma função autoexecutável que regista **um** objeto global (`CTUtils`, `CTDuaParser`, …). Não é preciso alterar o `manifest.json` nem a CSP. O PDF.js continua a ser importado a pedido (`import()` de `lib/pdf.mjs`).
2. **Ordem de carregamento** (ver `sidepanel.html`): `lib` → `core` → `proposals` → `documents` → `contracts` → `dashboard`/`settings` → `core/app.js`. Um ficheiro só pode usar, no carregamento, o que foi carregado antes dele.
3. **Nada arranca sozinho.** Os módulos só se registam. É o `app.js` que chama os `init()` por ordem e recupera os dados guardados.
4. **Dependências num só sentido.** `core` não depende de nenhum módulo. `documents/` não conhece `contracts/`: interpreta os documentos e emite eventos (`core/events.js`). `contracts/` escuta-os, aplica os dados e devolve o resultado (`event.detail.waitUntil`), que entra no resumo final da análise. Não há dependências circulares.
5. **Lógica separada da interface.** Os parsers (`*-parser.js`, `document-classifier.js`), as regras (`proposal-rules.js`, `contract-validation.js`) e o `core/formatters.js`/`validators.js` são funções puras, sem DOM. Podem ser testados isoladamente.
6. **Namespace `CT` das propostas.** `proposal-pricing/greeting/templates/rules.js` acrescentam funções ao mesmo objeto `CT`, partilhado pelo painel, pela pré-visualização e pelo gerador Word.

### Objetos globais

| Global | Ficheiro |
|---|---|
| `CTTheme`, `CTCatalog`, `CTToast`, `CTUtils`, `CTFormat`, `CTValidators`, `CTEvents`, `CTStorage`, `CTDialog`, `CTCrm`, `CTNavigation` | `js/core/` |
| `CT`, `CTStore`, `CTDoc`, `CTProposalServices`, `CTProposalForm`, `CTProposals` | `js/proposals/` |
| `CTOcr`, `CTDocumentReader`, `CTDuaOcr`, `CTDocumentClassifier`, `CTCertificateParser`, `CTDuaParser`, `CTVehicleListParser`, `CTIbanParser`, `CTDocumentList`, `CTDocumentAI` | `js/documents/` |
| `CTContractServices`, `CTContractValidation`, `CTContractConditions`, `CTContractPrivateConditions`, `CTContractEmergency`, `CTVehicleClassifier`, `CTContractVehicles`, `CTContractForm`, `CTContractRegistry`, `CTContractGen`, `CTContractFromProposal`, `CTContractReview`, `CTContracts` | `js/contracts/` |
| `CTDashboard`, `CTSettings` | `js/dashboard/`, `js/settings/` |

### Eventos (documentos → contratos)

| Evento | Dados |
|---|---|
| `ct:document-extracted` | `candidates` da Certidão Permanente |
| `ct:dua-extracted` | `vehicle` { matricula, marca, modelo, ano, cor }, `confidence` { matricula, modelo } |
| `ct:vehicle-list-extracted` | `vehicles` [ … ] |
| `ct:proposal-to-contract` | `proposal` (estado da proposta); resposta `{ ok, message }` ou `{ cancelled }` |
| `ct:iban-extracted` | `iban` (já validado) |
| `ct:identity-extracted` | `identity` { kind: "cc"/"passport", name, surname, givenNames, nif } |

### Armazenamento (`chrome.storage.local`)

| Chave | Conteúdo |
|---|---|
| `company`, `nif`, `contact`, `date`, `vehicleCount`, `template`, `greeting`, `clientType`, `term`, `servicesByTpl`, `leadId` | proposta (`services` = formato antigo v1.2, ainda lido) |
| `contractData` | `contractCompany` … `contractLocality`, `contractIban`, `conditions` { term, defaultService, prices, extras }, `emergencyContacts[]`, `vehicles[]` (com `tipologia`, `tipologiaOutros`, `service` e `ocrConfidence` opcional) |
| `contractLeadId` | último lead importado para o contrato |
| `userProfile` | `{ name, phone, email, configured }` |
| `shareTemplates` | `{ overrides: { <id>: campos alterados }, custom: [modelos criados] }` (os predefinidos ficam no código) |
| `shareSettings` | `{ whatsappSignature, whatsappMode: "app" \| "web" }` |

---

## Limitações conhecidas

- O contrato PDF não preenche a modalidade, o custo do equipamento nem os restantes periféricos (botão de pânico, sensores, MiFleet…): ficam os valores do modelo, editáveis no PDF.
- O IBAN só é preenchido automaticamente para IBAN portugueses (PT, 25 caracteres) com dígito de controlo válido.
- A lista de documentos fica só em memória durante a sessão; os bytes dos ficheiros não são guardados.
- Os contratos de particulares (Carwatch e Mota) não têm folhas anexas: o número de viaturas fica limitado às linhas do PDF (5 e 3).
- A morada dos particulares só é lida de documentos que a tenham impressa (Título de Residência, Certidão de NIF, comprovativo de morada); o Cartão de Cidadão não a tem (está no chip): preenche-se à mão ou a partir do CRM. A leitura do CC/Passaporte/Título de Residência depende da qualidade da fotografia: confirma sempre o nome e o NIF.

---

## Histórico de versões

### VERSÃO 2.16.1 — LEITURA DO TÍTULO DE RESIDÊNCIA E DE COMPROVATIVOS DE IBAN DIGITALIZADOS

- Título de Residência: nome lido do rótulo "APELIDOS Nomes / SURNAMES Forenames" (apelidos numa linha, nomes próprios na seguinte, em minúsculas) e com iniciais no meio ("QUINTINO D SILVA"), em vez do nome abreviado da zona de leitura ótica. NIF com o rótulo "Nº IDENT. FISCAL"; os números isolados têm prioridade (não se apanha um pedaço do n.º da Segurança Social).
- Morada: sem o lixo do OCR na margem ("o AV. …", "S 2445-204") e, quando a linha do código postal não tem localidade, a localidade é lida do fim da linha da rua ("… Nº55 1A PATAIAS" -> localidade PATAIAS).
- **Segunda leitura OCR**: num PDF digitalizado ou numa fotografia em que o IBAN ou o NIF não validou, o documento é relido automaticamente com outras definições (alta resolução; preto e branco; letra engrossada) até dar um valor válido. Só corre nesses casos.
- IBAN: quando o "PT50" não é legível, o IBAN é reconstruído a partir do NIB (banco, balcão, conta e controlo, ex.: tabelas do Montepio) e só é aceite se o MOD 97 validar.
- DUA: o modelo é lido mesmo quando o OCR lê "D.3" como "0.3" ("POLESTAR 2").

### VERSÃO 2.16.0 — EMPRESA / FROTA PARA PARTICULARES E MORADA/NIF DO CC OU TÍTULO DE RESIDÊNCIA

- Contrato Empresa / Frota: novo campo **Tipo de cliente** (Automático, Empresa, Particular). Em particular (ex.: instalação Vision para uma pessoa), o "Nome da empresa" passa a "Nome completo", "Dados da empresa" a "Dados do cliente", "Morada da empresa" a "Morada", o campo Gerente desaparece e a própria pessoa é o 1.º contacto de emergência como **TITULAR**. Em Automático decide-se pelo NIF (1, 2, 3 e 45 = pessoa singular; 5 a 9 = empresa); sem NIF, pelo nome (Lda, S.A.…) e, de resto, é particular quando o serviço do contrato é Vision. Contratos antigos ficam em Automático. A partilha (CRM/WhatsApp) usa o mesmo modo.
- Documentos de identificação: o **Título / Autorização de Residência** é reconhecido (rótulos "NOME / NAME") e, tal como o Cartão de Cidadão e a Certidão de NIF, dá o NIF e a **morada** (rótulos "Morada / Endereço / Address / Domicílio fiscal" ou a linha do código postal). A morada preenche só os campos vazios, mesmo em contratos de empresa sem Certidão Permanente (a Certidão, se vier, prevalece). Em Automático, sem NIF no contrato, um documento com NIF de pessoa singular torna o contrato de particular e preenche nome, NIF e morada.
- Nome abreviado da zona de leitura ótica (ex.: "ANATIARA P DE O QUINT D SILVA") já não substitui um nome completo; num campo vazio é usado com um aviso para o corrigir.
- Ao mudar para Particular com só o Gerente preenchido (CC lido antes), o nome passa para o nome do cliente e aplica-se o NIF e a morada do último documento lido.

### VERSÃO 2.15.2 — COMENTÁRIOS DO VISION E "OUTROS" NO DUAL VISION AI

- Linha "CÂMARA EXTRA" dos periféricos só com a mensalidade, uma parcela por câmara: "2,00 € / MÊS" (1 câmara) ou "2,00 € + 2,00 € / MÊS" (2 câmaras). A instalação deixa de aparecer nesta linha e fica só nos Comentários.
- Comentários do Vision mais curtos: com instalação a 0,00 €, "INSTALAÇÕES: CÂMARA DUAL VISION AI + 2 CÂMARAS EXTRAS: OFERTA"; com valores, "INSTALAÇÃO DUAL VISION AI: 90,00 € + CÂMARA EXTRA: 50,00 € / CADA". Sai o texto "MÁX. 2, SÓ DUAL VISION AI". O detalhe por configuração (mensalidade e instalação por viatura) só aparece quando o "Serviço Mensal" ou o "Custo da Instalação" dizem "VER COMENTÁRIOS".
- Dual Vision AI: nova opção **Outros**, por baixo do sensor de porta, com descritivo e valor de instalação por câmara extra ou por viatura (ex.: suporte feito sob medida a 15,00 € cada). Vai para os Comentários ("…: 15,00 € / CADA") e soma ao "Custo da Instalação".

### VERSÃO 2.15.1 — FONTES PADRÃO DO PDF.JS

- A pré-visualização dos contratos e a leitura de PDF passam a usar as fontes padrão do PDF.js (`lib/standard_fonts`, da mesma versão 6.5.438): os ✓ das caixas (ZapfDingbats) e os textos em Helvetica são desenhados com a fonte certa, e deixam de aparecer na consola os avisos "standardFontDataUrl" e "Cannot load system font: ZapfDingbats".

### VERSÃO 2.15.0 — VISION SEM ADICIONAIS E VALORES "0,00 €" / OFERTA

- Contrato Empresa / Frota: o Vision (Road Vision, Dual Vision e Dual Vision AI) não admite periféricos. Ao escolher um serviço Vision no contrato, os serviços adicionais (DID, Tacógrafo, Imobilização, Inibição, Trackfuel, Outro) são desligados e o painel mostra "não admite periféricos" (os preços ficam guardados). Viaturas com Vision escolhido no cartão não levam os adicionais (mensalidade, instalação e coluna "Outros") e já não são bloqueadas quando há adicionais que exigem CAN.
- Valores no contrato com o símbolo do euro depois do valor: "11,00 €" em vez de "€ 11,00". Qualquer valor de 0,00 € vai como **OFERTA** (adicionais, mensalidade, instalação Vision, câmara extra…), exceto o "Custo da Instalação", que fica "0,00 €".

### VERSÃO 2.14.2 — SERVIÇO MENSAL COM OS ADICIONAIS E TRACKFUEL ARRUMADO

- Contrato Empresa / Frota: o "Serviço Mensal" passa a ser a mensalidade total por viatura: serviço (CN5, CTG3 + CAN ou Vision) + opções Vision (câmara extra, sensor de porta) + adicionais mensais (DID, Tacógrafo, Trackfuel e "Outro" mensal). Ex.: CTG3 + CAN 11,00 € + Trackfuel 2,00 € = 13,00 €. As linhas de cada adicional continuam a mostrar o seu valor. Com valores diferentes por serviço, aparece "11,00 € (CN5) / 13,00 € (CTG3 + CAN)"; com configurações Vision diferentes, "VER COMENTÁRIOS".
- Painel do Trackfuel no contrato reorganizado: mensalidade, tampas e adaptadores lado a lado com o rótulo por cima, sirene numa linha própria e um resumo do equipamento por viatura. O nome é só "Trackfuel".

### VERSÃO 2.14.1 — MÁXIMO DE 4 TAMPAS E ADAPTADORES POR CAMIÃO

- Trackfuel: no máximo 4 tampas do depósito e 4 adaptadores de tampa Scania por camião. No contrato, as listas vão de 1 a 4 (tampas) e de 0 a 4 (adaptadores). Na proposta, a geração é bloqueada se a quantidade nas linhas do Trackfuel (ex.: "(5 unidades)") passar de 4. Ao passar uma proposta para contrato, a quantidade fica limitada a 4. O máximo está em `js/core/catalog.js`.

### VERSÃO 2.14.0 — TRACKFUEL NOS CONTRATOS

- Novo serviço adicional **Trackfuel** no contrato Empresa / Frota (monitorização da abertura da tampa do depósito). Exige CTG3 + CAN: ao ativá-lo, o serviço do contrato passa para CTG3 + CAN, como o DID e o Tacógrafo.
- Opções por viatura: mensalidade (2,00 € por defeito), tampas (1 a 4 por camião), adaptadores de tampa Scania (0 a 4 por camião) e sirene. O painel mostra o custo do equipamento por viatura.
- No PDF: a mensalidade vai para uma linha "Outros" dos periféricos ("TRACKFUEL · € 2,00 / MÊS"), o equipamento por viatura vai para o campo **Custo do Equipamento** (que até aqui ficava em branco) e o detalhe das peças vai para os **Comentários**. A coluna "Outros" de cada viatura mostra TRACKFUEL.
- "Criar contrato" a partir de uma proposta com Trackfuel ativa-o no contrato com as mesmas quantidades (tampas, sirene e adaptadores) e a mesma mensalidade.
- Validação: o PDF só tem 4 linhas "Outros"; se houver mais adicionais do que linhas, o contrato não é gerado e é dito quais são.

### VERSÃO 2.13.1 — LINHAS FIXAS COMPACTAS

- No painel, Instalação, Lembretes e Formação da Plataforma ocupam uma só linha pequena (número, descrição, valores e "Fixo"). A numeração das linhas mantém-se (1, 2, 3…).

### VERSÃO 2.13.0 — LINHAS FIXAS, CAN-BUS SEPARADA E MENSALIDADE ÚNICA DO TRACKFUEL

- Instalação, Lembretes e Formação da Plataforma são linhas fixas e informativas: aparecem sempre, com os mesmos valores, e não se editam nem removem. Uma proposta guardada com outros valores nestas linhas volta aos valores de sempre.
- Proposta só de localização + Ligação CAN-BUS: as linhas ficam separadas (9,00 € + 2,00 €). Só se juntam em "Serviço Base + Ligação CAN-BUS" (11,00 €) quando entra um serviço extra que requer CAN-BUS (Driver ID, tacógrafo, contador de horas, roubo de bateria, Trackfuel).
- Trackfuel: sai a linha "Trackfuel – Controlo de combustível no depósito". A mensalidade de 2,00 € passa a aparecer uma só vez, numa célula unida da coluna da subscrição mensal, ao lado de todas as linhas do Trackfuel (tampa, recetor, botão, sirene e adaptador). Uma proposta guardada com a linha antiga é convertida.

### VERSÃO 2.12.0 — BASE + CAN-BUS NUMA LINHA E TRACKFUEL NA TABELA DE SERVIÇOS

- Sempre que a proposta tem um serviço que requer CAN-BUS, as linhas "Sistema Base – Localização" e "Ligação CAN-BUS – Controlo de abastecimentos" passam a uma só: **"Serviço Base + Ligação CAN-BUS – Localização + Controlo de Combustível"** a 11,00 €. Numa proposta antiga com as duas linhas, a mensalidade é a soma das duas, e os sub-pontos de ambas mantêm-se.
- **O Trackfuel funciona como os outros serviços adicionais**: entra pelo menu e acrescenta à tabela de serviços uma linha por item, incluindo a sirene e o adaptador Scania, que se apagam se não forem precisos. Saem o painel Trackfuel e a tabela "DESCRIÇÃO TRACKFUEL". A secção "Funcionalidades TrackFuel" do Word e o modelo de mensagem TrackFuel mantêm-se.
- Uma proposta guardada com o antigo painel Trackfuel é convertida em linhas da tabela, com as mesmas quantidades, a sirene e os adaptadores escolhidos.
- O menu "Adicionar serviço adicional" mostra só o nome de cada serviço.

### VERSÃO 2.11.0 — PROPOSTA ÚNICA COM SERVIÇOS ADICIONAIS

- **Um só modelo para empresas**: "Empresas – Gestão de frota". Os antigos modelos CN5, Tacógrafos e Máquinas passam a ser este modelo com serviços adicionais (o documento Word é o mesmo). Os modelos Vision e TVDE mantêm-se.
- Cada proposta começa com o serviço base de localização: Instalação, Sistema Base – Localização, Lembretes e Formação.
- **Serviços adicionais** (menu "Adicionar serviço adicional"): Ligação CAN-BUS, Ligação ao tacógrafo, Horas de motor (máquinas), Corte de bateria, Driver ID, Inibição de arranque, Imobilização remota e Trackfuel.
- **Regra da CAN-BUS**: todos os serviços adicionais exigem a linha "Ligação CAN-BUS". Ao adicioná-los, a linha é acrescentada automaticamente. As exceções são a Inibição de arranque e a Imobilização remota. O Driver ID que acompanha a Inibição de arranque também não exige CAN-BUS. Sem a linha CAN-BUS, o Word não inclui a secção de funcionalidades da centralina.
- O Trackfuel é ativado a partir do mesmo menu e acrescenta a Ligação CAN-BUS (CTG3).
- **Migração automática**: uma proposta guardada num modelo antigo abre no modelo único com as mesmas linhas de serviço. A lista que existia no modelo "standard" fica guardada como cópia de segurança. Não se perde nenhum dado.
- Ao passar a proposta para contrato, uma proposta sem a linha CAN-BUS gera CN5 e uma com a linha CAN-BUS gera CTG3 + CAN.
- Ao enviar a proposta, o modelo de mensagem "Tacógrafos" é sugerido quando a tabela tem a linha do tacógrafo.

### VERSÃO 2.10.0 — PACOTE DO CLIENTE, PRÉ-VISUALIZAÇÃO, TRACKFUEL E IMPORTAÇÃO DO CRM SEM SUBSTITUIR

- **Trackfuel nas propostas de empresas**: painel próprio e tabela "DESCRIÇÃO TRACKFUEL" no Word, com o mesmo formato da tabela de serviços. Inclui as peças obrigatórias, a sirene opcional, o adaptador Scania e a quantidade de tampas e adaptadores (camiões com 2 depósitos). A mensalidade é de 2,00 € por viatura. Requer CTG3 (CAN-BUS) e não é permitido com CN5. O Word ganha também a secção "Funcionalidades TrackFuel" a seguir às funcionalidades da ligação à centralina.
- **Modelo de mensagem "TrackFuel"** (email e WhatsApp). É sugerido automaticamente ao enviar uma proposta de empresa com o Trackfuel incluído. O ponto da sirene de segurança só aparece se a sirene estiver na proposta (condição `{?sirene}`).

- **Pacote do cliente**: contrato comprimido + documentos da sessão (certidão, CC/passaporte/NIF, IBAN, DUA, listagens) num único PDF, por ordem, com o nome `Contrato Cartrack - <Cliente> + documentos.pdf`.
- **Pré-visualizar**: o contrato (ou o pacote) abre dentro da extensão, página a página, antes de descarregar.
- **Importar dados do CRM** (Contratos) só preenche os campos em falta e avisa quando o CRM tem um valor diferente do que está no contrato. Na vista Propostas a importação continua igual.
- Retirada a permissão `https://api.geoapify.com/*` (já não era usada).
- **Análise automática** dos documentos: começa logo ao adicionar ficheiros (só os novos são lidos). Os que chegam durante uma análise entram a seguir e o resumo junta as duas rondas.
- **Nomes dos ficheiros de particulares** só com o primeiro e o último nome: "KAÍKE EDGARD AZEVEDO PRADO" → `Contrato Cartrack Carwatch - Kaíke Prado.pdf` (também Mota e as propostas Vision particular/TVDE sem nome de empresa).
- Deixa de aparecer o aviso "[Cartrack DUA OCR] O PDF tem menos de duas páginas" nos erros da extensão: um PDF de uma página é um caso normal.

### VERSÃO 2.9.3 — CONTRATO COMPRIMIDO OU EDITÁVEL E OPÇÕES SL3/SL4

- Dois botões: **Gerar contrato comprimido** e **Gerar contrato editável**.
  - **Comprimido:** o PDF é **achatado** (flatten), ou seja, os campos do formulário passam a fazer parte da página e o ficheiro deixa de ser editável. É também gravado comprimido (object streams). Os campos em branco (data, local, assinaturas…) completam-se no papel.
  - **Editável:** o PDF sai como até aqui, com o formulário editável.
- No PDF comprimido, os vistos (✓) ficam no sítio certo. Vários campos do modelo têm o retângulo invertido e, sem esta correção, o visto saía uma caixa acima.
- No PDF comprimido, os campos vazios já não pintam faixas brancas por cima da tabela de viaturas.
- Email pelo CRM (e "copiar email"): os parágrafos passam a ficar separados por uma linha em branco. O editor do MiCRM mostra os parágrafos sem espaço entre eles e, sem esta linha, o texto aparecia todo junto.
- No PDF comprimido, as caixas de seleção mantêm o fundo lilás muito claro que os leitores de PDF mostram nos formulários. Assim continua a ver-se onde se assinala, também no papel.
- Contrato de motas: as opções passam a chamar-se **Com ligação direta na bateria (SL4)** e **Sem ligação direta na bateria (SL3)**.

### VERSÃO 2.9.2 — CLIENTES SEM DOCUMENTO PORTUGUÊS E VIATURAS SEM DUA

- **Certidão de NIF** das Finanças (cliente sem documento português): reconhecida como documento de identificação; preenche o nome do cliente e o NIF (o do cliente, não o do representante).
- **Declaração de compra** do stand (viatura ainda sem DUA): além da matrícula e do ano, lê marca, modelo e cor dos campos com rótulo ("MARCA MV AGUSTA"…) e os dados do titular ("em nome de": nome, morada, código postal, localidade e contribuinte).
- Os dados do titular destes dois documentos só se aplicam a contratos de particulares, e a morada e o NIF só em campos vazios.
- Novas marcas reconhecidas, incluindo motas (MV Agusta, Yamaha, Kawasaki, Suzuki, Ducati, KTM, Triumph, Harley-Davidson, Aprilia, Piaggio, Vespa…) e carros (Mazda, Tesla, Mini, Porsche, Land Rover, Jeep, Cupra…).

### VERSÃO 2.9.1 — LEITURA DE FOTOGRAFIAS DO CC E DO CARTÃO DE MATRÍCULA

- CC (frente): ignora o lixo do OCR nas pontas do nome ("Há VIEIRA MOREIRA") e, se o rótulo "NOME(S) / GIVEN NAME(S)" sair ilegível, usa a linha com nome a seguir ao apelido. Um nome incompleto (só apelidos) já não é preenchido.
- CC (verso): reconhecido pela filiação + NIF/utente ou pela linha do nome da zona de leitura ótica, mesmo quando o OCR estraga "I<PRT".
- Cartão de matrícula (Certificado de Matrícula, formato cartão): a frente é reconhecida pelos códigos C.1.1/C.1.2; a data da 1.ª matrícula é lida mesmo com o "B" lido como "8"; matrícula com Z→7 e G→6 corrigidos (fica sempre a pedir confirmação).
- Verso: marca com uma letra trocada pelo OCR ("AMW" → BMW) e modelo com lixo à direita ("116ed Ppa…" → 116ED).
- Frente e verso em ficheiros separados juntam-se na mesma viatura (quando só há uma metade à espera da outra).

### VERSÃO 2.9.0 — VALORES FIXOS NOS PARTICULARES E LEITURA DO CC / PASSAPORTE

- Contratos Carwatch: a tabela de preços deixa de ser editável (valores fixos); a fidelização mostra "36 meses — sem custo de instalação" / "12 meses — com instalação". Preços alterados em versões anteriores são ignorados.
- Contratos Mota: textos clarificados (as 4 opções impressas são fixas; escolhe-se a fidelização e se paga instalação).
- Documentos: novo tipo **Cartão de Cidadão / Passaporte** (`js/documents/identity-parser.js`, evento `ct:identity-extracted`). Preenche o nome do cliente (particulares) ou o Gerente (Fleet) e, do verso do CC, o NIF se estiver vazio.

### VERSÃO 2.8.0 — PROPOSTAS DE PARTICULARES, ANEXO MANUAL E INIBIÇÃO DE ARRANQUE

- Vista Propostas: **Propostas de particulares (documento fixo)** com **Carro particular** e **Moto particular**, que abrem a janela de envio (email no MiCRM ou WhatsApp) já com esse modelo.
- O anexo passa a ser sempre manual: a extensão deixou de anexar ficheiros no MiCRM e de guardar documentos fixos. A janela só lembra quando o modelo leva anexo. A chave `shareFixedDocs` de versões anteriores é apagada no arranque e a permissão `unlimitedStorage` foi retirada.
- Ícone do WhatsApp nos botões "Enviar por WhatsApp", no separador e no botão "Abrir WhatsApp".
- Contratos: novo adicional **Inibição de arranque** (100,00 € de instalação, requer Driver ID — ativado automaticamente); vai para uma linha "Outros" do PDF e é reconhecido em "Criar contrato" a partir da proposta.
- Viaturas: a tipologia passa a uma fila de botões compactos (Lig. Merc. · Lig. Pass. · Pes. Merc. · Pes. Pass. · Outros), com o nome completo ao passar o rato.

### VERSÃO 2.7.0 — ENVIO PELO MiCRM E WHATSAPP WEB

- Novo módulo `js/sharing/`: **Enviar pelo CRM** (preenche assunto, texto, anexo e destinatário no MiCRM, sem enviar) e **Enviar por WhatsApp** (abre o WhatsApp Web com a mensagem escrita).
- 10 modelos de texto predefinidos (email + versão curta para WhatsApp), sugeridos pelo tipo de documento, com Sr./Sra. e concordâncias; editor de modelos em Config.
- Texto adaptado aos serviços da proposta gerada; documento fixo por modelo para as propostas fechadas (Carro / Moto particular); WhatsApp pela aplicação do computador (ou WhatsApp Web).
- Novas permissões: `https://web.whatsapp.com/*` (só para o modo WhatsApp Web) e `unlimitedStorage` (documentos fixos).
- Dados existentes mantidos: só foram acrescentadas as chaves `shareTemplates`, `shareSettings` e `shareFixedDocs`.

### VERSÃO 2.6.0 — CONTRATOS DE PARTICULARES, VISION, MODO ESCURO E UX

- Novos modelos de contrato para particulares: **Carwatch** (carros; planos Quick Base/Silver/Gold, 36 ou 12 meses, preços editáveis (fixos desde a 2.9.0), até 5 viaturas) e **Mota** (4 opções de fidelização, com/sem ligação à bateria, janela de alertas, até 3 motas). O modelo escolhido fica guardado.
- **Vision** no contrato Empresa / Frota: Road Vision, Dual Vision e Dual Vision AI (instalação 90,00 € por viatura); no Dual Vision AI, até 2 câmaras extra (2,00 €/mês + 50,00 € de instalação cada) e sensor de porta (1,50 €/mês). Os valores vão para os Comentários, Custo da Instalação, Sensor de porta e linhas "Outros" do PDF.
- **Modo escuro** que segue o Chrome/sistema, com botão no cabeçalho (também na pré-visualização).
- Contratos: indicadores por secção e secções recolhíveis, barra fixa com pendentes que levam ao campo, resumo do contrato, cartões de viatura recolhíveis com resumo, "Aplicar a todas", "Desfazer" ao remover, 1.ª linha dos contactos de emergência visível, confirmação ao trocar de modelo.
- Propostas: linhas de serviço em cartões, todos os erros de uma vez com campos assinalados, máscara e validação da data, confirmação ao limpar, serviço pronto "Sensor de porta" e botão **"Criar contrato"** a partir da proposta.
- Preços Vision partilhados por propostas e contratos (`js/core/catalog.js`).
- Mensagens de estado com tipo (informação, sucesso, aviso, erro) e anunciadas por leitores de ecrã; texto informativo com pelo menos 11px.
- Corrigido: botões "Remover viatura", "×" das linhas e "+ sub-pontos" pintados de laranja pela regra genérica dos botões (pouco contraste); nome do ficheiro descarregado com nomes acentuados ("JoãO"); dois fechos de tag soltos no `sidepanel.html`.

### VERSÃO 2.5.0 — ADICIONAIS COM CAN, TIPOLOGIA AUTOMÁTICA E TELEFONES

- Coluna "Outros" dos periféricos de cada viatura: só os adicionais ("TACÓGRAFO", "IMOB. REMOTA", nome do "Outro"); com CTG3 + CAN fica em branco (a coluna CAN já o indica).
- Linhas "Outros" dos periféricos (página 1): o nome do equipamento fica alinhado à direita.
- DID, Tacógrafo e Outro exigem CTG3 + CAN: mudança automática do serviço e CN5 bloqueado enquanto estiverem ativos. A Imobilização remota continua possível com CN5.
- DID passa a ter valor (0,00 € por defeito) e pode ser cobrado. Qualquer valor a 0,00 € sai como OFERTA no contrato.
- As datas do contrato ficam em branco.
- Tipologia sugerida automaticamente pelo DUA (categoria, massas, utilização) ou pela marca/modelo.
- Telefones normalizados para "123 456 789" (empresa, contactos de emergência e PDF).
- Corrigido: placeholder "()=>\"\"" no valor do adicional "Outro" e aviso "Valor inválido" com o campo vazio.

### VERSÃO 2.4.0 — CONTACTOS DE EMERGÊNCIA E SERVIÇOS ADICIONAIS

- Contactos de emergência no PDF: o gerente em 1.º lugar (primeiro e último nome, telefone da empresa, "GERENTE"), seguido dos contactos adicionados na extensão (nome, relação/posição, número), a seguir ao e-mail.
- Serviço por defeito e valor mensal lado a lado; retirado o "base X €/mês" dos nomes dos serviços (o valor base só aparece quando é alterado).
- Novos serviços adicionais: DID (oferta, assinala a coluna DID das viaturas), Tacógrafo (3,00 €/mês), Imobilização remota (100,00 € de instalação) e "Outro" (nome, valor, mensal ou instalação).
- Custo da Instalação passa a ser preenchido: soma dos adicionais com instalação, ou € 0,00.
- Folhas anexas com coluna DID.

### VERSÃO 2.3.1 — CONFIRMAÇÃO DOS AVISOS DE OCR

- A confiança do OCR passa a ser medida só nas palavras que formam a matrícula e o modelo lidos, e não na zona inteira (que incluía o cabeçalho do DUA). Os avisos ficam reservados às leituras realmente duvidosas, por exemplo quando a extensão teve de corrigir 0→O ou 1→J.
- Os avisos de leitura OCR têm um botão **✓ Confirmar**: depois de verificares o valor no DUA, clica para o aviso desaparecer. Corrigir o valor no campo também confirma.
- A matrícula de uma viatura provisória continua a pedir que seja preenchida (sem botão).

### VERSÃO 2.3.0 — CONDIÇÕES, SERVIÇOS E TIPOLOGIA

- Novo painel "Condições do contrato": fidelização (24/36 meses), serviço por defeito (CN5 a 9,00 €, CTG3 + CAN a 11,00 €) e valor mensal editável de cada serviço em uso.
- Em cada viatura: tipologia (Ligeiro/Pesado × Mercadorias/Passageiros, ou Outros com descrição) e serviço próprio, se for diferente do contrato.
- No PDF: caixa da fidelização, Serviço Mensal, "OFERTA" em Canbus (CTG3 + CAN), caixas Ligeiro/Pesado, "Indique Tipologia", coluna CAN e serviço em "Outros" dos periféricos. As folhas anexas (mais de 21 viaturas) também mostram tipologia, serviço e CAN.
- Gestor de Conta: nome da assinatura (Config.) em maiúsculas.
- Dados antigos continuam compatíveis: sem condições guardadas, usa 36 meses e CN5.

### VERSÃO 2.2.0 — CONTRATO PDF

- Novo: **Gerar contrato PDF** preenche o formulário AcroForm `Contrato Fleet.pdf` com os dados do cliente, o IBAN, a data, o gestor de conta e as viaturas (ver "Contrato PDF").
- Verificação antes de gerar: os erros impedem a geração e os avisos pedem confirmação na janela da extensão.
- Mais de 21 viaturas: folhas anexas com as restantes e caixa "folha Anexa" assinalada.
- O registo de campos foi refeito com os nomes reais do PDF. Só os campos preenchidos são redesenhados; o resto do modelo fica intacto e editável.
- A janela de confirmação passou a ser genérica (`#ctConfirmModal`), usada para limpar dados e para gerar o contrato.
- Dashboard: o módulo Contratos passa a "Disponível".

### VERSÃO 2.1.1 — LEITURA DE DUA

- Matrícula: são avaliadas todas as linhas "A" lidas (recorte A-B, recorte A isolado e OCR integral), e não só a primeira. Antes, uma primeira linha com lixo do OCR (por exemplo "A - BCAD…") fazia perder a matrícula, mesmo estando bem lida noutra linha (caso BM-97-FJ). Também é aceite uma matrícula com hífens em qualquer linha da página 1.
- Modelo (D.3): são avaliadas todas as leituras do D.3. O valor é cortado onde o recorte tem 3 ou mais espaços seguidos, para separar o modelo do lixo à direita. Assim, "T               HEN 4" passa a dar "T" (Renault T), e "D3T   CCE RS EO" deixa de ficar vazio.
- Viaturas provisórias (DUA sem matrícula): cada ficheiro cria a sua própria viatura. Antes, o segundo DUA sem matrícula atualizava a viatura provisória do primeiro, e uma das viaturas "desaparecia". Voltar a analisar o mesmo ficheiro continua a não criar duplicados.

### VERSÃO 2.1.0 — REESTRUTURAÇÃO DA ARQUITETURA

**Organização**
- `sidepanel.js` (2.624 linhas) e `document-ai.js` (1.526 linhas) divididos em módulos com uma responsabilidade cada (ver Arquitetura).
- Pastas `js/core`, `js/proposals`, `js/documents`, `js/contracts`, `js/dashboard` e `js/settings`. Estilos em `assets/css`, ícones em `assets/icons` e modelos em `templates/`.
- `style.css`: removido um bloco de cerca de 530 linhas que estava duplicado e as regras sem HTML correspondente. O resto foi dividido em `style.css` e `components.css`. Os estilos calculados de todos os elementos foram comparados com a versão anterior e são idênticos.
- Removido código duplicado ou sem uso: `generateEmail` duplicado, `getBuf` duplicado, três normalizadores de matrícula, `normalizeDuaPlateOCR`, `saveUserProfile`, `escapeRegExp`, `switchMainTab` e o painel HTML "Dados identificados no documento", que não estava ligado a nenhum código.
- Removidos os registos na consola com o texto OCR dos recortes do DUA e com os campos extraídos (privacidade).

**Correções**
- Pré-visualização: o botão abria um endereço inexistente (`preview.html` estava em `proposal/ui/` e os scripts tinham caminhos errados). Passou para a raiz e funciona. Se o separador já estiver aberto, é reutilizado.
- Nos campos do contrato e das viaturas já é possível escrever espaços. Antes, a conversão para maiúsculas removia o espaço logo que era escrito ("TRANSPORTES DA SERRA" ficava "TRANSPORTESDASERRA").
- O resumo final da análise de documentos é sempre o último texto apresentado e inclui o resultado de cada documento. Antes, as mensagens chegavam por uma ordem imprevisível e podiam esconder o resumo.
- Um DUA sem matrícula válida passa a ficar assinalado como "requer confirmação" no cartão do documento.

**Funcionalidades das v2.0.4 a 2.0.7 repostas** (o HTML, o CSS e o README já as tinham, mas o JavaScript não):
- Modal interno para "Limpar dados" do contrato, em vez do `confirm()` do Chrome.
- O campo IBAN é gravado, recuperado e convertido para maiúsculas.
- Extração automática do IBAN do comprovativo (texto ou OCR), com correção O/0, I/1… só na parte numérica, validação MOD 97 e espaços preservados. Um IBAN que não valide não é preenchido e o documento fica para confirmação.
- Barra de progresso individual em cada documento (leitura de páginas PDF, OCR, recortes do DUA).
- Os avisos de Matrícula e Modelo só aparecem quando a confiança do OCR é inferior a 75% (zona A-B e zona D.3 nos PDF; confiança geral nas fotografias), ou na matrícula de uma viatura provisória. Ao confirmar o campo (sair do campo após editar), o aviso desaparece. Importar uma listagem limpa a confiança OCR.

**Sem alterações de comportamento** nos fluxos de propostas, CRM, geração Word, regras de serviços, Certidão Permanente, DUA e listagens. O conteúdo dos documentos Word gerados (`word/document.xml`) é idêntico ao da v2.0.7 em todos os modelos testados (Standard, CN5, Tacógrafos, Máquinas, Vision empresa/particular e TVDE).

### ALTERAÇÕES v1.9.0

- Adicionado botão de configuração (⚙) junto ao logótipo CARTRACK para editar os dados da assinatura.
- A edição da assinatura permite atualizar o nome e o número de telemóvel.
- O endereço de e-mail é gerado automaticamente com base no nome introduzido.
- Removida a necessidade de apresentar permanentemente a secção de configuração da assinatura.
- O tratamento da saudação passou a ser totalmente automático, sem necessidade de seleção manual no painel.
- Driver ID passa a aparecer como primeira opção no menu de serviços predefinidos.
- Removida a opção inicial "Seleciona um serviço…" do menu suspenso.
- Melhorada a organização e documentação interna do código.

### ALTERAÇÕES v1.8.0 — MODELOS VISION

- Novos modelos no seletor: **Vision** e **Vision TVDE** (ficheiros `template-vision.docx` e `template-vision-tvde.docx`).
- Vision: identificação automática de empresa ou particular pelo nome (termina em Lda, Limitada, Unipessoal, SA, S.A., SGPS ou CRL = empresa).
- A identificação pode ser corrigida no campo "Tipo de cliente" (Automático / Empresa / Particular).
- Empresa: capa com Empresa, Nº Contribuinte, A/c e Data.
- Particular: capa só com Nome e Data (as linhas de NIF e A/c são removidas e a Data sobe).
- Vision TVDE: capa só com Nome e Data, sem informação sobre IA.
- Vision TVDE: tabela com Cartrack Dual Vision, Sistema Base – Localização (OFERTA) e E-taco Lite (OFERTA).
- A quantidade de viaturas no modelo TVDE fica definida como 1 quando o campo está vazio.
- Nos modelos Vision, o painel esconde NIF/Contacto quando não se aplicam, muda "Empresa" para "Nome" e esconde o tratamento (sem saudação).
- A fidelização escolhida atualiza "Fidelização: N meses" no modelo Vision.
- Sub-pontos com * continuam a sair da tabela para um parágrafo abaixo.
- Corrigida a ordem do alinhamento nas células (o Word podia assinalar o documento como inválido).

### ALTERAÇÕES v1.7.0

- Ao adicionar Inibição de arranque, o Driver ID é incluído automaticamente caso ainda não exista na lista.
- Lembretes e Formação da Plataforma ficam sempre nas duas últimas linhas, por esta ordem.
- Novos serviços são posicionados após Sistema Base/Ligação CAN-BUS e antes das duas linhas finais.

### ALTERAÇÕES v1.5

- Removido o modelo de proposta Driver ID.
- Removido o serviço pronto Driver ID. A Inibição de arranque mantém a indicação de que requer Driver ID.
- A seleção de um serviço pronto no menu suspenso adiciona-o automaticamente; removido o botão de confirmação.
- Removidos os botões e a funcionalidade de exportação PDF da extensão e da pré-visualização.

### ALTERAÇÕES v1.4

- Valores numéricos e ofertas centrados horizontal e verticalmente nas células da tabela.
- Notas adicionais iniciadas por * são retiradas da tabela e apresentadas num parágrafo imediatamente abaixo, em fonte 10 pt.
- Nomes dos modelos simplificados no seletor (sem as indicações "sem CAN-BUS" / "exige CAN-BUS").
- Máquinas usa a linha unificada "Sistema Base + Ligação CAN-BUS – Localização + Controlo de abastecimentos" a 11,00 €.
- Serviços prontos: Imobilização remota (0,00 € mensal / 100,00 € instalação) e Inibição de arranque.

### PRIVACIDADE

Os dados das propostas e a configuração da assinatura continuam guardados localmente no Chrome, através do armazenamento local da extensão.

### ALTERAÇÕES v2.0.0 — WORKSPACE E EXPERIÊNCIA DOCUMENTAL

- Adicionado dashboard inicial com atalhos para nova proposta e novo contrato.
- Navegação reorganizada em Início, Propostas, Contratos e Configurações.
- Mantidos os fluxos existentes de propostas, importação do CRM, templates Word e pré-visualização.
- Upload de documentos passa a aceitar seleção múltipla e arrastar/largar.
- A análise documental passa a ser iniciada explicitamente pelo utilizador, em vez de arrancar automaticamente ao selecionar ficheiros.
- Criada lista de documentos com estado individual, classificação manual, substituição, remoção e abertura do original.
- Mantida a extração local existente para Certidão Permanente e DUA.
- A leitura por recortes de PDFs é agora tentada também quando a classificação inicial não é conclusiva.
- Removidos logs que expunham o texto OCR e os campos extraídos da Certidão Permanente.
- Não foram adicionadas permissões novas ao Manifest V3.

### LIMITAÇÕES CONHECIDAS DA VERSÃO 2.0.3 (histórico)

- O comprovativo de IBAN pode ser classificado automaticamente, mas a extração automática de titular/IBAN/banco ainda não existe.
- O módulo de contratos existente contém um registo e um gerador PDF parcialmente preparados, mas não está ligado à interface. O esquema de campos atual não corresponde integralmente aos campos reais do PDF. Por segurança, esta atualização não ativa uma geração de contratos que poderia preencher campos errados.
- O template de contrato fornecido é PDF editável; não existe neste pacote um template Word de contrato.
- A revisão de dados ainda utiliza os campos existentes no formulário do contrato. Não existe ainda um painel unificado de proveniência por campo, comparação entre documentos, nem destaque das zonas de origem.
- A extensão continua a utilizar o Chrome Side Panel; não foi criada uma página workspace separada.
- O dashboard mostra o estado dos módulos, não um histórico persistente de processos individuais.

Os documentos selecionados são processados localmente pelo código da extensão. A lista e os estados dos ficheiros permanecem em memória durante a sessão; os bytes dos documentos não são guardados no chrome.storage.local.


### ALTERAÇÕES v2.0.1 — IDENTIDADE CARTRACK E IDENTIFICAÇÃO AUTOMÁTICA

- Acentos visuais da interface uniformizados com o laranja Cartrack, incluindo navegação, botões, foco dos campos e área de carregamento documental.
- Removido o botão de engrenagem duplicado junto ao logótipo. A edição da assinatura continua acessível através de Configurações.
- Removido o seletor manual de tipo de documento dos cartões de ficheiros. A classificação é sempre feita automaticamente pelo sistema.
- Mantidas as ações de ver o original, substituir e remover documentos.


### ALTERAÇÕES v2.0.3 — LOCALIDADE E NORMALIZAÇÃO DO CONTRATO

- Corrigida a extração da localidade da Certidão Permanente para remover contactos telefónicos/fax que apareçam na mesma linha (por exemplo, “LISBOA, Tel. ..., Fax.” passa a “LISBOA”).
- Os campos de empresa, gerente, contacto, telefone, e-mail, morada, código postal e localidade são normalizados para MAIÚSCULAS no formulário e ao guardar os dados.
- Os dados das viaturas (matrícula, marca, modelo, ano e cor) também são normalizados para MAIÚSCULAS.
- O gerador PDF aplica MAIÚSCULAS a todos os valores de texto escritos no contrato, independentemente da origem dos dados.


### ATUALIZAÇÃO 2.0.4
- Os avisos dos campos Matrícula e Modelo deixaram de aparecer por defeito.
- Os avisos só surgem quando a confiança devolvida pelo Tesseract é inferior a 75%.
- Para DUA em PDF, a confiança é recolhida separadamente na zona A-B (matrícula) e na zona D.3 (modelo).
- Para DUA em imagem, é usada a confiança geral da leitura OCR nos dois campos.
- Quando a matrícula não é reconhecida e é criada uma viatura provisória, mantém-se um aviso para permitir a correção manual.
- A importação de listagens de viaturas limpa os dados de confiança OCR e não apresenta avisos de OCR.
- Adicionado o campo IBAN da empresa por baixo da morada/localidade, com gravação, recuperação e normalização automática em maiúsculas.
- A extração automática de IBAN a partir de comprovativos continua não implementada; o novo campo permite introdução manual.


### VERSÃO 2.0.5 — DADOS DO CLIENTE E OCR DE IBAN
- Dados da empresa, morada e dados bancários reunidos num único painel “Dados do Cliente”.
- Uma única linha separadora entre os grupos Dados da empresa, Morada da empresa e Dados bancários.
- Extração automática de IBAN português a partir de texto selecionável ou OCR local de PDF digitalizado.
- Validação do IBAN através do comprimento e do dígito de controlo MOD 97 antes de preencher o campo.
- Correções OCR limitadas a confusões comuns entre letras e algarismos na parte numérica.
- Se não for possível validar o IBAN, o documento fica assinalado para confirmação manual; o campo não é preenchido com um valor duvidoso.
- Todo o processamento continua local, sem envio do documento para serviços externos.

### VERSÃO 2.0.6

- O IBAN extraído preserva os espaçamentos encontrados no documento de origem.
- A confirmação de Limpar dados passou a ser um modal interno da extensão, com identidade visual Cartrack, em vez de uma janela nativa do Chrome.


### VERSÃO 2.0.7

- Adicionada barra de progresso individual abaixo de cada documento importado.
- O progresso acompanha a leitura de páginas PDF, OCR de imagens/PDFs digitalizados e extração de TXT/DOCX.
- Estados finais distinguem concluído, requer confirmação e erro.
