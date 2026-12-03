/* ============================================================
   CARTRACK — ENVIO / MODELOS DE TEXTO PREDEFINIDOS

   Modelos de email (MiCRM) e de WhatsApp, a sugestão do modelo
   conforme o documento gerado e a conversão do texto:
   - serviceFlags(): o que a proposta gerada inclui (Vision,
                     CAN-BUS, Driver ID…), para o texto falar só
                     do que foi proposto;
   - render():       substitui os marcadores e as linhas condicionais;
   - toEmailHtml():  texto -> HTML simples para o TinyMCE do CRM
                     (parágrafos, listas, links, *negrito*, _itálico_).

   Marcadores dos modelos:
     {cursor}      nome do contacto
     {Sr}          "Sr." ou "Sra." (opção Sr./Sra.)
     {lo|la}       qualquer par {masculino|feminino} segue a mesma
                   opção (ex.: "Exm{o|a}.", "tê-{lo|la}", "{o|a} encontre")
     {saudacao}    "Bom dia" / "Boa tarde" / "Boa noite" (pela hora)
     {nome}        primeiro nome do utilizador (Config.)
     {assinatura}  "Nome para assinatura WhatsApp" (Config.)
     {vision_nomes}  serviços Vision da proposta ("Dual Vision", "Road Vision e Dual Vision")
     {vision_qtd}    "duas" / "três"
     {vision_extras} "a opção de câmara extra e o sensor de porta"…
     {frota_extras}  "a identificação dos condutores (Driver ID) e a imobilização remota"…

   Linhas condicionais (no início da linha; podem juntar-se várias):
     {?dualai}texto   só se a proposta tiver Dual Vision AI
     {?!can}texto     só se a proposta NÃO tiver CAN-BUS
   Condições: can, tacografo, driverid, imobilizacao, inibicao,
   horas, bateria, road, dual, dualai, habitaculo, extracam, sensor,
   uma_vision, varias_vision, extras_vision, extras_frota,
   sirene (Trackfuel: sirene na proposta; sem proposta com Trackfuel, sim).

   Os modelos não têm assinatura com nome no email: o MiCRM
   acrescenta a assinatura automática do utilizador.

   Global exposto: CTShareTemplates
   ============================================================ */

