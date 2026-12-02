# Nova funcionalidade: enviar proposta/contrato pelo MiCRM (email) e WhatsApp Web

Quero acrescentar à extensão **Cartrack Document Workspace** (a deste projeto) uma opção para enviar o documento gerado (proposta ou contrato) por **email através do CRM da empresa (MiCRM)** ou por **WhatsApp Web**, com um texto pronto de acordo com o tipo de documento.

## Regras gerais (importantes)

- Mantém a arquitetura modular que já existe (core/, proposals/, contracts/, documents/). Cria um módulo novo **`sharing/`** e liga-o ao resto com o mínimo de alterações.
- **Não reconstruas nada de raiz e não removas nem partas funcionalidades existentes.** Antes de mexer, lê o projeto e explica-me em poucas linhas onde vais encaixar o módulo.
- JavaScript puro, HTML e CSS, Manifest V3. Sem frameworks, sem backend, sem APIs pagas.
- Dados guardados em `chrome.storage.local`. **Não podes perder dados nem definições existentes** quando a extensão for atualizada.
- **A extensão nunca envia nada sozinha.** No email deixa tudo preenchido e sou eu que carrego em "Save and Send". No WhatsApp sou eu que carrego em enviar.
- No fim dá-me a lista de ficheiros alterados e criados e os passos para testar. Atualiza a versão no manifest.

## Fluxo pretendido

1. Gero a proposta ou o contrato como já faço hoje.
2. Aparecem novos botões: **"Enviar pelo CRM"** e **"Enviar por WhatsApp"**.
3. Escolho o **modelo de texto** numa lista. A extensão sugere o modelo certo conforme o tipo de documento/proposta gerado, mas posso mudar.
4. Vejo uma **pré-visualização editável** do assunto e do texto antes de enviar.
5. Campo de saudação: o `{cursor}` dos modelos é o **nome do contacto** (vem dos dados do cliente que a extensão já tem; se não houver, fica editável). Inclui uma opção **Sr. / Sra.** que também ajusta concordâncias (ex.: "tê-lo/tê-la como cliente").

## Envio pelo MiCRM — o que já foi testado no CRM real

CRM: **MiCRM (Karooooo/Cartrack)**, URL das fichas: `https://crm-pt.karooooo.com/lead/<id>` (pode também haver `/opportunity/...` ou outras; trata qualquer página em `https://crm-pt.karooooo.com/*`). Adiciona essa host permission.

Testei manualmente na página de um lead e confirmei o seguinte. Tudo funcionou:

1. **Abrir a janela de email:** no topo da ficha há um botão **"Email"** (ao lado de Note, Call, Meeting, Task). Ao clicar abre um menu com **"Send an email"** e "Log an email". Clicar em **"Send an email"** abre o painel "Send Email". Procura os elementos pelo **texto visível**, não pelas classes CSS (as classes são styled-components geradas, tipo `sc-jrQzAO`, e mudam).
2. **Assunto:** `input[placeholder="Enter email title"]`. É um input React controlado: usa o setter nativo `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set` e depois dispara o evento `input` com `bubbles:true`.
3. **Corpo do email:** editor **TinyMCE** (existe `window.tinymce`, iframe `.tox-edit-area__iframe`). Usa `tinymce.activeEditor`. O corpo já tem a **assinatura automática** do utilizador (nome, cargo, logótipos, QR code, morada). **O texto tem de entrar no início, por cima da assinatura, sem a apagar:**
   `ed.selection.setCursorLocation(ed.getBody().firstChild || ed.getBody(), 0); ed.insertContent(html); ed.fire('change'); ed.fire('input');`
   Converte o texto do modelo em HTML simples (parágrafos `<p>`, listas `<ul><li>`, links clicáveis).
