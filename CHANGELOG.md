# Changelog

Version history moved from the README (kept in the original Portuguese).

### VERSÃO 2.33.1 — SEM AVISO DE ATUALIZAR CAMPOS FORA DO VISION

- **Propostas Word:** o pedido do Word para atualizar campos ao abrir fica só nas propostas Vision/TVDE com secções de descrição, onde serve para acertar os números de página do índice. Nas outras propostas, qualquer `updateFields` que venha do modelo é retirado antes de gerar o ficheiro, por isso o aviso não aparece.

### VERSÃO 2.33.0 — IMPORTAR LIMPA A PROPOSTA E MENU SEM REPETIDOS

- **Importar outro cliente do CRM:** ao confirmar, a proposta anterior é limpa (campos, prazo, idioma, oferta de instalação) e os serviços voltam aos de base do modelo, antes de entrarem os dados do novo cliente. "Desfazer" repõe a proposta anterior.
- **Menu "Adicionar serviço adicional":** um serviço já adicionado sai da lista e volta a aparecer quando a linha é removida (também ao desfazer). Vale para os serviços que entram sozinhos (Driver ID com a Inibição de arranque, CAN-BUS junto ao Serviço Base, Dual Vision AI com a Câmara Extra). Se já estiverem todos, o menu diz "Todos os serviços já estão adicionados".
- **Vision:** Road Vision, Dual Vision e Dual Vision AI passam a estar no menu, por isso uma câmara removida pode voltar sem limpar a proposta. Entra no lugar habitual (Base, Road, Dual, Dual AI). No Vision TVDE o menu tem Dual Vision e E-Taco Lite.

### VERSÃO 2.32.1 — DESCRIÇÕES QUE FALTAVAM E SECÇÕES SEM QUEBRAS

- **Propostas Word:** Ligação ao tacógrafo, Ligação ao contador de horas, Alerta de roubo de bateria e E-Taco Lite passam a ter secção de descrição e link ↗ na tabela (também em inglês).
- **Secções sem quebras:** cada secção de descrição fica inteira na mesma página. Se não couber no fim da página, passa toda para a seguinte, em vez de deixar o título sozinho em baixo.

### VERSÃO 2.32.0 — DESCRIÇÃO DE CADA SERVIÇO NA PROPOSTA

- **Propostas Word (frota, Vision e TVDE):** cada serviço da tabela tem agora uma secção com a sua descrição, e o nome na tabela é um link interno para ela ("Nome ↗", dica "Ver funcionalidades"; Ctrl+clique no Word). Só entram os serviços que estão na proposta, pela ordem da tabela. Linhas repetidas (ex.: várias peças Trackfuel) apontam para a mesma secção. As notas da linha ("- Requer …") não levam link.
- **Frota:** as secções novas (Driver ID, Imobilização remota, Inibição de arranque, Botão de pânico, MiFleet, Lembretes) entram depois do CAN-BUS e antes de "Faturação e Pagamentos". Base, CAN-BUS, Trackfuel, Instalação e Formação ligam às secções que já existem no modelo.
- **Vision / TVDE:** secções do Serviço Base, Road Vision, Dual Vision, Dual Vision AI, Câmara Extra e Sensor de porta antes de "RGPD e Proteção de Dados". O Word pede para atualizar campos ao abrir, para o índice ficar com os números de página certos.
- **Em inglês:** as secções e os links saem em inglês ("View features").
- Os textos estão todos em `js/proposals/proposal-service-descriptions.js`. Tacógrafo, contador de horas, alerta de bateria e E-Taco Lite ainda não têm texto: ficam sem link até ser preenchido.

### VERSÃO 2.31.0 — OFERTA DE INSTALAÇÃO (VISION)

- **Ofertar instalação:** nas propostas Vision e Vision TVDE há uma caixa "Ofertar instalação" nos dados do cliente. Ativa, o valor da instalação de cada serviço sai riscado com "**" e, por baixo de "*Aos valores apresentados…", aparece "**OFERTA de instalação para instalações no mês de <mês atual>." (em inglês: "**FREE installation for installations carried out in <month>."). A escolha fica guardada e é reposta ao limpar.