(function (root) {
    "use strict";

    const CATEGORIES = Object.freeze({
        proposta: "Proposta",
        contrato: "Contrato",
        prospecao: "Prospeção"
    });

    const VIDEO_HOW = "https://www.youtube.com/watch?v=9cBMEpVAxuQ";

    // Linhas extra das propostas de frota (só aparecem se o serviço estiver na proposta).
    const FLEET_EXTRA_BULLETS = `{?driverid}* Identificação dos condutores através de Driver ID;
{?imobilizacao}* Imobilização remota da viatura em situações de furto;
{?inibicao}* Inibição de arranque sem identificação do condutor;
{?horas}* Controlo das horas de trabalho através da ligação ao contador de horas;
{?bateria}* Alertas de roubo de bateria ou baixa voltagem, 24 horas por dia;`;

    /* ------------------------------------------------------------
       MODELOS PREDEFINIDOS
       Alterações do utilizador ficam em shareTemplates.overrides
       (share-store.js); estes textos nunca são gravados no storage,
       por isso uma atualização da extensão não apaga edições.

       proposal: modelo de proposta cujos serviços por defeito são
                 usados quando não há proposta desse tipo preenchida.
       ------------------------------------------------------------ */

    const DEFAULTS = [
        {
            id: "tacografos",
            name: "Tacógrafos",
            category: "proposta",
            attachment: true,
            proposal: "tacografos",
            subject: "Proposta Comercial Cartrack – Gestão, Segurança de Frotas e Descarga Remota de Tacógrafos",
            email: `Exm{o|a}. {Sr} {cursor},
Conforme a nossa conversa, envio em anexo a proposta comercial da Cartrack, com a solução apresentada para a localização, segurança e gestão da sua frota, incluindo o serviço de descarga remota de tacógrafos.
Através da nossa plataforma web e aplicação móvel, poderá acompanhar e gerir as viaturas em tempo real, beneficiando de funcionalidades como:

* Localização GPS e histórico de percursos;
* Controlo de quilómetros, velocidades e estado da ignição;
* Geofences e alertas de segurança;
{?can}* Controlo de combustível e custos através de integração CANBus;
${FLEET_EXTRA_BULLETS}
* Relatórios detalhados da atividade da frota.

*Serviço de Descarga Remota de Tacógrafos*
A Cartrack disponibiliza também uma solução que permite automatizar a descarga remota dos dados dos tacógrafos e dos cartões de condutor, sem necessidade de deslocar as viaturas às instalações da empresa ou recorrer a processos manuais.
Este serviço permite:

* Realizar descargas remotas dos dados dos tacógrafos e cartões de condutor;
* Facilitar o cumprimento das obrigações legais relativas aos períodos de descarga e arquivo dos dados;
* Reduzir tarefas administrativas e deslocações desnecessárias;
* Centralizar e simplificar a gestão da informação da frota.

Desta forma, poderá poupar tempo, reduzir custos operacionais e garantir um maior controlo sobre a informação dos seus veículos e condutores.

Além disso, asseguramos instalação gratuita, realizada por técnicos certificados, no local e horário mais conveniente para a sua empresa, bem como formação e suporte permanente.
Para conhecer melhor as nossas soluções, deixo também alguns conteúdos que poderá consultar:

* Como funciona a Cartrack: ${VIDEO_HOW}
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Casos e testemunhos de clientes: https://blog.cartrack.pt/

Gostaria de saber a sua opinião sobre a proposta e perceber se a solução apresentada vai ao encontro das necessidades da sua empresa.
Estou inteiramente disponível para esclarecer qualquer questão ou agendar uma breve apresentação da plataforma, onde poderei demonstrar o funcionamento das diferentes funcionalidades.
Agradeço desde já a sua atenção e espero ter a oportunidade de trabalhar consigo e com a sua equipa.
Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Conforme falámos, envio em seguida a proposta em PDF para a gestão da sua frota, com *descarga remota de tacógrafos*.
Na nossa plataforma acompanha as viaturas em tempo real e descarrega os dados dos tacógrafos e cartões de condutor à distância, sem deslocações e dentro dos prazos legais.
{?extras_frota}A proposta inclui também {frota_extras}.
A *instalação é gratuita*, por técnicos certificados, com formação e suporte incluídos.
Como funciona: ${VIDEO_HOW}
Fico ao dispor para qualquer dúvida ou para uma breve demonstração.
{assinatura}`
        },

        {
            id: "empresas",
            name: "Empresas",
            category: "proposta",
            attachment: true,
            proposal: "standard",
            subject: "Proposta Comercial Cartrack – Gestão e Segurança de Frotas",
            email: `Exm{o|a}. {Sr} {cursor},
Conforme a nossa conversa, envio em anexo a proposta comercial da Cartrack, com a solução apresentada para a localização, segurança e gestão da sua frota.
Através da nossa plataforma web e aplicação móvel, poderá acompanhar e gerir as viaturas em tempo real, beneficiando de funcionalidades como:

* Localização GPS e histórico de percursos;
* Controlo de quilómetros, velocidades e estado da ignição;
* Geofences e alertas de segurança;
{?can}* Controlo de combustível e custos através de integração CANBus;
${FLEET_EXTRA_BULLETS}
* Relatórios detalhados da atividade da frota.

Um dos nossos principais diferenciais é a segurança: a Cartrack apresenta uma taxa de recuperação de viaturas furtadas de 98%, contando com uma sala de controlo permanente, disponível 24 horas por dia, 365 dias por ano, para acompanhamento e resposta perante situações de furto ou emergência.

Além disso, asseguramos instalação gratuita, realizada por técnicos certificados, no local e horário mais conveniente para a sua empresa, bem como formação e suporte permanente.
Para conhecer melhor as nossas soluções, deixo também alguns conteúdos que poderá consultar:

* Como funciona a Cartrack: ${VIDEO_HOW}
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Casos e testemunhos de clientes: https://blog.cartrack.pt/

Gostaria de saber a sua opinião sobre a proposta e perceber se a solução apresentada vai ao encontro das necessidades da sua empresa.

Estou inteiramente disponível para esclarecer qualquer questão ou agendar uma breve apresentação da plataforma.
Agradeço desde já a sua atenção e espero ter a oportunidade de trabalhar consigo e com a sua equipa.

Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Conforme a nossa conversa, envio em seguida a proposta em PDF para a gestão e segurança da sua frota.
{?can}Localização em tempo real, controlo de quilómetros e combustível, alertas e relatórios, na plataforma web e na app.
{?!can}Localização em tempo real, controlo de quilómetros e velocidades, alertas e relatórios, na plataforma web e na app.
{?extras_frota}A proposta inclui também {frota_extras}.
Temos uma *taxa de recuperação de 98%* das viaturas furtadas, com sala de controlo 24h/365 dias, e a *instalação é gratuita*.
Como funciona: ${VIDEO_HOW}
Fico ao dispor para esclarecer dúvidas ou agendar uma breve demonstração.
{assinatura}`
        },

        {
            id: "trackfuel",
            name: "TrackFuel",
            category: "proposta",
            attachment: true,
            proposal: "standard",
            subject: "Proposta Comercial Cartrack – TrackFuel: Segurança e Controlo de Combustível",
            email: `Exm{o|a}. {Sr} {cursor},

Conforme a nossa conversa, envio em anexo a proposta comercial da Cartrack, referente à solução TrackFuel, desenvolvida para reforçar a segurança e o controlo do combustível das suas viaturas, ajudando a prevenir situações de furto e perdas de combustível.

Através desta solução, integrada com a nossa plataforma de gestão e localização de frota, poderá beneficiar de funcionalidades como:

* Monitorização da tampa do depósito: receção de alertas sempre que a tampa do depósito é aberta;
* Controlo de combustível: deteção e emissão de alertas em situações de ganho ou perda de combustível;
* Botão de desativação temporária: permite inibir os alertas durante operações autorizadas, como abastecimentos ou intervenções;
{?sirene}* Sirene de segurança: emissão de um alarme sonoro quando a tampa do depósito é aberta numa situação de potencial furto de combustível.

A solução permite ainda acompanhar os eventos através da plataforma Cartrack, proporcionando maior visibilidade sobre as operações e ajudando a identificar situações suspeitas, reduzir perdas e proteger os ativos da sua empresa.

Um dos nossos principais diferenciais é o acompanhamento permanente: contamos com uma sala de controlo disponível 24 horas por dia, 365 dias por ano, para monitorização de alertas e apoio perante situações de furto ou emergência.

Além disso, asseguramos instalação gratuita, realizada por técnicos certificados, no local e horário mais conveniente para a sua empresa, bem como formação e suporte permanente.
Gostaria de conhecer a sua opinião sobre a proposta e perceber se a solução apresentada vai ao encontro das necessidades da sua empresa.

Estou inteiramente disponível para esclarecer qualquer questão ou agendar uma breve apresentação da solução.
Agradeço desde já a sua atenção e espero ter a oportunidade de trabalhar consigo e com a sua equipa.

Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Conforme falámos, envio em seguida a proposta em PDF da solução *TrackFuel*, para a segurança e o controlo do combustível das suas viaturas.
Recebe alertas quando a tampa do depósito é aberta e quando há ganhos ou perdas de combustível, com botão para desativar os alertas durante abastecimentos autorizados.
{?sirene}Inclui também sirene de segurança, que dispara se a tampa for aberta numa situação de potencial furto.
Tudo acompanhado na plataforma Cartrack e pela nossa sala de controlo 24h/365 dias. A *instalação é gratuita*, com formação e suporte incluídos.
Fico ao dispor para qualquer dúvida ou para uma breve apresentação.
{assinatura}`
        },

        {
            id: "carro",
            name: "Carro particular",
            category: "proposta",
            attachment: true,
            subject: "Proposta Cartrack – Soluções de Segurança e Gestão de Viatura",
            email: `{saudacao}, {Sr} {cursor},

Conforme conversado, envio em anexo a proposta detalhada para a sua viatura.
A Cartrack disponibiliza 3 soluções, que se distinguem pelas funcionalidades incluídas:

*QUICK BASE*

* Localização GPS em tempo real através da App;
* Recuperação de viatura em caso de furto, com apoio às autoridades;
* Sala de controlo 24h/365 dias;
* Plataforma com histórico de percursos, velocidades, odómetro, alertas, geofences e relatórios.

Investimento:
• 36 meses: instalação 0€ + 8,50€/mês
• 12 meses: instalação 79,90€ + 6,00€/mês

*QUICK SILVER*
Inclui todas as funcionalidades do Base, acrescidas de:

* Botão de pânico;
* CARWATCH, com proteção temporária da viatura e contacto telefónico em caso de movimento, deslocação ou ignição.

Investimento:
• 36 meses: instalação 0€ + 10,50€/mês
• 12 meses: instalação 79,90€ + 8,00€/mês

*QUICK GOLD*
Inclui todas as funcionalidades do Silver, acrescidas de:

* Imobilização remota da viatura em situações de furto ou emergência confirmadas.

Investimento:
• 36 meses: instalação 0€ + 12,50€/mês
• 12 meses: instalação 109,90€ + 9,00€/mês

Aos valores apresentados acresce IVA à taxa legal em vigor.

A instalação é realizada por técnicos certificados, normalmente em 1 a 2 horas, numa zona discreta da viatura. O equipamento tem garantia vitalícia e, em caso de troca de viatura, é possível transferi-lo para a nova viatura.

O pagamento mensal é efetuado por débito direto no primeiro dia útil de cada mês.

Para conhecer melhor a solução, deixo também alguns vídeos de apresentação:

* Como funciona a Cartrack: ${VIDEO_HOW}
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw
* Demonstração da plataforma: https://www.youtube.com/watch?v=wX2RJv-6zJM

Fico naturalmente disponível para esclarecer qualquer questão e ajudar na escolha da solução mais adequada à sua viatura.

Com os meus melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Conforme conversado, envio em seguida a proposta em PDF para a sua viatura. Em resumo (+ IVA):
*Quick Base* – 36 meses: 0€ + 8,50€/mês | 12 meses: 79,90€ + 6,00€/mês
*Quick Silver* (+ botão de pânico e Carwatch) – 0€ + 10,50€/mês | 79,90€ + 8,00€/mês
*Quick Gold* (+ imobilização remota) – 0€ + 12,50€/mês | 109,90€ + 9,00€/mês
Instalação por técnicos certificados e equipamento com garantia vitalícia.
Como funciona: ${VIDEO_HOW}
Qualquer dúvida, estou ao dispor!
{assinatura}`
        },

        {
            id: "moto",
            name: "Moto particular",
            category: "proposta",
            attachment: true,
            subject: "Proposta Cartrack – Segurança e Localização do Motociclo",
            email: `{saudacao}, {Sr} {cursor},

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

* Como funciona a Cartrack: ${VIDEO_HOW}
* Segurança Cartrack: https://www.youtube.com/watch?v=8xw6B06AXZw

Fico naturalmente disponível para esclarecer qualquer questão e ajudar na escolha da modalidade mais adequada.
A Cartrack terá todo o gosto em tê-{lo|la} como cliente.
Com os meus melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Na sequência da nossa chamada, envio em seguida a proposta em PDF para o seu motociclo (*Asset Tracker Lite*).
Inclui localização GPS na App, recuperação em caso de furto, apoio 24h e alertas de ignição, movimento, queda e bateria.
*Investimento (+ IVA):* 36 meses: 80€ + 8€/mês | 24 meses: 80€ + 11€/mês | 12 meses: 80€ + 13€/mês
Ou *instalação 0€* + 11€/mês, com fidelização de 36 meses.
Como funciona: ${VIDEO_HOW}
Teremos todo o gosto em tê-{lo|la} como cliente!
{assinatura}`
        },

        {
            id: "vision",
            name: "Vision",
            category: "proposta",
            attachment: true,
            proposal: "vision",
            subject: "Proposta Comercial | Solução Cartrack Vision",
            email: `{saudacao}, {Sr} {cursor},

Espero que se encontre bem.

{?uma_vision}Na sequência da nossa conversa, vimos por este meio apresentar a nossa proposta comercial para a solução Cartrack {vision_nomes}, integrada com a plataforma de gestão e localização de frota.
{?!uma_vision}Na sequência da nossa conversa, vimos por este meio apresentar a nossa proposta comercial para a solução Cartrack Vision, integrada com a plataforma de gestão e localização de frota.

{?dualai}Esta solução combina videovigilância, telemática e Inteligência Artificial, proporcionando uma visão mais completa da operação e permitindo identificar automaticamente situações de risco, tais como fadiga, distração, utilização do telemóvel durante a condução, ausência de cinto de segurança, risco de colisão e saída involuntária da faixa de rodagem.
{?!dualai}Esta solução combina videovigilância e telemática, proporcionando uma visão mais completa da operação, com registo de vídeo e acompanhamento das viaturas em tempo real.

{?varias_vision}Em anexo, enviamos a nossa proposta, onde poderá consultar as {vision_qtd} opções de solução apresentadas, respetivas características e condições comerciais:
{?!varias_vision}Em anexo, enviamos a nossa proposta, onde poderá consultar as características e condições comerciais da solução:

{?road}*Road Vision* – Videovigilância exterior, com captura de vídeo, transmissão em direto e captura de imagem.
{?dual}*Dual Vision* – Videovigilância exterior e do habitáculo, com captura de vídeo, transmissão em direto e acompanhamento em tempo real.
{?dualai}*Dual Vision AI* – Solução mais completa, com Inteligência Artificial aplicada à monitorização do exterior e do habitáculo, funcionalidades de coaching e visão noturna.
{?extras_vision}Como complemento, a proposta inclui ainda {vision_extras}.
{?varias_vision}{?dualai}Gostaríamos de destacar a Dual Vision AI, por ser a solução que oferece maior capacidade de prevenção e acompanhamento, permitindo reforçar a segurança dos condutores e das viaturas, reduzir comportamentos de risco e facilitar a análise de ocorrências, através da integração de vídeo, localização, gestão de frota e Inteligência Artificial.

{?varias_vision}A proposta contempla as condições de instalação, mensalidades e períodos de fidelização de cada uma das opções, sendo os valores apresentados acrescidos de IVA à taxa legal em vigor.
{?!varias_vision}A proposta contempla as condições de instalação, mensalidade e período de fidelização, sendo os valores apresentados acrescidos de IVA à taxa legal em vigor.

{?varias_vision}Ficamos inteiramente disponíveis para esclarecer qualquer questão ou prestar informações adicionais. Caso considere oportuno, teremos todo o gosto em agendar uma reunião ou demonstração, de forma a apresentar as funcionalidades da solução e perceber qual a opção que melhor se adequa às necessidades da vossa operação.
{?!varias_vision}Ficamos inteiramente disponíveis para esclarecer qualquer questão ou prestar informações adicionais. Caso considere oportuno, teremos todo o gosto em agendar uma reunião ou demonstração, de forma a apresentar as funcionalidades da solução.

Agradecemos desde já a atenção dispensada e ficamos a aguardar o vosso feedback.

Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
{?uma_vision}Na sequência da nossa conversa, envio em seguida a proposta em PDF da solução *Cartrack {vision_nomes}*, integrada com a localização Cartrack.
{?varias_vision}Na sequência da nossa conversa, envio em seguida a proposta em PDF da solução *Cartrack Vision*, com as opções {vision_nomes}.
{?!uma_vision}{?!varias_vision}Na sequência da nossa conversa, envio em seguida a proposta em PDF da solução *Cartrack Vision*.
{?road}*Road Vision*: câmara exterior, com vídeo em direto e captura de imagem.
{?dual}*Dual Vision*: câmaras no exterior e no habitáculo, com vídeo em direto.
{?dualai}*Dual Vision AI*: exterior e habitáculo com Inteligência Artificial, que deteta fadiga, distração, uso do telemóvel e risco de colisão.
{?extras_vision}Inclui ainda {vision_extras}.
Aos valores da proposta acresce IVA.
Teremos todo o gosto em agendar uma demonstração. Fico a aguardar o seu feedback!
{assinatura}`
        },

        {
            id: "vision-tvde",
            name: "Vision TVDE",
            category: "proposta",
            attachment: true,
            proposal: "tvde",
            subject: "Proposta Cartrack {vision_nomes} – Segurança para TVDE",
            email: `{saudacao}, {Sr} {cursor},

Espero que se encontre bem.

Na sequência da nossa conversa, vimos por este meio apresentar a nossa proposta para a solução *Cartrack {vision_nomes}*, especialmente indicada para o setor *_TVDE_*, onde a segurança dos condutores, passageiros e viaturas assume um papel fundamental.

Integrada com a plataforma de gestão e localização de frota Cartrack, esta solução permite reforçar a segurança da operação, acompanhar ocorrências e dispor de registos de vídeo que poderão ser úteis na análise de incidentes.

{?habitaculo}A solução permite acompanhar visualmente o que acontece no exterior e no interior da viatura, contribuindo para uma maior proteção dos condutores e passageiros, bem como para uma melhor análise de eventuais incidentes.
{?!habitaculo}A solução permite acompanhar visualmente o que acontece no exterior da viatura, contribuindo para uma maior proteção dos condutores e passageiros, bem como para uma melhor análise de eventuais incidentes.
{?dualai}Com Inteligência Artificial, deteta ainda automaticamente situações de risco como fadiga, distração ou utilização do telemóvel durante a condução.

Ficamos inteiramente disponíveis para esclarecer qualquer questão. Agradecemos a atenção e aguardamos o vosso feedback.

Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Na sequência da nossa conversa, envio em seguida a proposta em PDF da solução *Cartrack {vision_nomes}*, pensada para _TVDE_.
{?habitaculo}Câmara no exterior e no interior da viatura, integrada com a localização Cartrack: mais segurança para condutor e passageiros e registos de vídeo para analisar qualquer incidente.
{?!habitaculo}Câmara no exterior da viatura, integrada com a localização Cartrack: mais segurança e registos de vídeo para analisar qualquer incidente.
{?dualai}Com Inteligência Artificial, deteta fadiga, distração e uso do telemóvel.
Fico ao dispor para qualquer dúvida. Aguardo o seu feedback!
{assinatura}`
        },

        {
            id: "docs-empresa",
            name: "Documentos contrato empresa",
            category: "contrato",
            attachment: false,
            subject: "Cartrack – Documentação necessária para o contrato",
            email: `{saudacao}, {Sr} {cursor},
Espero que este email {o|a} encontre bem,
De forma a podermos redigir o contrato precisamos do envio da seguinte documentação:

* Documento de identificação da gerência;
* Documento das viaturas ou listagem (Matrícula; Marca; Modelo; Ano e Cor);
* Comprovativo de IBAN onde seja visível o nome da empresa;
* Código de certidão permanente;
* Indicação de endereço de email de alertas e faturação assim como contactos de emergência;

Qualquer dúvida ou questão não hesite em contactar-me,
A Cartrack terá todo o gosto em tê-los como clientes,

Os meus melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Para podermos redigir o contrato, preciso da seguinte documentação:
• Identificação da gerência
• Documentos das viaturas (ou lista: matrícula, marca, modelo, ano e cor)
• Comprovativo de IBAN com o nome da empresa e código da certidão permanente
• Email de alertas/faturação e contactos de emergência
Pode enviar por aqui ou por email. Obrigado!
{assinatura}`
        },

        {
            id: "docs-particular",
            name: "Documentos contrato particular",
            category: "contrato",
            attachment: false,
            subject: "Cartrack – Documentação para o processo contratual",
            email: `{saudacao}, {Sr} {cursor},

Espero que se encontre bem,

De forma a darmos início ao processo contratual será necessária a seguinte documentação,

* Documento de identificação do proprietário da viatura;
* Documento da viatura;
* Comprovativo de IBAN onde seja visível o titular;
* 2 contactos de emergência com respetivos nomes;

Os meus melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Para darmos início ao contrato, preciso de:
• Documento de identificação do proprietário
• Documento da viatura
• Comprovativo de IBAN onde se veja o titular
• 2 contactos de emergência (nome e número)
Pode enviar por aqui. Obrigado!
{assinatura}`
        },

        {
            id: "envio-contrato",
            name: "Envio de contrato",
            category: "contrato",
            attachment: true,
            subject: "Contrato Cartrack – para assinatura",
            email: `{saudacao}, {Sr} {cursor},

Segue contrato em anexo. Peço-lhe que assine o mais parecido possível com a assinatura que tem no documento de identificação nos locais assinalados com um X, que rubrique as restantes páginas e que me devolva todas as páginas do contrato, devidamente assinadas e rubricadas. Após o envio do contrato assinado, entrarei em contacto para agendar a instalação.

Nota: Na primeira página carece de 2 assinaturas.

Com os melhores cumprimentos,`,
            whatsapp: `{saudacao}, {Sr} {cursor}!
Envio em seguida o contrato Cartrack em PDF para assinatura.
Por favor assine nos locais marcados com *X* (o mais parecido possível com a assinatura do documento de identificação) e rubrique as restantes páginas. *Na 1.ª página são 2 assinaturas.*
Depois devolva-me todas as páginas e entro em contacto para agendar a instalação.
Obrigado!
{assinatura}`
        },

        {
            id: "prospecao",
            name: "Prospeção fria",
            category: "prospecao",
            attachment: false,
            subject: "Maior controlo e segurança da sua frota",
            email: `Gerir uma frota implica desafios constantes: controlar os custos de combustível, garantir uma utilização eficiente das viaturas e prevenir situações de furto ou utilização indevida.

O meu nome é {nome} e represento a Cartrack, empresa especializada em gestão e segurança de frotas.

Através da nossa plataforma de gestão e aplicação móvel, ajudamos empresas a:

* Acompanhar as viaturas em tempo real e consultar os percursos efetuados;
* Controlar quilómetros, consumos e comportamentos de condução;
* Receber alertas de segurança e detetar utilizações indevidas;
* Recuperar viaturas furtadas, com apoio 24h/365 dias e uma taxa de recuperação de mais de 90%.

Além disso, a instalação é gratuita, realizada por técnicos certificados e adaptada à disponibilidade da sua empresa, sem comprometer a garantia das viaturas.

Faria sentido agendarmos uma breve conversa de 15 minutos para perceber se conseguimos acrescentar valor à gestão da vossa frota?

Terei todo o gosto em apresentar-lhe a solução e perceber as necessidades da vossa operação.

Com os melhores cumprimentos,`,
            // Sem nome do contacto: na prospeção fria ainda não se sabe com quem se fala.
            whatsapp: `{saudacao}!
O meu nome é {nome} e represento a Cartrack, especialista em gestão e segurança de frotas.
Ajudamos empresas a controlar combustível, quilómetros e utilização das viaturas, com localização em tempo real e recuperação em caso de furto (apoio 24h).
A *instalação é gratuita* e adaptada à vossa disponibilidade.
Faria sentido falarmos 15 minutos para perceber se conseguimos ajudar na gestão da vossa frota?
{assinatura}`
        }
    ];

    /* ------------------------------------------------------------
       SUGESTÃO DO MODELO
       Tipos de proposta (js/proposals/proposal-templates.js):
         empresas (modelo único) -> Empresas; TrackFuel se tiver o
                                    Trackfuel; Tacógrafos se tiver a
                                    ligação ao tacógrafo
         vision                  -> Vision
         tvde                    -> Vision TVDE
       Carro / Moto particular: propostas fechadas (PDF fixo do
       modelo, em Config.), escolhidas à mão.
       Contratos (fleet / carwatch / mota):
         contrato gerado         -> Envio de contrato
         sem contrato gerado     -> Documentos contrato empresa / particular
       Sem contexto              -> Prospeção fria
       ------------------------------------------------------------ */

    const PROPOSAL_MAP = {
        standard: "empresas",
        cn5: "empresas",
        maquinas: "empresas",
        tacografos: "tacografos",
        vision: "vision",
        tvde: "vision-tvde"
    };

    /** context: { source: "proposal"|"contract"|"none", template, hasDocument, private, trackfuel , services } */
    function suggest(context = {}) {
        // Proposta de empresa com Trackfuel incluído: modelo TrackFuel.
        if (context.source === "proposal" && context.trackfuel && !/^(vision|tvde)$/.test(context.template || "")) {
            return "trackfuel";
        }

        if (context.source === "proposal") {
            const key = root.CT?.resolveTemplate ? root.CT.resolveTemplate(context.template) : context.template;

            // Empresas: tudo é serviço adicional; o texto segue o que a proposta tem.
            if (key === "standard" && (context.services || []).some(s => /tac[oó]grafo/i.test(s?.description || ""))) {
                return "tacografos";
            }

            return PROPOSAL_MAP[key] || PROPOSAL_MAP[context.template] || "empresas";
        }

        if (context.source === "contract") {
            if (context.hasDocument) return "envio-contrato";
            return context.private ? "docs-particular" : "docs-empresa";
        }

        return "prospecao";
    }

    /** O modelo de texto corresponde a este tipo de proposta? */
    // Modelos de texto das propostas de empresas (todos usam o modelo único "standard").
    const FLEET_SHARE = ["empresas", "tacografos", "trackfuel"];

    const matchesProposal = (shareId, proposalTemplate) => {
        const key = root.CT?.resolveTemplate ? root.CT.resolveTemplate(proposalTemplate) : proposalTemplate;
        return key === "standard" ? FLEET_SHARE.includes(shareId) : PROPOSAL_MAP[key] === shareId;
    };

    /* ------------------------------------------------------------
       SERVIÇOS DA PROPOSTA -> CONDIÇÕES E MARCADORES
       Lê as descrições das linhas de serviço (as do Word gerado).
       ------------------------------------------------------------ */

    function joinPt(items) {
        if (items.length <= 1) return items[0] || "";
        return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
    }

    function serviceFlags(services) {
        const descriptions = (services || []).map(service => String(service?.description || ""));
        const has = pattern => descriptions.some(text => pattern.test(text));

        const dualai = has(/dual\s*(vision\s*ai|ai\s*vision)\b/i);
        const dual = descriptions.some(text => /dual\s*vision/i.test(text) && !/\bai\b/i.test(text));
        const road = has(/road\s*vision/i);

        const vision = [road && "Road Vision", dual && "Dual Vision", dualai && "Dual Vision AI"].filter(Boolean);
        const visionExtras = [
            has(/c[aâ]mara\s*extra/i) && "a opção de câmara extra",
            has(/sensor\s*de\s*porta/i) && "o sensor de porta"
        ].filter(Boolean);
        const fleetExtras = [
            has(/driver\s*id/i) && "a identificação dos condutores (Driver ID)",
            has(/imobiliza/i) && "a imobilização remota",
            has(/inibi[cç][aã]o/i) && "a inibição de arranque"
        ].filter(Boolean);

        return {
            flags: {
                can: has(/can[\s-]*bus/i),
                tacografo: has(/tac[oó]grafo/i),
                driverid: has(/driver\s*id/i),
                imobilizacao: has(/imobiliza/i),
                inibicao: has(/inibi[cç][aã]o/i),
                horas: has(/contador\s*de\s*horas/i),
                bateria: has(/bateria/i),
                road,
                dual,
                dualai,
                habitaculo: dual || dualai,
                extracam: has(/c[aâ]mara\s*extra/i),
                sensor: has(/sensor\s*de\s*porta/i),
                uma_vision: vision.length === 1,
                varias_vision: vision.length > 1,
                extras_vision: visionExtras.length > 0,
                extras_frota: fleetExtras.length > 0
            },
            vars: {
                vision_nomes: joinPt(vision) || "Vision",
                vision_qtd: ["", "uma", "duas", "três"][vision.length] || String(vision.length),
                vision_extras: joinPt(visionExtras),
                frota_extras: joinPt(fleetExtras)
            }
        };
    }

    /* ------------------------------------------------------------
       TEXTO
       ------------------------------------------------------------ */

    /** Limpa caracteres invisíveis e gralhas conhecidas (textos colados de fora). */
    function sanitize(text) {
        return String(text ?? "")
            .replace(/[﻿​‌‍⁠]/g, "")
            .replace(/\r\n?/g, "\n")
            .replace(/\bpoder-mos\b/g, "podermos")
            .replace(/\bdar-mos inicio\b/g, "darmos início")
            .replace(/\bdar-mos\b/g, "darmos")
            .replace(/\bcontato\b/g, "contacto")
            .replace(/\bContato\b/g, "Contacto");
    }

    function greetingByHour(date = new Date()) {
        const hour = date.getHours();
        if (hour >= 5 && hour < 13) return "Bom dia";
        if (hour >= 13 && hour < 20) return "Boa tarde";
        return "Boa noite";
    }

    const CONDITION_LINE = /^((?:\{\?!?[\w-]+\})+)(.*)$/;

    /** Mantém ou remove as linhas "{?condição}…" conforme os serviços da proposta. */
    function applyConditions(text, flags = {}) {
        const lines = [];

        text.split("\n").forEach(line => {
            const match = line.match(CONDITION_LINE);
            if (!match) {
                lines.push(line);
                return;
            }

            const keep = [...match[1].matchAll(/\{\?(!?)([\w-]+)\}/g)]
                .every(([, negated, key]) => (negated ? !flags[key] : Boolean(flags[key])));

            if (keep) lines.push(match[2]);
        });

        return lines.join("\n").replace(/\n{3,}/g, "\n\n");
    }

    /**
     * Substitui os marcadores.
     * ctx: { name, title: "Sr."|"Sra.", firstName, signature, now, flags, vars }
     */
    function render(text, ctx = {}) {
        const female = ctx.title === "Sra.";
        const values = {
            vision_nomes: "Vision",
            vision_qtd: "",
            vision_extras: "",
            frota_extras: "",
            ...(ctx.vars || {}),
            cursor: ctx.name || "",
            Sr: female ? "Sra." : "Sr.",
            saudacao: greetingByHour(ctx.now),
            nome: ctx.firstName || "",
            assinatura: ctx.signature || ""
        };

        return applyConditions(sanitize(text), ctx.flags || {})
            .replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match))
            // {masculino|feminino}
            .replace(/\{([^{}|\n]*)\|([^{}|\n]*)\}/g, (_, male, fem) => (female ? fem : male))
            // Assinatura vazia: não deixa uma linha em branco no fim.
            .replace(/\n+$/, "");
    }

    /** O modelo usa o nome do contacto? */
    const usesName = template =>
        /\{cursor\}/.test(`${template?.subject || ""}\n${template?.email || ""}\n${template?.whatsapp || ""}`);

    /* ------------------------------------------------------------
       TEXTO -> HTML (corpo do email no TinyMCE do MiCRM)
       - linhas "* ", "• " ou "- "  -> lista <ul><li>
       - linha em branco            -> novo parágrafo
       - quebra simples             -> <br>
       - URLs                       -> links clicáveis
       - *negrito*  _itálico_
       ------------------------------------------------------------ */

    const escapeHtml = value => String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    function inline(text) {
        const links = [];

        // Os links ficam de fora da formatação (podem ter "_" ou "*").
        let html = escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, match => {
            const trail = match.match(/[.,;:!?)]+$/)?.[0] || "";
            const url = trail ? match.slice(0, -trail.length) : match;
            links.push(`<a href="${url}" target="_blank" rel="noopener">${url}</a>`);
            return `\u0000${links.length - 1}\u0000${trail}`;
        });

        html = html
            .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, "$1<strong>$2</strong>")
            .replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, "$1<em>$2</em>");

        return html.replace(/\u0000(\d+)\u0000/g, (_, index) => links[Number(index)]);
    }

    function toEmailHtml(text) {
        const LIST = /^\s*[*•\-]\s+(.*)$/;
        const blocks = [];
        let paragraph = [];
        let list = [];

        const flushParagraph = () => {
            if (paragraph.length) blocks.push(`<p>${paragraph.map(inline).join("<br>")}</p>`);
            paragraph = [];
        };

        const flushList = () => {
            if (list.length) blocks.push(`<ul>${list.map(item => `<li>${inline(item)}</li>`).join("")}</ul>`);
            list = [];
        };

        String(text || "").split("\n").forEach(line => {
            const item = line.match(LIST);

            if (item) {
                flushParagraph();
                list.push(item[1]);
                return;
            }

            flushList();

            if (!line.trim()) {
                flushParagraph();
                return;
            }

            paragraph.push(line.trim());
        });

        flushParagraph();
        flushList();

        // O editor do MiCRM (e muitos clientes de email) mostra os <p> sem margem:
        // a linha em branco entre parágrafos tem de ser um parágrafo vazio, como
        // fica quando se escreve à mão no CRM (Enter duas vezes).
        return blocks.join(EMPTY_PARAGRAPH);
    }

    const EMPTY_PARAGRAPH = "<p>&nbsp;</p>";

    root.CTShareTemplates = {
        CATEGORIES,
        DEFAULTS,
        suggest,
        matchesProposal,
        serviceFlags,
        sanitize,
        render,
        usesName,
        toEmailHtml,
        greetingByHour
    };

})(globalThis);