4. **Anexo:** na barra do TinyMCE há um botão `button.tox-tbtn` cujo texto é **"(Max 20MB)"** (ícone de clipe). Ao clicar, o CRM **cria na hora um `input[type=file]` fora do DOM** (accept inclui .pdf, .doc, .docx, .xls, .xlsx, imagens…, `multiple`) e chama `.click()` nele. Técnica que funcionou:
   - fazer patch temporário de `HTMLInputElement.prototype.click` para **capturar** o input de ficheiro sem abrir a janela do sistema;
   - clicar no botão "(Max 20MB)";
   - repor o `click` original;
   - criar `new DataTransfer()`, adicionar `new File([bytes], nomeDoFicheiro, {type})`, fazer `input.files = dt.files` e disparar `change` com `bubbles:true`.
   O anexo aparece por baixo do assunto. Limite de 20 MB: avisa se o ficheiro for maior.
5. **Destinatário (To):** botão **"Add"** na linha "To". Abre uma lista com a secção **"CUSTOMER'S CONTACT"** (nome do contacto e o email com uma checkbox) e, por baixo, "USERS" (colegas internos, que não devem ser marcados). Marca a checkbox do **contacto do cliente** (o primeiro / o principal, assinalado com bandeira). Se houver vários contactos, mostra-me a escolha na extensão ou deixa por marcar e avisa-me. Fecha a lista com Escape.
6. **Não carregar nunca em "Save and Send".** O botão "Cancel" abre uma confirmação "Discard changes" — não mexer.

Notas técnicas:
- O acesso a `tinymce` e o patch de `HTMLInputElement.prototype.click` têm de correr no **mundo da página**: `chrome.scripting.executeScript({ world: "MAIN", ... })`. Um content script normal (mundo isolado) não vê o `tinymce` nem intercepta o `click()` do React.
- O ficheiro gerado (Word/PDF) tem de passar da extensão para a página. Os `args` do executeScript têm de ser serializáveis: passa o ficheiro em **base64** (com nome e MIME) e reconstrói o `File` na página.
- Espera pelos elementos com polling/`MutationObserver` e timeouts (o painel abre com animação). Se algum passo falhar, mostra uma mensagem clara a dizer qual (ex.: "Não encontrei o botão Email — abre a ficha do lead") e continua com o que for possível. Por exemplo, se o anexo falhar, preenche na mesma o texto e descarrega o ficheiro para eu anexar à mão.
- Se a página ativa não for uma ficha do MiCRM, pede-me para abrir a ficha do lead primeiro.
- Atenção: o CRM tem uma central telefónica integrada (indicadores "Ringing…"/"Answering…" no topo). Não clicar em nada relacionado com chamadas.

## Envio por WhatsApp Web

- Abre `https://web.whatsapp.com/send?phone=351XXXXXXXXX&text=...` (texto com `encodeURIComponent`), reutilizando um separador do WhatsApp Web se já existir.
- Número: telemóvel do contacto dos dados do cliente (normaliza: remove espaços, `+`, parênteses; acrescenta 351 se tiver 9 dígitos). Se não houver, pede-mo.
- **Por agora, o anexo é posto por mim à mão.** A extensão só descarrega o ficheiro (ou mostra-o pronto a arrastar) e avisa "Arrasta o documento para a conversa".
- **O texto do WhatsApp é uma versão simplificada** de cada modelo (ver abaixo).

## Modelos de texto

Guarda estes modelos como **predefinidos**, e cria um ecrã simples para eu os **editar, acrescentar e repor** (guardado em `chrome.storage.local`, sem perder alterações minhas nas atualizações). Cada modelo tem: nome, categoria (Proposta / Contrato / Prospeção), assunto do email, texto do email, texto WhatsApp e se leva anexo.

`{cursor}` = nome do contacto. Nos textos originais há caracteres invisíveis (`﻿`) antes de `{cursor}`; remove-os. Corrige estas gralhas: "poder-mos" → "podermos", "dar-mos inicio" → "darmos início", "contato" → "contacto".

Os modelos não precisam de assinatura com nome: o MiCRM já acrescenta a assinatura automática. Mantém só o fecho ("Com os melhores cumprimentos,"). No WhatsApp, termina com "Cristian Silva – Cartrack". Torna isto configurável numa definição "Nome para assinatura WhatsApp".

### Versões para WhatsApp (simplificadas)