### VERSÃO 2.30.0 — PROPOSTAS EM INGLÊS

- **Mandar em inglês:** nova opção no painel "Modelo de proposta". Com ela ativa, a proposta Word (padrão, Vision e TVDE) sai em inglês: títulos, índice, tabelas, preços ("€9.00", "FREE"), saudação ("Dear Mr. …"), nome do ficheiro ("Cartrack Proposal - …") e capa da pré-visualização. A escolha fica guardada, entra no histórico e é reposta ao limpar. Texto escrito à mão nos serviços mantém-se como foi escrito.
- **Email e WhatsApp em inglês:** com "Mandar em inglês" ativo, o painel de envio usa as versões inglesas dos modelos de fábrica (assunto, email e WhatsApp), com "Dear Mr./Ms.", "Good morning/afternoon/evening", preços em "€8.50" e os serviços da proposta por extenso em inglês. Modelos criados por ti mantêm o teu texto.

### VERSÃO 2.29.0 — LINKS DA TABELA PARA AS FUNCIONALIDADES

- **Propostas Word (frota):** "Sistema Base – Localização" (e "Serviço Base + Ligação CAN-BUS") passa a ser um link interno para "Funcionalidades principais dos Serviços Cartrack de Base", e "Ligação CAN-BUS – Controlo de abastecimentos" para "Funcionalidades principais da ligação CanBus (Centralina)". Sem azul nem sublinhado: o link é indicado por um ↗ a seguir ao texto (Ctrl+clique no Word).

### VERSÃO 2.28.0 — PRÓXIMO PASSO À VISTA E TEXTOS QUE DIZEM O QUE ACONTECE

- **Próximo passo depois de gerar:** quando a proposta Word ou o contrato PDF é descarregado, aparece na barra "Proposta descarregada. Próximo passo:" com **Preparar email (MiCRM)** e **WhatsApp** (antes estavam só em "Mais"). Sai assim que mudas alguma coisa, limpas os dados ou abres o envio.
- **"Enviar" passa a "Preparar":** a extensão nunca envia sozinha, por isso os botões dizem "Preparar email (MiCRM)" e "Preparar WhatsApp", e o painel chama-se "Preparar envio".
- **Propostas de particulares (Carro / Mota)** saem de dentro de "Modelo de proposta" (não geram nenhum documento) e passam a ter um cartão próprio no **Início**, ao lado de "Mensagem".
- **Modelos de mensagem:** o botão laranja "Guardar modelo" dá lugar a um indicador discreto ("Por guardar…" / "✓ Guardado automaticamente") e a um botão pequeno **Guardar já** (Ctrl+S continua a funcionar).
- **Importar documentos:** o botão desativado "Analisar documentos" (juntar ficheiros já os analisa) só aparece quando há documentos, como **Voltar a analisar documentos**.
- **Resumo da leitura de documentos:** só mostra o que foi encontrado ("3 documentos lidos: 1 certidão, 2 DUA.") e destaca os não identificados, em vez de listar todos os tipos com zero.
- Textos todos por "tu": avisos da matrícula e do modelo no DUA, "confirma os dados" na leitura de documentos e "Indica a tipologia".
- O rótulo "Inserir a condição ao contrário…" lê-se numa só linha de texto (estava partido em colunas).

### VERSÃO 2.27.0 — TECLADO QUE NÃO SE PERDE

- **Mover serviços (▲▼) com o teclado:** depois de mover, o foco fica no mesmo botão da linha movida (ou na outra seta, se essa deixou de poder ser usada), por isso carregar várias vezes em ▲ continua a subir a mesma linha. Os botões ▲ ▼ × dizem ao leitor de ecrã qual é a linha ("Mover para cima: Sistema Base (linha 3 de 7)").
- **Janelas (Enviar, confirmações, pré-visualização do PDF):** enquanto estão abertas, o Tab só percorre a janela (do último controlo volta ao primeiro) e o painel por trás fica inativo para o teclado e os leitores de ecrã. Os avisos com Desfazer/Reabrir continuam acessíveis.
- Ao fechar o envio, o foco volta ao botão que o abriu.