Escreve tu uma versão curta de cada modelo para WhatsApp:
- 4 a 10 linhas, tom próximo mas profissional;
- usa a formatação do WhatsApp (`*negrito*`);
- sem listas longas;
- nas propostas para particulares (carro e moto) mantém os **preços** de forma resumida;
- mantém no máximo 1 link de vídeo;
- nas propostas diz "envio em seguida a proposta em PDF" (o anexo vai à mão).
Mostra-me as versões WhatsApp no fim para eu aprovar.

### Mapeamento sugerido (tipo de documento → modelo)

- Proposta empresa com tacógrafo → **Tacógrafos**
- Proposta empresa (frota) → **Empresas**
- Proposta particular carro → **Carro particular**
- Proposta particular moto → **Moto particular**
- Proposta Vision → **Vision** (se o cliente for TVDE → **Vision TVDE**)
- Pedido de documentos para contrato → **Documentos contrato empresa** / **Documentos contrato particular**
- Contrato gerado → **Envio de contrato**
- **Prospeção fria** → sem anexo; disponível também sem documento gerado.

Adapta o mapeamento aos tipos de proposta/contrato que já existem no código. Se algum não corresponder, diz-me.

---

### 1. Tacógrafos
**Assunto:** Proposta Comercial Cartrack – Gestão, Segurança de Frotas e Descarga Remota de Tacógrafos

```
Exmo. Sr. {cursor},
Conforme a nossa conversa, envio em anexo a proposta comercial da Cartrack, com a solução apresentada para a localização, segurança e gestão da sua frota, incluindo o serviço de descarga remota de tacógrafos.
Através da nossa plataforma web e aplicação móvel, poderá acompanhar e gerir as viaturas em tempo real, beneficiando de funcionalidades como:

* Localização GPS e histórico de percursos;
* Controlo de quilómetros, velocidades e estado da ignição;
* Geofences e alertas de segurança;
* Controlo de combustível e custos através de integração CANBus;
* Relatórios detalhados da atividade da frota.

Serviço de Descarga Remota de Tacógrafos
A Cartrack disponibiliza também uma solução que permite automatizar a descarga remota dos dados dos tacógrafos e dos cartões de condutor, sem necessidade de deslocar as viaturas às instalações da empresa ou recorrer a processos manuais.
Este serviço permite:

* Realizar descargas remotas dos dados dos tacógrafos e cartões de condutor;
* Facilitar o cumprimento das obrigações legais relativas aos períodos de descarga e arquivo dos dados;
* Reduzir tarefas administrativas e deslocações desnecessárias;
* Centralizar e simplificar a gestão da informação da frota.

Desta forma, poderá poupar tempo, reduzir custos operacionais e garantir um maior controlo sobre a informação dos seus veículos e condutores.

Além disso, asseguramos instalação gratuita, realizada por técnicos certificados, no local e horário mais conveniente para a sua empresa, bem como formação e suporte permanente.
Para conhecer melhor as nossas soluções, deixo também alguns conteúdos que poderá consultar:

* Como funciona a Cartrack: https://www.youtube.com/watch?v=9cBMEpVAxuQ
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Casos e testemunhos de clientes: https://blog.cartrack.pt/

Gostaria de saber a sua opinião sobre a proposta e perceber se a solução apresentada vai ao encontro das necessidades da sua empresa.
Estou inteiramente disponível para esclarecer qualquer questão ou agendar uma breve apresentação da plataforma, onde poderei demonstrar o funcionamento das diferentes funcionalidades.
Agradeço desde já a sua atenção e espero ter a oportunidade de trabalhar consigo e com a sua equipa.
Com os melhores cumprimentos,
```

### 2. Carro particular
**Assunto:** Proposta Cartrack – Soluções de Segurança e Gestão de Viatura

```
Bom dia, Sr. {cursor},

Conforme conversado, envio em anexo a proposta detalhada para a sua viatura.
A Cartrack disponibiliza 3 soluções, que se distinguem pelas funcionalidades incluídas:

QUICK BASE

* Localização GPS em tempo real através da App;
* Recuperação de viatura em caso de furto, com apoio às autoridades;
* Sala de controlo 24h/365 dias;
* Plataforma com histórico de percursos, velocidades, odómetro, alertas, geofences e relatórios.

Investimento:
• 36 meses: instalação 0€ + 8,50€/mês
• 12 meses: instalação 79,90€ + 6,00€/mês

QUICK SILVER
Inclui todas as funcionalidades do Base, acrescidas de:

* Botão de pânico;
* CARWATCH, com proteção temporária da viatura e contacto telefónico em caso de movimento, deslocação ou ignição.

Investimento:
• 36 meses: instalação 0€ + 10,50€/mês
• 12 meses: instalação 79,90€ + 8,00€/mês

QUICK GOLD
Inclui todas as funcionalidades do Silver, acrescidas de:

* Imobilização remota da viatura em situações de furto ou emergência confirmadas.

Investimento:
• 36 meses: instalação 0€ + 12,50€/mês
• 12 meses: instalação 109,90€ + 9,00€/mês

Aos valores apresentados acresce IVA à taxa legal em vigor.

A instalação é realizada por técnicos certificados, normalmente em 1 a 2 horas, numa zona discreta da viatura. O equipamento tem garantia vitalícia e, em caso de troca de viatura, é possível transferi-lo para a nova viatura.

O pagamento mensal é efetuado por débito direto no primeiro dia útil de cada mês.

Para conhecer melhor a solução, deixo também alguns vídeos de apresentação:

* Como funciona a Cartrack: https://www.youtube.com/watch?v=9cBMEpVAxuQ
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Demonstração da plataforma: https://www.youtube.com/watch?v=wX2RJv-6zJM

Fico naturalmente disponível para esclarecer qualquer questão e ajudar na escolha da solução mais adequada à sua viatura.

Com os meus melhores cumprimentos,
```

### 3. Moto particular
**Assunto:** Proposta Cartrack – Segurança e Localização do Motociclo

```
Bom dia, Sr. {cursor},

Na sequência da nossa chamada, envio em anexo a proposta detalhada para o seu motociclo.
A solução Asset Tracker Lite foi desenvolvida especificamente para motociclos e inclui:

* Localização GPS em tempo real através da App;
* Recuperação do motociclo em caso de furto, com partilha da localização com as autoridades;
* Sala de Apoio Permanente 24h/365 dias;
* Plataforma com histórico de percursos, velocidades, alertas, geofences, relatórios e nível de bateria;
* Alertas de ignição, movimento sem ignição, queda e bateria fraca;
* Contacto direto do Serviço de Apoio Permanente com o proprietário ou contactos de emergência em caso de alerta.

Investimento

* 36 meses: instalação 80€ + 8€/mês
* 24 meses: instalação 80€ + 11€/mês
* 12 meses: instalação 80€ + 13€/mês
* Nova modalidade: instalação 0€ + 11€/mês, com fidelização de 36 meses

Ao adicionar mais viaturas ao mesmo contrato, beneficia de 1€ de desconto mensal por viatura, até um máximo de 3 viaturas.
Aos valores apresentados acresce IVA à taxa legal em vigor.
A instalação é simples, com ligação de apenas dois cabos, sendo o equipamento colocado numa zona discreta do motociclo. Existem duas opções de ligação — à ignição ou à bateria — dependendo da utilização da viatura. O equipamento possui garantia vitalícia.
A instalação é agendada de acordo com a sua disponibilidade e, após a formalização do contrato, normalmente poderá ser realizada no prazo de 2 a 3 dias.
Para conhecer melhor a solução, deixo também alguns vídeos de apresentação:

* Como funciona a Cartrack: https://www.youtube.com/watch?v=9cBMEpVAxuQ
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw

Fico naturalmente disponível para esclarecer qualquer questão e ajudar na escolha da modalidade mais adequada.
A Cartrack terá todo o gosto em tê-lo como cliente.
Com os meus melhores cumprimentos,
```
(Nota: no original estava "tê-la"; deve seguir a opção Sr./Sra.)

### 4. Empresas
**Assunto:** Proposta Comercial Cartrack – Gestão e Segurança de Frotas