### VERSÃO 2.26.0 — ERROS EXPLICADOS NO PRÓPRIO CAMPO E PROPOSTAS COM A DATA DE HOJE

- **Campos com erro:** além do contorno vermelho, aparece por baixo do campo o que está mal ("Preenche este campo.", "Data inválida: usa dd/mm/aaaa.", "Escreve a descrição do serviço."). Nos contratos, depois de carregar em Gerar, cada campo em falta mostra a mesma mensagem da lista ("Falta o NIF."…). A mensagem sai assim que o campo é corrigido e os leitores de ecrã leem-na com o campo.
- **Mensagens de erro na barra de ações** abrem logo por inteiro (antes ficavam cortadas numa linha com ▾); o mesmo para listas de avisos. As mensagens normais continuam numa linha.
- **Contrato com campos em falta:** a mensagem diz que saltou para o primeiro campo e qual é o botão que abre a lista completa (antes dizia "Vê a lista acima" com a lista fechada).
- **Data da proposta:** passa a ser a de hoje sempre que abres o painel, a menos que a tenhas escrito à mão (nesse caso fica a tua). As propostas guardadas antes desta versão passam para a data de hoje.
- **Avisos antes de gerar a proposta:** NIF português que não passa no dígito de controlo e preços com algarismos que não são reconhecidos (ex.: "15.00e") pedem confirmação, com **Gerar mesmo assim**. OFERTA, N.A e texto livre continuam aceites sem aviso.

### VERSÃO 2.25.0 — TEXTO DE ENVIO QUE NÃO SE PERDE E AVISOS QUE NÃO TAPAM OS BOTÕES

- **Enviar, fechar com texto editado:** ao fechar (×, Esc ou clique fora) depois de editar o assunto ou o texto, aparece "Mensagem fechada…" com **Reabrir**, que volta a mostrar o envio exatamente como estava. O texto fica guardado até abrires outro envio.
- **Repor texto do modelo** passa a ter **Desfazer** (volta o texto editado). Se o texto já for o do modelo, só o diz.
- **Avisos com Desfazer:** ficam 10 segundos (eram 7) e a contagem pára enquanto o rato ou o foco do teclado estiverem no aviso, para o "Desfazer" não desaparecer debaixo do cursor.
- Os avisos aparecem **por cima** da barra de ações (Gerar documento, Mais) e dos botões do envio, em vez de os taparem.
- Leitores de ecrã: os avisos são lidos através de uma região sempre presente na página (antes podiam ser ignorados).
- Corrigido: a mensagem de erro do histórico aparecia vazia.

### VERSÃO 2.24.0 — LISTAS QUE SE MOVEM EM VEZ DE SALTAR

- **Serviços da proposta, viaturas e contactos de emergência do contrato e histórico:** ao acrescentar, remover ou reordenar, as linhas que ficam deslizam para o novo lugar e as novas aparecem com um esbatimento curto, em vez de a lista saltar de uma vez.
- **Mover serviço (▲▼):** a linha movida passa por cima das outras e fica com um contorno laranja durante um instante, para se ver para onde foi.
- A linha de estado esbate-se quando muda a mensagem, para se notar o resultado mesmo quando já tinha texto. A lista de erros do contrato, a pré-visualização do modelo e a troca Email/WhatsApp no envio também aparecem com um esbatimento curto.
- Escrever num campo ou recolher um cartão não anima nada. Com o movimento reduzido do Windows, as linhas aparecem sem deslizar.

### VERSÃO 2.23.0 — CONFIGURAÇÃO INICIAL NO PAINEL E MENSAGENS SEMPRE À VISTA

- **Primeiro arranque:** em vez das duas janelas do Chrome ("Introduza o seu nome completo", "Introduza o seu número de telemóvel"), o painel mostra um cartão **Configuração inicial** com o nome e o telemóvel, uma explicação curta e o botão **Guardar e começar**. Os separadores só aparecem depois de guardar. Já não é possível cancelar e ficar com o painel vazio.
- **Assinatura (Definições):** os erros e a confirmação ("Assinatura guardada.") aparecem dentro do próprio cartão, por cima do botão. Antes iam para a linha de estado das Propostas, que não se via. O campo em falta fica marcado e recebe o foco. Enter num dos campos guarda. Ao escrever o nome, mostra o email que vai para a assinatura (nome.apelido@cartrack.com). Guardar já não salta para o Início.
- **Enviar (MiCRM/WhatsApp):** o resultado do envio e os erros ("Preenche o nome do contacto", "Indica o telemóvel"…) aparecem na barra fixa, logo por cima do botão, sem ser preciso descer até ao fim do texto.

### VERSÃO 2.22.0 — BOTÕES LEGÍVEIS NO MODO ESCURO E CONTRASTE MÍNIMO EM TODO O PAINEL

- **Modo escuro:** o botão de fechar e os separadores "Email (MiCRM)" / "WhatsApp" do painel de envio e o botão "Remover" dos contactos de emergência tinham texto escuro sobre fundo escuro (1,1:1); agora leem-se (6–8:1). O separador escolhido fica a laranja, como no modo claro. Também o "Confirmar" do aviso de viatura deixa de ficar ilegível.
- A cor laranja dos botões principais passa a ser só o estilo por omissão: qualquer botão com estilo próprio (e o tema escuro) já não é pintado por cima. O "Confirmar" das confirmações normais fica com texto escuro sobre o laranja (6:1 em vez de 2,8:1).
- **Contraste mínimo de 4,5:1** em textos cinzentos e secundários: separadores Propostas/Contratos/Definições, "Ainda não existem viaturas…", dica do seletor de documentos, "＋ sub-pontos", notas dentro dos botões ("não editável"), botão × do aviso com Desfazer, etiquetas das linhas fixas e resumo do Trackfuel no modo escuro, e a linha de estado sem tipo no modo escuro.
- **Nenhum texto abaixo de 11 px:** as notas "(clica para inserir no cursor)" nos grupos de variáveis e nos envios fixos passam de 9 px para 11 px.

### VERSÃO 2.21.0 — DADOS QUE NÃO PASSAM DE UM CLIENTE PARA OUTRO

- **Importar do CRM na proposta:** se a proposta aberta for de outro cliente (nome ou NIF diferentes), pergunta "Importar dados de X?" antes de mudar nada. Ao aceitar, nome, NIF, contacto e nº de viaturas passam a ser os do lead e aparece **Desfazer**; os serviços e preços ficam e o aviso pede para os rever. Ao abrir outro lead fora do separador Propostas, a pergunta espera até abrires Propostas.
- Mesmo cliente ou proposta vazia: o CRM só preenche os campos vazios e avisa do que é diferente (como nos contratos). Já não escreve valores vazios por cima.
- **Contratos:** ao limpar os dados, ao substituir o contrato por uma proposta de outro cliente ou ao abrir do histórico o contrato de outro cliente, os documentos da sessão e o último documento de identificação lido saem da sessão (voltam com Desfazer). Assim o "Pacote do cliente" e o modo particular nunca usam documentos do cliente anterior.
- O pacote do cliente lista os nomes dos documentos juntos ao contrato.

### VERSÃO 2.20.0 — ANIMAÇÕES DISCRETAS E CÓDIGO POSTAL AUTOMÁTICO

- **Animações:** os diálogos, a pré-visualização, o painel de partilha, o aviso com "Desfazer" e o menu **Mais** surgem e saem suavemente; a mudança de vista e os textos de ajuda têm um esbatimento curto; os botões encolhem ligeiramente ao carregar e, no Início, a seta do atalho avança ao passar o rato.
- **Movimento reduzido** (Windows com os efeitos de animação desligados): ficam apenas esbatimentos curtos e o salto para um campo em falta é imediato.
- **Contratos, código postal:** só aceita algarismos enquanto escreves e põe o hífen sozinho (0000-000), com teclado numérico. Um valor guardado com letras ou com mais de 7 algarismos fica como está.

### VERSÃO 2.19.0 — INÍCIO COM O HISTÓRICO À VISTA, ATALHOS E TEXTOS MAIS CLAROS