```
Exmo. Sr. {cursor},
Conforme a nossa conversa, envio em anexo a proposta comercial da Cartrack, com a solução apresentada para a localização, segurança e gestão da sua frota.
Através da nossa plataforma web e aplicação móvel, poderá acompanhar e gerir as viaturas em tempo real, beneficiando de funcionalidades como:

* Localização GPS e histórico de percursos;
* Controlo de quilómetros, velocidades e estado da ignição;
* Geofences e alertas de segurança;
* Controlo de combustível e custos através de integração CANBus;
* Relatórios detalhados da atividade da frota.

Um dos nossos principais diferenciais é a segurança: a Cartrack apresenta uma taxa de recuperação de viaturas furtadas de 98%, contando com uma sala de controlo permanente, disponível 24 horas por dia, 365 dias por ano, para acompanhamento e resposta perante situações de furto ou emergência.

Além disso, asseguramos instalação gratuita, realizada por técnicos certificados, no local e horário mais conveniente para a sua empresa, bem como formação e suporte permanente.
Para conhecer melhor as nossas soluções, deixo também alguns conteúdos que poderá consultar:

* Como funciona a Cartrack: https://www.youtube.com/watch?v=9cBMEpVAxuQ
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Casos e testemunhos de clientes: https://blog.cartrack.pt/

Gostaria de saber a sua opinião sobre a proposta e perceber se a solução apresentada vai ao encontro das necessidades da sua empresa.

Estou inteiramente disponível para esclarecer qualquer questão ou agendar uma breve apresentação da plataforma.
Agradeço desde já a sua atenção e espero ter a oportunidade de trabalhar consigo e com a sua equipa.

Com os melhores cumprimentos,
```

### 5. Documentos para contrato – empresa (sem anexo)
**Assunto:** Cartrack – Documentação necessária para o contrato

```
Boa tarde Sr. {cursor},
Espero que este email o encontre bem,
De forma a podermos redigir o contrato precisamos do envio da seguinte documentação:

* Documento de identificação da gerência;
* Documento das viaturas ou listagem (Matrícula; Marca; Modelo; Ano e Cor);
* Comprovativo de IBAN onde seja visível o nome da empresa;
* Código de certidão permanente;
* Indicação de endereço de email de alertas e faturação assim como contactos de emergência;

Qualquer dúvida ou questão não hesite em contactar-me,
A Cartrack terá todo o gosto em tê-los como clientes,

Os meus melhores cumprimentos,
```

### 6. Documentos para contrato – particular (sem anexo)
**Assunto:** Cartrack – Documentação para o processo contratual

```
Boa tarde Sr. {cursor},

Espero que se encontre bem,

De forma a darmos início ao processo contratual será necessária a seguinte documentação,

* Documento de identificação do proprietário da viatura;
* Documento da viatura;
* Comprovativo de IBAN onde seja visível o titular;
* 2 contactos de emergência com respetivos nomes;

Os meus melhores cumprimentos,
```

### 7. Vision
**Assunto:** Proposta Comercial | Solução Cartrack Vision

```
Boa tarde, Sr. {cursor},

Espero que se encontre bem.

Na sequência da nossa conversa, vimos por este meio apresentar a nossa proposta comercial para a solução Cartrack Vision, integrada com a plataforma de gestão e localização de frota.

Esta solução combina videovigilância, telemática e Inteligência Artificial, proporcionando uma visão mais completa da operação e permitindo identificar automaticamente situações de risco, tais como fadiga, distração, utilização do telemóvel durante a condução, ausência de cinto de segurança, risco de colisão e saída involuntária da faixa de rodagem.

Em anexo, enviamos a nossa proposta, onde poderá consultar as três opções de solução disponíveis, respetivas características e condições comerciais:

Road Vision – Videovigilância exterior, com captura de vídeo, transmissão em direto e captura de imagem.
Dual Vision – Videovigilância exterior e do habitáculo, com as mesmas funcionalidades de captação e acompanhamento em tempo real.
Dual AI Vision – Solução mais completa, com Inteligência Artificial aplicada à monitorização do exterior e do habitáculo, funcionalidades de coaching e visão noturna.
Gostaríamos de destacar a Dual AI Vision, por ser a solução que oferece maior capacidade de prevenção e acompanhamento, permitindo reforçar a segurança dos condutores e das viaturas, reduzir comportamentos de risco e facilitar a análise de ocorrências, através da integração de vídeo, localização, gestão de frota e Inteligência Artificial.

A proposta contempla as condições de instalação, mensalidades e períodos de fidelização de cada uma das opções, sendo os valores apresentados acrescidos de IVA à taxa legal em vigor.

Ficamos inteiramente disponíveis para esclarecer qualquer questão ou prestar informações adicionais. Caso considere oportuno, teremos todo o gosto em agendar uma reunião ou demonstração, de forma a apresentar as funcionalidades da solução e perceber qual a opção que melhor se adequa às necessidades da vossa operação.

Agradecemos desde já a atenção dispensada e ficamos a aguardar o vosso feedback.

Com os melhores cumprimentos,
```