- **Início:** sai o cabeçalho "Workspace Cartrack / Automação documental"; os três atalhos (Nova proposta, Novo contrato, Mensagem) ficam numa linha e o **Histórico** começa logo abaixo (a meio do ecrã em vez de no fundo).
- **Atalhos de teclado:** Ctrl+Enter gera o documento da vista aberta (Word ou PDF final), Ctrl+S guarda o modelo de mensagem e "/" vai para a pesquisa do histórico. As setas ← → mudam de separador. Nenhum atalho envia nada.
- **Editor de mensagens (Definições):** os chips mostram nomes em português ("Nome do contacto", "Dual Vision AI"…) e inserem a variável por trás; novo chip **o/a** (Exm{o|a}.); condições agrupadas em Frota, Vision e Trackfuel; botão **Pré-visualizar com uma proposta de exemplo** que mostra o texto preenchido enquanto escreves.
- Enviar mensagem: se a ficha do lead não estiver aberta no MiCRM, o aviso aparece logo ao abrir (por cima do botão) em vez de só depois do clique. As caixas de texto crescem com o texto (sem scroll dentro do scroll).
- Contratos: "Gerar PDF final · não editável" escrito no botão; no menu Mais, "Pré-visualizar o PDF final" passa para primeiro e "Gerar PDF editável · campos preenchíveis".
- Textos: "Config." passa a **Definições**; "Mota particular" igual em propostas e contratos; "Dados do cliente" e "Importar dados do CRM" iguais nas duas vistas; dica do tipo de cliente sem NIF reescrita; o aviso de gravação automática aparece uma só vez.
- Tipografia e toque: botões e campos com a mesma letra do resto do painel; nenhum texto abaixo de 11 px; chips e caixas de seleção com área de toque maior; botões "Adicionar…" mais leves (contorno tracejado); menos cartões dentro de cartões.
- Acessibilidade: separadores com `aria-current` (em vez de `aria-selected` inválido); o estado das secções do contrato ("faltam 4") deixa de ser lido como parte do título.

### VERSÃO 2.18.0 — NADA SE PERDE SEM AVISO E BOTÕES MAIS LEGÍVEIS

- **Modelos de mensagem (Config.) guardados automaticamente** enquanto escreves, como o resto do painel: mudar de separador, de modelo ou fechar o painel já não faz perder o texto editado. "Repor predefinido" continua a apagar as alterações a um modelo predefinido; "Guardar modelo" continua a funcionar.
- **Limpar proposta, Limpar dados do contrato e Apagar do histórico deixam de pedir confirmação** e mostram um aviso com **Desfazer** (repõe exatamente o que estava guardado).
- Confirmações que fazem perder dados (Repor ou Eliminar modelo, Substituir o contrato ou a proposta aberta) com botão e ícone vermelhos; as restantes continuam laranja.
- Botões laranja com texto escuro (contraste 6,1:1 em vez de 2,8:1) e contorno de foco num laranja mais escuro. Textos cinzentos secundários e o laranja dos títulos mais escuros no tema claro (todos acima de 4,5:1).
- Contratos: quando gerar falha, a lista de pendentes fica fechada (abre com um clique, no máximo 30% da altura), a mensagem passa a "Não é possível gerar: faltam N campos" e o cursor vai para o primeiro campo em falta. A barra passa de ~315 px para ~126 px. Os avisos aparecem mais discretos que os erros.
- Contagens com as mesmas palavras antes e depois de tentar gerar ("Faltam N campos · N avisos", "faltam N" nas secções); só a cor muda.
- Histórico: um nome de cliente muito comprido fica cortado com "…" em vez de alargar o painel e esconder os botões.

### VERSÃO 2.17.0 — HISTÓRICO DE DOCUMENTOS E PAINEL MAIS ARRUMADO

- **Histórico** no Início (substitui o bloco "Área de trabalho"): cada proposta Word ou contrato PDF gerado fica guardado (chave nova `history` no armazenamento local, no máximo 100 entradas) com o tipo, o modelo, o cliente, o NIF, o n.º de viaturas, a data/hora, o lead do CRM e o formulário completo nesse momento (o ficheiro gerado não é guardado). Pesquisa por cliente ou NIF. Em cada entrada: **Abrir** (repõe o formulário e abre a vista certa; pergunta antes se isso substituir dados que ainda não foram gerados), **Gerar de novo** e **Apagar** (com confirmação). Gerar de novo o mesmo formulário só atualiza a data da entrada. Nenhuma chave existente foi alterada.
- **Barra de ações fixa muito mais pequena** (cerca de 90 px em vez de 240–296 px a 400 × 760): um botão principal e um menu **Mais ▾** com Pré-visualizar, Criar contrato / Pacote do cliente, Gerar PDF editável, Enviar pelo CRM e Enviar por WhatsApp. A mensagem de estado ocupa uma linha; um clique mostra-a inteira.
- "Limpar proposta" e "Limpar dados" saem da barra fixa e passam para o fundo do formulário (com a mesma confirmação).
- Contratos: antes da primeira tentativa de gerar, a barra e as secções mostram "Faltam N campos" em tom neutro; só depois de tentar gerar passam a "erros".
- "Gerar contrato comprimido" passa a **Gerar PDF final** e "Gerar contrato editável" a **Gerar PDF editável** (no menu Mais).
- A navegação principal fica sempre no topo (em Config. aparecia no fundo).
- Textos de ajuda mais curtos: uma frase por secção e o resto num ícone ⓘ que expande (Serviços e preços, Condições do contrato, Importar documentos, Contactos de emergência, formatação do email).
- Editor de mensagens (Config.): as variáveis passam a etiquetas clicáveis que inserem a variável no cursor (explicação na dica). As condições (`{?can}`…) entram no início da linha e há a opção "se não tiver" (`{?!…}`).
- Ícones num só estilo (traço, cor do texto) em vez da mistura de emojis 🚗 🏍️ e símbolos ▤ ▣ ⚙.
- Cabeçalhos das secções que recolhem com área de clique de 32 px.

### VERSÃO 2.16.3 — PROPOSTAS WORD LEVES, NÚMEROS IGUAIS NOS MODELOS E CORREÇÕES

- **Propostas Word com menos de 1 MB** (antes ~55 MB): o .docx é gravado com compressão (DEFLATE) e sem a miniatura `docProps/thumbnail.emf` (~54 MB), que também foi retirada dos três modelos (a extensão fica mais leve). Os ficheiros abrem normalmente no Word.
- Números da Cartrack iguais nos três modelos: 24 países, 2.100.000 viaturas, 90.000 viaturas em Portugal e 12.000 clientes. O modelo Frota (que dizia 23 / 2.800.000 / 100.000 / 18.000) foi corrigido e os números passam a estar só em `js/core/catalog.js` (`COMPANY_STATS`): o gerador escreve-os em cada proposta.
- Capa das propostas: nomes compridos já não são cortados (ex.: "Marco & Fernandes - Combustíveis, Lda."). A letra diminui até caber numa linha (mínimo 10 pt); um nome ainda maior passa para duas linhas e a caixa cresce (as caixas de baixo descem).
- Contrato "comprimido": os campos achatados deixam de gerar XObjects sem `/Subtype` (o pdftotext avisava "XObject subtype is missing or wrong type"). O preenchimento fica igual.
- Contratos, cartão da viatura: escrever a marca e carregar em Tab já não faz perder o cursor (o modelo escrito a seguir desaparecia). O cartão só é redesenhado depois de o foco mudar e o foco volta ao mesmo campo da mesma viatura.
- Nomes de ficheiro sem pontos nem espaços no fim ("… Lda.docx" em vez de "… Lda..docx").

### VERSÃO 2.16.2 — CÓDIGO EM INGLÊS E README TÉCNICO

- Comentários, nomes de funções e variáveis e mensagens de consola passam a inglês; os textos para o utilizador e as chaves dos dados guardados mantêm-se em português.
- README reescrito em inglês, mais curto e técnico; o histórico de versões passa para este ficheiro.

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