### 8. Vision para TVDE
**Assunto:** Proposta Cartrack Dual Vision – Segurança para TVDE

```
Boa tarde, Sr. {cursor},

Espero que se encontre bem.

Na sequência da nossa conversa, vimos por este meio apresentar a nossa proposta para a solução *Cartrack Dual Vision*, especialmente indicada para o setor *_TVDE_*, onde a segurança dos condutores, passageiros e viaturas assume um papel fundamental.

Integrada com a plataforma de gestão e localização de frota Cartrack, esta solução permite reforçar a segurança da operação, acompanhar ocorrências e dispor de registos de vídeo que poderão ser úteis na análise de incidentes.

A solução permite acompanhar visualmente o que acontece no exterior e no interior da viatura, contribuindo para uma maior proteção dos condutores e passageiros, bem como para uma melhor análise de eventuais incidentes.

Ficamos inteiramente disponíveis para esclarecer qualquer questão. Agradecemos a atenção e aguardamos o vosso feedback.
```
(No email, converte `*texto*` em negrito e `_texto_` em itálico. No WhatsApp mantém como está.)

### 9. Envio de contrato
**Assunto:** Contrato Cartrack – para assinatura

```
Segue contrato em anexo. Peço-lhe que assine o mais parecido possível com a assinatura que tem no documento de identificação nos locais assinalados com um X, que rubrique as restantes páginas e que me devolva todas as páginas do contrato, devidamente assinadas e rubricadas. Após o envio do contrato assinado, entrarei em contacto para agendar a instalação.

Nota: Na primeira página carece de 2 assinaturas.
```
(Acrescenta no início "Boa tarde, Sr. {cursor}," e no fim "Com os melhores cumprimentos,".)

### 10. Prospeção fria (sem anexo, não precisa de documento gerado)
**Assunto:** Maior controlo e segurança da sua frota

```
Gerir uma frota implica desafios constantes: controlar os custos de combustível, garantir uma utilização eficiente das viaturas e prevenir situações de furto ou utilização indevida.

O meu nome é Cristian e represento a Cartrack, empresa especializada em gestão e segurança de frotas.

Através da nossa plataforma de gestão e aplicação móvel, ajudamos empresas a:

* Acompanhar as viaturas em tempo real e consultar os percursos efetuados;
* Controlar quilómetros, consumos e comportamentos de condução;
* Receber alertas de segurança e detetar utilizações indevidas;
* Recuperar viaturas furtadas, com apoio 24h/365 dias e uma taxa de recuperação de mais de 90%.
* Além disso, a instalação é gratuita, realizada por técnicos certificados e adaptada à disponibilidade da sua empresa, sem comprometer a garantia das viaturas.

Faria sentido agendarmos uma breve conversa de 15 minutos para perceber se conseguimos acrescentar valor à gestão da vossa frota?

Terei todo o gosto em apresentar-lhe a solução e perceber as necessidades da vossa operação.

Com os melhores cumprimentos,
```

---

## Ordem de trabalho

1. Lê o projeto e diz-me onde vais encaixar o módulo `sharing/` (resposta curta).
2. Implementa: modelos + editor de modelos → envio pelo MiCRM → WhatsApp Web.
3. Mostra-me as versões WhatsApp simplificadas para eu aprovar.
4. Dá-me os passos de teste. Para testar no CRM usa um lead de teste: abre o email, confirma que o texto, o anexo e o destinatário ficam preenchidos, e **cancela sem enviar**.
