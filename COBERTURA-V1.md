# Cobertura do Judô Quiz V1

Revisão de 16/12/2026 na branch Git `test`. Fonte de negócio em [Requisitos 1.2](JudoQuiz_Requisitos_v1.2.docx), seções 14, 16 e 17. Fonte visual na direção A do [guia](https://www.figma.com/design/J82GabYdCCqOYJvAIneZUy/JudoQuiz?node-id=34-160), na [matriz](https://www.figma.com/design/J82GabYdCCqOYJvAIneZUy/JudoQuiz?node-id=27-1333) e nos [roteiros](https://www.figma.com/design/J82GabYdCCqOYJvAIneZUy/JudoQuiz?node-id=25-7913). Inventário da página 14:7 em leitura, com 202 pares conferidos por ID e formato. As 13 divisões de seção ficam fora da contagem. A página 14:8 orienta as associações. Para os estados sem vínculo direto, a tabela indica o requisito do fluxo correspondente.

## Entrega funcional e limites

|Requisitos|Comportamento entregue|Evidência e alcance|
|---|---|---|
|RN01, RN04, CTA-01 a CTA-04, D01|Cadastro convencional, perfil de estudo separado, credenciais e foto, graduação declarada, pedido e decisão docente, papel administrativo independente.|U, I, B. O transporte Resend foi testado com servidor HTTP local. O código de uso único expira em 30 min. Sem credenciais de envio a API indica indisponibilidade. Entrega real pendente.|
|TUR-01 a TUR-05, ALU-01 a ALU-03, CA-01, D01|Turmas convencionais, código e link revogáveis, convites, entrada com análise e papel por turma. Dez permissões individuais por auxiliar. Apenas o responsável gerencia a delegação e o ciclo da turma.|I, B. Testes de acesso direto recusam alterações de aluno, de professor aluno em outra turma e de auxiliar sem o direito. O navegador confere os dez valores, altera um e recarrega.|
|CTA-05, RN05, D03, CA-02|Arquivo reversível, transferência com aceite ou recusa e auditoria, saída, remoção e exclusão. A confirmação exige senha e conferência da lista de turmas. Encerramento das abertas com as respostas disponíveis. Mantém as entregas dos demais alunos.|I, B. Inclui conta com turma arquivada e transferência pendente, saída de uma entre duas turmas, remoção com tentativa aberta, aceite seguido de exclusão pelo sucessor, cancelamento por Escape e consulta da entrega preservada.|
|RN02, RN03, EST-01 a EST-05, JOG-01, CA-05, D02|Quatro opções, texto, imagem e vídeo. Conteúdo obrigatório cumulativo no oficial da faixa atual, treino com filtros e extras, estudo de outras faixas sem pontos. Nota independente do saldo. Finalização transacional com trava e reenvio idempotente.|U, I, B. Todos os limites de entrada e proteção, amarela em 1.280 e 1.279, piso zero, duas entregas simultâneas, abandono, pausa repetida e disputa com expiração. O teste simula a passagem das horas no banco. Player e repetição cobertos por U.|
|EST-06, HIS-01 a HIS-03, CA-04|Filtros no histórico, duração, nota, pontos efetivos, revisão por erro ou completa, favoritos e relato ligados à versão respondida.|I, B. Consulta limitada às 100 tentativas mais recentes. A correção é ensaiada em transação revertida. A revisão consulta o conteúdo guardado com a tentativa.|
|RN06, BIB-01, ALU-10|Catálogo FMJ por faixa, consulta cumulativa, separação dos complementos no estudo e acompanhamento da faixa virtual.|Parcial. Programa FMJ atual e graduação real autodeclarada. Sem gestão de múltiplos programas, linha do tempo presencial ou registro presencial docente. U cobre o conteúdo e os filtros.|
|SIM-01 a SIM-06, ALU-05 a ALU-07, CA-03|Banco oficial, seleção, rascunho editável, duplicação, prévia, destinatários, regras de acesso e de nota, publicação, prazo, encerramento e arquivo. Histórico e revisão protegidos pelo servidor.|I, B. Terceira tentativa recusada após duas entregas, gabarito retido inclusive nos detalhes e depois liberado. O Chrome percorre uma atividade e o teste HTTP verifica as regras adicionais. Não há banco pessoal.|
|REL-01, REL-02, REL-04|Entregas, pendências, resultado por tentativa, abaixo da meta, comentários, nota considerada e consulta individual condicionada às permissões.|I, B. A média das entregas usa a nota considerada segundo SIM-05. Há filtro de pendências e de alunos abaixo da meta. Comparações históricas entre turmas, indicadores por questão e comparações anônimas permanecem fora da V1.|
|ADM-01 a ADM-05|Aprovação docente, concessão e revogação administrativa com justificativa, suspensão e reativação, rascunhos e versões de questões, tratamento de relatos, referências, métricas básicas e auditoria. Consulta das regras.|I, B para a aprovação. ADM-02 permite localizar demonstrações, conferir fontes e usos, editar trechos e exigir autoria, licença e autorização nas novas publicações. ADM-03 consulta a FMJ vigente. Sem hospedagem de novos arquivos, gestão de outras federações ou fluxo de revisão de mídia compartilhada da D09.|
|CA-06 a CA-10, RN07 em diante, D04 em diante|Escopo futuro. Sem acesso infantil, supervisão familiar, avaliação presencial, biblioteca avançada, gamificação avançada, Premium ou cobrança.|Sem decisão adicional de produto.|

## Escolhas e divergências

- A seção 17 prevalece sobre os valores provisórios do README e sobre números ilustrativos dos quadros. D01 começa com seis direitos ativos e quatro inativos. Remover alunos, ler respostas individuais, editar turma e convidar docentes começam desligados. A transferência requer outro docente autorizado que não seja aluno ativo da mesma turma. Quem transfere pode escolher continuar como auxiliar.
- D02 usa a tabela de código e a faixa persistida, inclusive em atualizações de bases antigas. A branca virtual inicia com o conjunto Branca/Cinza. O estudo autenticado aceita de 1 a 100 questões, com aviso de disponibilidade. São enviados sinais de presença a cada 30 s na tela ativa. A pausa explícita fixa a interrupção imediatamente. Na ausência de sinal, o servidor calcula a interrupção 90 s após o último sinal. Só o oficial recebe a janela fixa de 24 h. A API agenda a expiração e regulariza pendências ao reiniciar.
- Atividades usam o menor prazo entre duração e data final. A opção de pausa permite sair mantendo o relógio ativo. Para várias turmas a API cria rascunhos independentes na mesma transação, com publicação por turma. Para pessoas específicas a seleção é feita dentro da turma. A nota considerada por aluno segue a regra escolhida no simulado. A comparação entre turmas fica fora da V1.
- A visão do aluno não recebe o gabarito de atividade antes da liberação. O modo conectado exclui do pacote as questões, gabaritos e explicações. Os módulos locais estão bloqueados no Vite nesse modo. A prática conectada revela a correção de cada questão depois da escolha. O visitante tem até uma hora na sessão em memória do processo. O modo independente exige respostas locais. Não há garantia de sigilo para questões já estudadas ou distribuídas no modo independente. O modo local sem API mantém estudo e resultados locais, sem alterar contas. Nenhum vídeo foi publicado.
- O Figma orienta as rotas e os estados. A implementação usa formulários agrupados, seções expansíveis e um diálogo compartilhado. Sucessos, erros e pausas podem aparecer em linha. O inventário completo não equivale a validação visual de cada variante. As telas internas de gestão, edição e turmas ainda têm diferenças de composição e navegação. Não houve alteração no Figma nem nos requisitos.

## Execução e evidências

Ambiente inicial com 25 testes, compilação normal, Pages e integração local aprovados. Foram mantidos os arquivos locais existentes, incluindo os ainda sem rastreamento. Sem instalação adicional. Consulte o [README](README.md) para os comandos e a recuperação.

|Verificação|Resultado observado|
|---|---|
|U · `pnpm test`|45 testes em 9 arquivos do Vitest.|
|`pnpm test:offline`|Pages sem API em localhost, com requisições externas da aplicação bloqueadas. Confere a entrada da V1 em quatro larguras, requisitos anteriores, início de simulado, treino por tema, correção, revisão e recarga no Chrome. Também confere a abertura de um par no índice visual.|
|`pnpm build` e `pnpm build:pages`|TypeScript e Vite nos dois modos. Pages mantém base /Judoquiz/ e navegação por hash.|
|`pnpm test:connected`|Normal e Pages com API. Verifica ausência dos módulos de respostas e das 242 explicações nos arquivos JavaScript.|
|`pnpm test:upgrade`|PostgreSQL local. Instalação vazia e atualização de 001 populada com dados sintéticos em esquemas temporários com rollback.|
|`pnpm db:migrate` e `pnpm db:neon`|002 e 003 aplicadas. Repetição sem migrações pendentes. A origem só foi consultada. Banco judoquiz, schema public, branch isolada br-nameless-water-becqh7xf.|
|I · `pnpm test:db` e `pnpm test:neon`|[Integração HTTP](server/integration.ts) com PostgreSQL real, dados sintéticos e verificação de destino.|
|B · `pnpm test:browser`|[Chrome com Playwright](test/v1-browser.mjs), API e banco locais. Administrador, professor, auxiliar e aluno. Recarregamentos, teclado, diálogos e verificações de largura e área útil. [Capturas sintéticas](output/playwright/v1/).|

As skills figma-design-to-code e figma-use orientaram inspeção de estrutura, estilos, capturas e ligações por amostragem, em leitura. Impeccable e design-taste-frontend orientaram tipografia, contraste, foco, formulários e alvos de toque. Foram mantidas Lora e Inter da direção A. Neon e neon-postgres orientaram o isolamento, a verificação de papéis e o uso de TLS. Supabase-postgres-best-practices orientou índices, transações, privilégios e concorrência no PostgreSQL do Neon. Playwright orientou a execução no Chrome.

|Par de referência|Dimensões originais de desktop e celular|Evidência e revisão|
|---|---|---|
|LOG01|1440×900 e 390×844|login · identidade, campos e arte lateral adaptada|
|TUR01|1440×956 e 390×1012|matricula · vínculo real e acesso às atividades|
|PRO16|1440×1124 e 390×1280|permissoes · dez opções e ações na parte inferior|
|ALU10|1440×1131 e 390×1353|faixas · tabela de três colunas e proteção|
|REL01|1440×949 e 390×1129|entregas · busca e resultados por aluno|
|HIS03|1440×931 e 390×1039|historico · datas, filtros e botão de aplicação|
|MOD01|larguras 490 e 350|exclusao · foco inicial no cancelamento e Escape|

A revisão estrutural de 16/12 abrange os 202 pares da referência. O [inventário de verificação](test/figma-v1.json) registra para cada código duas sequências com ID, largura, altura, tamanhos de texto em pixels e quantidade de nós com interações. O exame de estrutura e textos abrangeu os 404 quadros. Há 172 PNGs, incluindo 80 pares com evidências nos dois formatos. A inspeção por captura é amostral. O [índice visual](output/playwright/v1/index.html) associa arquivos locais e referências. Nas linhas sem imagem ainda falta comparar a renderização daquele estado específico.

Também há verificações a 360 e 834 px. O teste reserva espaço para a barra móvel e falha se o conteúdo principal a sobrepuser ou ultrapassar a largura. As capturas são evidências da aplicação, sem comparação automatizada de pixels. A captura da atividade pode incluir o player ainda em preparação.

## Inventário por par

D e C são links para capturas desktop e celular do fluxo correspondente. Algumas imagens exercitam estados equivalentes com dados sintéticos diferentes do exemplo do Figma. B indica passagem pelo fluxo no Chrome. U e I vinculam as suítes do domínio, sem afirmar teste isolado de cada estado. Um traço indica ausência de operação ou teste específico. Operações relativas a `/api`. Os nomes das tabelas omitem `judoquiz_` ou `jq_`. As linhas de documentação correspondem aos roteiros do protótipo.

|Quadro|Nome|Desktop|Celular|Tipo|Requisito ou grupo|Fluxo|Rota ou estado|Operação|Persistência|Teste|Situação|
|---|---|---|---|---|---|---|---|---|---|---|---|
|PUB01|Prepare-se para a próxima faixa|18:28|18:71|rota|EST-01|Início|/|—|—|B|Captura [D](output/playwright/v1/inicio-1440.png) + [C](output/playwright/v1/inicio-390.png)|
|PUB02|Como funciona|18:114|18:162|rota|EST-01|Início|/como-funciona|—|—|B|Captura [D](output/playwright/v1/funcionamento-1440.png) + [C](output/playwright/v1/funcionamento-390.png)|
|LOG01|Entrar|18:209|18:254|rota|CTA-02|Acesso|/conta|POST sessions|sessions|U, I, B|Captura [D](output/playwright/v1/login-1440.png) + [C](output/playwright/v1/login-390.png)|
|LOG02|Recuperar acesso|18:298|18:335|rota|CTA-02|Acesso|/recuperar|POST recover|reset, accounts|I, B|Captura [D](output/playwright/v1/recuperar-1440.png) + [C](output/playwright/v1/recuperar-390.png)|
|LOG03|Confira seu e-mail|18:371|18:410|componente|CTA-02|Acesso|/recuperar|POST recover|reset, accounts|I|Resend · teste isolado|
|LOG04|Redefinir senha|18:448|18:489|componente|CTA-02|Acesso|/recuperar|POST reset|reset, accounts|I, B|Captura [D](output/playwright/v1/LOG04-1440.png) + [C](output/playwright/v1/LOG04-390.png)|
|AUT01|Criar conta|18:529|18:577|componente|CTA-01|Cadastro|/conta|POST accounts|accounts, profiles|I, B|Captura [D](output/playwright/v1/AUT01-1440.png) + [C](output/playwright/v1/AUT01-390.png)|
|AUT02|Como vai usar o JudoQuiz?|18:624|18:664|componente|CTA-01|Cadastro|/conta|POST accounts|accounts, profiles|I|Componente compartilhado|
|AUT03|Seu perfil de estudo|18:703|18:751|componente|CTA-03|Cadastro|/conta|POST profile|accounts|I|Componente compartilhado|
|AUT04|Solicitar acesso docente|18:798|18:839|componente|CTA-04, D01|Cadastro|/conta|POST teacher|teacher|I, B|Passagem no Chrome|
|AUT05|Solicitação enviada|18:879|18:916|estado|CTA-04|Cadastro|/conta|POST teacher|teacher|I|Componente compartilhado|
|ALU00|Bem-vindo ao dojô|19:408|19:483|rota|CTA-03|Perfil|/|GET profile, attempts/open|accounts, attempts|I, B|Captura [D](output/playwright/v1/ALU00-1440.png) + [C](output/playwright/v1/ALU00-390.png)|
|ALU01|Simulado de faixa amarela|19:545|19:615|componente|RN03|Perfil|/simulado/:gradeId|POST attempts/availability|bank|I|Componente compartilhado|
|ALU02|Minha conta|19:681|19:763|rota|CTA-03|Perfil|/conta|GET profile, PATCH me|accounts|U, I, B|Captura [D](output/playwright/v1/conta-1440.png) + [C](output/playwright/v1/conta-390.png)|
|ALU03|Editar perfil|19:832|19:913|estado|RN02, CTA-03, ALU-10|Perfil|/conta?editar=1|POST profile, PATCH me|accounts|I, B|Captura [D](output/playwright/v1/ALU03-1440.png) + [C](output/playwright/v1/ALU03-390.png)|
|ALU04|Segurança|19:981|19:1050|estado|CTA-02|Perfil|/conta?seguranca=1|GET profile, PATCH me|accounts|U, I, B|Captura [D](output/playwright/v1/seguranca-1440.png) + [C](output/playwright/v1/seguranca-390.png)|
|ALU05|Excluir minha conta|19:1106|19:1174|componente|CTA-05, D03|Perfil|/conta|GET profile, DELETE me|accounts, classes, attempts|I, B|Passagem no Chrome|
|ALU06|Papéis e acessos|19:1229|19:1294|componente|RN01, CTA-01|Perfil|/conta|GET profile, POST teacher|accounts, teacher|I, B|Captura [D](output/playwright/v1/ALU06-1440.png) + [C](output/playwright/v1/ALU06-390.png)|
|ALU07|Faixa virtual|19:1346|19:1417|estado|RN02, ALU-10, CA-05|Perfil|/minha-faixa|GET me, attempts|accounts, attempts, progression.ts|U, I, B|Captura [D](output/playwright/v1/ALU07-1440.png) + [C](output/playwright/v1/ALU07-390.png)|
|HIS01|Meu histórico|19:1475|19:1553|rota|HIS-01, CA-02|Histórico|/historico|GET attempts|attempts|I, B|Captura [D](output/playwright/v1/tentativas-1440.png) + [C](output/playwright/v1/tentativas-390.png)|
|HIS02|Detalhes da tentativa|19:1618|19:1690|rota|HIS-02|Histórico|/resultado/:id|GET attempts/:id|attempts|I|Componente compartilhado|
|HIS03|Filtrar histórico|19:1749|19:1916|estado|HIS-01|Histórico|/historico?filtrar=1|GET attempts|attempts e filtros na URL|I, B|Captura [D](output/playwright/v1/historico-1440.png) + [C](output/playwright/v1/historico-390.png)|
|OK01|Dados atualizados|19:2070|19:2129|estado|CTA-03|Sucesso|/conta|GET profile, PATCH me|accounts|U, I|Componente compartilhado|
|EST01|Escolha a faixa|19:2175|19:2317|rota|EST-01|Estudo|/faixas|POST attempts/availability, attempts|bank, attempts|U, I, B|Captura [D](output/playwright/v1/EST01-1440.png) + [C](output/playwright/v1/EST01-390.png)|
|EST02|Simulado oficial|19:2446|19:2526|rota|RN03, EST-01, EST-02|Estudo|/simulado/:gradeId|POST attempts/availability, attempts|bank, attempts|U, I, B|Passagem no Chrome|
|EST03|Treino livre|19:2593|19:2678|rota|RN03, EST-01, EST-02, EST-04, BIB-01|Estudo|/treino|POST attempts/availability, attempts|bank, attempts|U, I, B|Captura [D](output/playwright/v1/EST03-1440.png) + [C](output/playwright/v1/EST03-390.png)|
|EST04|Simulado inicial|19:2750|19:2818|componente|EST-03|Estudo|/simulado/:gradeId|POST attempts/availability, attempts|bank, attempts|U, I, B|Captura [D](output/playwright/v1/EST04-1440.png) + [C](output/playwright/v1/EST04-390.png)|
|EST05|Estudo em outra faixa|19:2873|19:2941|componente|CA-05|Estudo|/simulado/:gradeId|POST attempts/availability, attempts|bank, attempts|U, I, B|Captura [D](output/playwright/v1/EST05-1440.png) + [C](output/playwright/v1/EST05-390.png)|
|EST06|Filtrar categorias|19:2996|19:3076|componente|EST-02|Estudo|/treino, estudo de outra faixa|POST attempts/availability, attempts|bank, attempts|U, I|Componente compartilhado|
|EST07|Simulado oficial|19:3143|19:3211|componente|EST-01|Estudo|/simulado/:gradeId|POST attempts/availability, attempts|bank, attempts|U, I|Componente compartilhado|
|BIB01|Requisitos da amarela|19:3266|19:3337|componente|RN06, ADM-03|FMJ|/requisitos?faixa=…|—|content.ts|U|Componente compartilhado|
|BIB02|Requisitos anteriores|19:3395|19:3456|componente|BIB-01|FMJ|/requisitos?faixa=…&anteriores=1|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB02-1440.png) + [C](output/playwright/v1/BIB02-390.png)|
|QZ01|Qual técnica de projeção é demonstrada?|19:3504|19:3556|estado|EST-03, EST-04|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ02|Qual técnica de projeção é demonstrada?|19:3608|19:3666|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ07|Qual técnica de projeção é demonstrada?|19:3724|19:3783|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ03|Qual saudação é mostrada na imagem?|19:3842|19:3887|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I, B|Captura [D](output/playwright/v1/QZ03-1440.png) + [C](output/playwright/v1/QZ03-390.png)|
|QZ04|Qual saudação é mostrada na imagem?|19:3932|19:3983|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ11|Qual saudação é mostrada na imagem?|19:4034|19:4086|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ05|O que significa Sensei?|19:4138|19:4184|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ06|O que significa Sensei?|19:4230|19:4282|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ12|O que significa Sensei?|19:4334|19:4387|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ08|O que significa Sensei?|19:4440|19:4483|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ09|Qual saudação é mostrada na imagem?|19:4526|19:4571|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ10|Qual técnica de projeção é demonstrada?|19:4616|19:4678|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ13|O que significa Sensei?|19:4740|19:4789|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ14|O que significa Sensei?|19:4838|19:4888|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ15|Qual saudação é mostrada na imagem?|19:4938|19:4989|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ16|Qual saudação é mostrada na imagem?|19:5040|19:5092|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ17|Qual técnica de projeção é demonstrada?|19:5144|19:5212|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ18|Qual técnica de projeção é demonstrada?|19:5280|19:5349|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|RES01|Resultado do simulado|19:5418|19:5491|estado|RN02, HIS-02, JOG-01|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I, B|Captura [D](output/playwright/v1/RES01-1440.png) + [C](output/playwright/v1/RES01-390.png)|
|RES02|Resultado do estudo|19:5551|19:5615|estado|HIS-02|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Componente compartilhado|
|RES03|Resultado do simulado|19:5666|19:5733|estado|HIS-02|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Componente compartilhado|
|RES04|Primeira rodada|19:5787|19:5854|estado|HIS-02|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Estado simplificado|
|RES05|Resultado do simulado|19:5908|19:5975|estado|HIS-02|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Componente compartilhado|
|REV01|Revisão de respostas|19:6029|19:6100|componente|EST-06, HIS-03, CA-04|Revisão|/resultado/:id?revisao=todas|GET attempts/:id|attempts.deck, result|I, B|Captura [D](output/playwright/v1/REV01-1440.png) + [C](output/playwright/v1/REV01-390.png)|
|REV02|Revisão de erros|19:6158|19:6230|componente|HIS-03|Revisão|/resultado/:id?revisao=erros|GET attempts/:id|attempts.deck, result|I|Componente compartilhado|
|TUR01|Minhas turmas|20:2721|20:2796|rota|ALU-02|Matrícula|/turmas|GET classes|classes, members|I, B|Captura [D](output/playwright/v1/matricula-1440.png) + [C](output/playwright/v1/matricula-390.png)|
|TUR02|Entrar em turma|20:2858|20:2924|componente|ALU-01|Matrícula|/turmas|POST classes/join|classes, members|I, B|Captura [D](output/playwright/v1/TUR02-1440.png) + [C](output/playwright/v1/TUR02-390.png)|
|TUR03|Pedido enviado|20:2977|20:3038|estado|ALU-02|Matrícula|/turmas|POST classes/join|classes, members|I, B|Captura [D](output/playwright/v1/TUR03-1440.png) + [C](output/playwright/v1/TUR03-390.png)|
|TUR04|Matrícula aprovada|20:3086|20:3145|estado|ALU-02|Matrícula|/turmas|GET classes|classes, members|I|Componente compartilhado|
|TUR05|Turma de terça|20:3191|20:3258|componente|ALU-05|Matrícula|/turmas|GET classes|classes, members|I, B|Passagem no Chrome|
|TUR06|Convites recebidos|20:3312|20:3374|componente|ALU-01|Matrícula|/turmas|POST classes/:id/accept ou reject|classes, members|I, B|Captura [D](output/playwright/v1/TUR06-1440.png) + [C](output/playwright/v1/TUR06-390.png)|
|TUR07|Convite por link|20:3423|20:3485|componente|ALU-01|Matrícula|/turmas?codigo=…|POST classes/join|classes, members|I, B|Passagem no Chrome|
|TUR08|Turma de terça|20:3534|20:3604|componente|ALU-05|Matrícula|/turmas|GET classes|classes, members|I|Componente compartilhado|
|TUR09|Turma de sábado|20:3661|20:3720|componente|RN01, RN04, CA-01|Matrícula|/turmas|GET classes|classes, members|I|Componente compartilhado|
|TUR10|Turma de terça|20:3766|20:3831|componente|ALU-05|Matrícula|/turmas|GET classes|classes, members|I|Componente compartilhado|
|TUR11|Solicitação recusada|20:3883|20:3942|estado|ALU-02|Matrícula|/turmas|GET classes|classes, members|I|Componente compartilhado|
|ATV01|Exame de faixa amarela|20:3988|20:4051|estado|RN03, EST-01, EST-05, ALU-05, SIM-04|Atividade|/turmas|POST classes/:id/start|activities, attempts|I, B|Captura [D](output/playwright/v1/ATV01-1440.png) + [C](output/playwright/v1/ATV01-390.png)|
|ATV02|Qual técnica de projeção é demonstrada?|20:4101|20:4163|estado|ALU-06|Atividade|/quiz/:id|PATCH attempts/:id|attempts|I, B|Captura [D](output/playwright/v1/atividade-1440.png) + [C](output/playwright/v1/atividade-390.png)|
|ATV07|Qual técnica de projeção é demonstrada?|20:4225|20:4287|estado|ALU-06|Atividade|/quiz/:id|PATCH attempts/:id|attempts|I|Componente compartilhado|
|ATV03|Entregar atividade?|20:4349|20:4413|diálogo|ALU-06|Atividade|/quiz/:id|POST attempts/:id/finish|attempts|I, B|Passagem no Chrome|
|ATV04|Atividade entregue|20:4464|20:4529|estado|HIS-02, ALU-07, SIM-05|Atividade|/resultado/:id|GET attempts/:id|attempts, activities|I, B|Captura [D](output/playwright/v1/ATV04-1440.png) + [C](output/playwright/v1/ATV04-390.png)|
|ATV05|Gabarito liberado|20:4581|20:4649|estado|HIS-03, ALU-07, CA-03|Atividade|/resultado/:id|GET attempts/:id|attempts, activities|I|Componente compartilhado|
|ATV06|Prazo encerrado|20:4704|20:4765|estado|SIM-04|Atividade|/turmas|POST classes/:id/start|activities, attempts|I|Componente compartilhado|
|PRO01|Área do professor|20:4813|20:4881|rota|TUR-01|Turma|/professor|GET classes|classes, members|I, B|Captura [D](output/playwright/v1/professor-1440.png) + [C](output/playwright/v1/professor-390.png)|
|PRO02|Minhas turmas|20:4938|20:5006|componente|TUR-01|Turma|/turmas|GET classes|classes, members|I|Componente compartilhado|
|PRO03|Criar turma|20:5063|20:5138|componente|TUR-01|Turma|/turmas|POST classes|classes, audit|I, B|Captura [D](output/playwright/v1/PRO03-1440.png) + [C](output/playwright/v1/PRO03-390.png)|
|PRO04|Turma de terça|20:5202|20:5277|componente|TUR-01|Turma|/turmas|GET classes|classes, members|I, B|Captura [D](output/playwright/v1/turma-1440.png) + [C](output/playwright/v1/turma-390.png)|
|PRO05|Convidar alunos|20:5341|20:5409|componente|TUR-03|Turma|/turmas|POST classes/:id/invite|classes, members|I|Componente compartilhado|
|PRO06|Matrículas|20:5466|20:5531|componente|TUR-04|Turma|/turmas|GET classes|classes, members|I, B|Passagem no Chrome|
|PRO07|Analisar solicitação|20:5585|20:5649|componente|TUR-04|Turma|/turmas|POST classes/:id/approve ou deny|classes, members|I, B|Captura [D](output/playwright/v1/PRO07-1440.png) + [C](output/playwright/v1/PRO07-390.png)|
|PRO08|Alunos da turma|20:5702|20:5775|componente|TUR-04|Turma|/turmas|GET classes|classes, members|I|Componente compartilhado|
|PRO09|Editar turma|20:5837|20:5912|componente|TUR-01, TUR-02|Turma|/turmas|POST classes/:id/edit|classes, members|I|Componente compartilhado|
|PRO10|Equipe docente|20:5976|20:6046|componente|RN01, TUR-05|Turma|/turmas|POST classes/:id/assistant|classes, members|I, B|Captura [D](output/playwright/v1/PRO10-1440.png) + [C](output/playwright/v1/PRO10-390.png)|
|PRO11|Convite atualizado|20:6105|20:6165|estado|TUR-03|Turma|/turmas|POST classes/:id/renew|classes, members|I|Componente compartilhado|
|PRO12|Turmas arquivadas|20:6214|20:6277|componente|TUR-02|Turma|/turmas|GET classes|classes, members|I|Componente compartilhado|
|PRO13|Matrículas atualizadas|20:6329|20:6390|estado|TUR-04|Turma|/turmas|POST classes/:id/approve|classes, members|I|Componente compartilhado|
|SIM01|Simulados|21:4373|21:4440|rota|SIM-01|Simulado docente|/professor/simulados e /turmas|GET classes|activities, recipients|I, B|Captura [D](output/playwright/v1/simulados-1440.png) + [C](output/playwright/v1/simulados-390.png)|
|SIM02|Novo simulado|21:4496|21:4566|componente|SIM-01|Simulado docente|/turmas|POST classes/:id/draft|activities, recipients|I, B|Captura [D](output/playwright/v1/SIM02-1440.png) + [C](output/playwright/v1/SIM02-390.png)|
|SIM03|Banco oficial|21:4625|21:4706|componente|SIM-02|Simulado docente|/turmas|POST classes/:id/bank|bank, content.ts|I, B|Passagem no Chrome|
|SIM04|Gerar seleção|21:4776|21:4856|componente|SIM-02|Simulado docente|/turmas|POST classes/:id/bank|bank, content.ts|I, B|Captura [D](output/playwright/v1/SIM04-1440.png) + [C](output/playwright/v1/SIM04-390.png)|
|SIM05|Regras do simulado|21:4925|21:5013|componente|SIM-04, SIM-05|Simulado docente|/turmas|POST classes/:id/draft|activities, recipients|I|Componente compartilhado|
|SIM06|Prévia do aluno|21:5090|21:5158|rota|SIM-01|Simulado docente|/professor/:groupId/previa/:activityId|GET classes|activities, recipients|I, B|Captura [D](output/playwright/v1/previa-1440.png) + [C](output/playwright/v1/previa-390.png)|
|SIM07|Destinatários|21:5215|21:5288|componente|SIM-03|Simulado docente|/turmas|POST classes/:id/draft|activities, recipients|I, B|Captura [D](output/playwright/v1/SIM07-1440.png) + [C](output/playwright/v1/SIM07-390.png)|
|SIM08|Conferir publicação|21:5350|21:5423|componente|SIM-03|Simulado docente|/turmas|POST classes/:id/publish|activities, recipients|I, B|Passagem no Chrome|
|SIM09|Atividades publicadas|21:5485|21:5558|componente|SIM-06|Simulado docente|/professor/simulados e /turmas|GET classes|activities, recipients|I, B|Passagem no Chrome|
|SIM10|Atividades encerradas|21:5620|21:5687|estado|SIM-06|Simulado docente|/professor/simulados e /turmas|POST classes/:id/close|activities, recipients|I|Componente compartilhado|
|SIM11|Novo rascunho|21:5743|21:5806|componente|RN05, SIM-01, SIM-06, CA-04|Simulado docente|/turmas|POST classes/:id/duplicate|activities, recipients|I|Componente compartilhado|
|SIM12|Filtrar questões|21:5858|21:6029|componente|SIM-02|Simulado docente|/turmas|POST classes/:id/bank|bank, content.ts|I|Componente compartilhado|
|SIM13|Correção e revisão|21:6189|21:6269|componente|SIM-05|Simulado docente|/turmas|POST classes/:id/draft|activities, recipients|I|Componente compartilhado|
|REL01|Entregas da turma|21:6338|21:6413|estado|REL-01, REL-02|Notas|/professor/entregas?atividade=…|GET classes|members, activities, attempts|U, I, B|Captura [D](output/playwright/v1/entregas-1440.png) + [C](output/playwright/v1/entregas-390.png)|
|REL02|Diego Maia|21:6477|21:6539|estado|RN04, REL-04|Notas|/professor/entregas?atividade=…&aluno=…|GET classes|members, activities, attempts|U, I, B|Captura [D](output/playwright/v1/aluno-1440.png) + [C](output/playwright/v1/aluno-390.png)|
|REL03|Tentativa 1|21:6590|21:6654|estado|REL-04|Notas|/professor/entregas?atividade=…&aluno=…&tentativa=…|GET classes|members, activities, attempts|U, I, B|Captura [D](output/playwright/v1/tentativa-1440.png) + [C](output/playwright/v1/tentativa-390.png)|
|REL04|Luiza Santos|21:6707|21:6767|estado|REL-02|Notas|/professor/entregas?atividade=…&aluno=…|GET classes|members, activities, attempts|U, I, B|Componente compartilhado|
|REL05|Entregas pendentes|21:6816|21:6884|estado|REL-01, REL-02|Notas|/professor/entregas?atividade=…&pendentes=1|GET classes|members, activities, attempts|U, I, B|Captura [D](output/playwright/v1/REL05-1440.png) + [C](output/playwright/v1/REL05-390.png)|
|ADM01|Administração|22:5481|22:5554|rota|ADM-05|Gestão|/gestao|GET manage|accounts, teacher, audit|I, B|Captura [D](output/playwright/v1/gestao-1440.png) + [C](output/playwright/v1/gestao-390.png)|
|ADM02|Usuários|22:5620|22:5698|rota|ADM-01|Gestão|/gestao/usuarios|GET manage|accounts, teacher, audit|I|Componente compartilhado|
|ADM03|Diego Maia|22:5769|22:5830|componente|ADM-01|Gestão|/gestao/usuarios|GET manage|accounts, teacher, audit|I, B|Captura [D](output/playwright/v1/ADM03-1440.png) + [C](output/playwright/v1/ADM03-390.png)|
|ADM04|Suspender esta conta?|22:5884|22:5941|diálogo|ADM-01|Gestão|/gestao/usuarios|POST manage · suspend|accounts, teacher, audit|I|Componente compartilhado|
|ADM05|Conta suspensa|22:5991|22:6045|estado|ADM-01|Gestão|/gestao/usuarios|POST manage · suspend|accounts, teacher, audit|I|Componente compartilhado|
|ADM06|Validar professor|22:6092|22:6147|rota|CTA-04, ADM-01, D01|Gestão|/gestao/pedidos|POST manage · approved ou denied|accounts, teacher, audit|I, B|Captura [D](output/playwright/v1/ADM06-1440.png) + [C](output/playwright/v1/ADM06-390.png)|
|ADM07|Banco oficial|22:6195|22:6271|rota|ADM-02|Gestão|/gestao/banco|GET manage|bank, editorial|I, B|Captura [D](output/playwright/v1/banco-1440.png) + [C](output/playwright/v1/banco-390.png)|
|ADM08|Papéis e permissões|22:6340|22:6407|componente|ADM-01|Gestão|/gestao/usuarios|POST manage · admin|accounts, teacher, audit|I, B|Captura [D](output/playwright/v1/ADM08-1440.png) + [C](output/playwright/v1/ADM08-390.png)|
|ADM09|Resultados da busca|22:6467|22:6533|componente|ADM-01|Gestão|/gestao/usuarios|GET manage|accounts, teacher, audit|I|Componente compartilhado|
|ADM10|João Alves|22:6592|22:6645|componente|ADM-01|Gestão|/gestao/usuarios|GET manage|accounts, teacher, audit|I|Componente compartilhado|
|ADM11|Editor de questão|22:6691|22:6779|componente|ADM-02|Gestão|/gestao/banco|POST manage · saveDraft ou bank|bank, editorial|I, B|Captura [D](output/playwright/v1/ADM11-1440.png) + [C](output/playwright/v1/ADM11-390.png)|
|ADM12|Mídia e referência|22:6860|22:6929|rota|ADM-02|Gestão|/gestao/midias|GET manage, POST manage · bank|bank, editorial|I, B|Captura [D](output/playwright/v1/ADM12-1440.png) + [C](output/playwright/v1/ADM12-390.png)|
|ADM13|Programa de graduação|22:6991|22:7056|rota|RN06, ADM-03|Gestão|/gestao/programa|GET manage|content.ts|I, B|Captura [D](output/playwright/v1/programa-1440.png) + [C](output/playwright/v1/programa-390.png)|
|ADM14|Pontuação virtual|22:7114|22:7184|rota|ADM-04, D02|Gestão|/gestao/pontos|GET manage|progression.ts|I, B|Captura [D](output/playwright/v1/pontuacao-1440.png) + [C](output/playwright/v1/pontuacao-390.png)|
|ADM15|Registro de ações|22:7247|22:7313|rota|ADM-05|Gestão|/gestao/registro|GET manage|audit|I|Componente compartilhado|
|ADM16|Revisar correção|22:7372|22:7431|componente|ADM-02, CA-04|Gestão|/gestao/banco|POST manage · report|marks, audit|I|Componente compartilhado|
|SUP01|Carregando turmas|23:6401|23:6468|estado|ALU-02|Estado|/turmas|GET classes|classes|I|Componente compartilhado|
|SUP02|Meu histórico|23:6522|23:6581|estado|HIS-01|Estado|/historico|GET attempts|attempts|I, B|Captura [D](output/playwright/v1/SUP02-1440.png) + [C](output/playwright/v1/SUP02-390.png)|
|SUP03|Sem conexão|23:6627|23:6688|estado|EST-05|Estado|API indisponível|nova tentativa|—|—|Estado simplificado|
|SUP04|Verifique seu cadastro|23:6736|23:6804|estado|CTA-01|Estado|/conta|POST accounts|accounts|I|Componente compartilhado|
|SUP05|Sessão expirada|23:6859|23:6918|estado|CTA-02|Estado|sessão|GET me|sessions|I|Estado simplificado|
|SUP06|Acesso negado|23:6964|23:7025|estado|RN04, ADM-05, CA-01|Estado|rota restrita|autorização por recurso|members, teacher|I, B|Captura [D](output/playwright/v1/SUP06-1440.png) + [C](output/playwright/v1/SUP06-390.png)|
|SUP07|Página não encontrada|23:7073|23:7132|estado|Navegação|Estado|*|—|—|B|Captura [D](output/playwright/v1/SUP07-1440.png) + [C](output/playwright/v1/SUP07-390.png)|
|SUP08|Vídeo indisponível|23:7178|23:7239|estado|EST-04|Estado|player|—|mídia local|U|Estado simplificado|
|SUP09|Convite inválido|23:7287|23:7351|estado|TUR-03|Estado|/turmas|POST classes/join|classes|I|Componente compartilhado|
|SUP10|Tentativas esgotadas|23:7402|23:7466|estado|SIM-04, CA-03|Estado|/turmas|POST classes/:id/start|attempts|I|Componente compartilhado|
|SUP11|Turmas afetadas|23:7517|23:7578|estado|CTA-05|Estado|/conta|GET profile|classes|I|Componente compartilhado|
|SUP12|Antes de começar|23:7626|23:7687|estado|EST-01|Estado|/simulado/:gradeId|POST attempts/availability|bank|I|Componente compartilhado|
|MOD01|Excluir conta e turma?|23:7735|23:7743|diálogo|CTA-05, D03|Confirmação|/conta|DELETE me|accounts, classes, attempts|I, B|Captura [D](output/playwright/v1/exclusao-490.png) + [C](output/playwright/v1/exclusao-350.png)|
|MOD02|Interromper simulado?|23:7751|23:7759|diálogo|D02|Confirmação|/quiz/:id|PATCH attempts/:id|attempts|I, B|Passagem no Chrome|
|MOD03|Demonstração pausada|23:7767|23:7773|estado|EST-04|Confirmação|player|—|estado local|U|Componente compartilhado|
|MOD04|Simulado em pausa|23:7779|23:7787|estado|D02|Confirmação|/quiz/:id|PATCH attempts/:id|attempts|I|Estado simplificado|
|MOD05|Sair da turma?|23:7795|23:7803|diálogo|ALU-03, CA-02|Confirmação|/turmas|POST classes/:id/leave|classes, members|I|Componente compartilhado|
|MOD06|Recusar convite?|23:7811|23:7819|diálogo|ALU-01|Confirmação|/turmas|POST classes/:id/reject|classes, members|I|Componente compartilhado|
|MOD07|Link copiado|23:7827|23:7833|estado|TUR-03|Confirmação|/turmas|GET classes|classes, members|I|Estado simplificado|
|MOD08|Invalidar código atual?|23:7839|23:7849|diálogo|TUR-03|Confirmação|/turmas|POST classes/:id/revoke|classes, members|I|Componente compartilhado|
|MOD09|Recusar matrícula?|23:7859|23:7867|diálogo|TUR-04|Confirmação|/turmas|POST classes/:id/deny|classes, members|I|Componente compartilhado|
|MOD10|Remover Diego Maia?|23:7875|23:7883|diálogo|ALU-03, TUR-04|Confirmação|/turmas|POST classes/:id/remove|classes, members|I|Componente compartilhado|
|MOD11|Arquivar turma?|23:7891|23:7899|diálogo|TUR-02|Confirmação|/turmas|POST classes/:id/archive|classes, members|I|Componente compartilhado|
|MOD12|Excluir a turma de terça?|23:7907|23:7915|diálogo|TUR-02|Confirmação|/turmas|POST classes/:id/delete|classes, members|I|Componente compartilhado|
|MOD13|Convidar Paulo para assumir?|23:7923|23:7931|diálogo|D03|Confirmação|/turmas|POST classes/:id/transfer|transfers, audit|I, B|Passagem no Chrome|
|MOD14|Reativar turma?|23:7939|23:7947|diálogo|TUR-02|Confirmação|/turmas|POST classes/:id/restore|classes, members|I|Componente compartilhado|
|MOD15|Encerrar atividade?|23:7955|23:7963|diálogo|SIM-06|Confirmação|/turmas|POST classes/:id/close|activities, attempts|I|Componente compartilhado|
|MOD16|Arquivar atividade?|23:7971|23:7979|diálogo|SIM-06|Confirmação|/turmas|POST classes/:id/file|activities, attempts|I|Componente compartilhado|
|MOD17|Reativar Diego Maia?|23:7987|23:7995|diálogo|ADM-01|Confirmação|/gestao/usuarios|POST manage · restore|accounts, teacher, audit|I|Componente compartilhado|
|MOD18|Aprovar Ana Lima?|23:8003|23:8011|diálogo|CTA-04|Confirmação|/gestao/pedidos|POST manage · approved|accounts, teacher, audit|I, B|Passagem no Chrome|
|MOD19|Recusar solicitação?|23:8019|23:8027|diálogo|CTA-04|Confirmação|/gestao/pedidos|POST manage · denied|accounts, teacher, audit|I|Componente compartilhado|
|MOD20|Salvar permissões?|23:8035|23:8043|diálogo|TUR-05|Confirmação|/professor/:groupId/permissoes/:personId|POST classes/:id/rights|classes, members|I, B|Passagem no Chrome|
|MOD21|Reativar João Alves?|23:8051|23:8059|diálogo|ADM-01|Confirmação|/gestao/usuarios|POST manage · restore|accounts, teacher, audit|I|Componente compartilhado|
|TUR12|Saída confirmada|24:7081|24:7142|componente|RN05, ALU-03, CA-02|Matrícula|/turmas|POST classes/:id/leave|members, attempts|I|Componente compartilhado|
|PRO14|Código revogado|24:7190|24:7249|estado|TUR-03|Turma|/turmas|POST classes/:id/revoke|classes, members|I|Componente compartilhado|
|PRO15|Transferência pendente|24:7297|24:7354|estado|D03|Turma|/turmas|POST classes/:id/transfer|classes, transfers, audit|I, B|Captura [D](output/playwright/v1/PRO15-1440.png) + [C](output/playwright/v1/PRO15-390.png)|
|ADM17|Decisão registrada|24:7400|24:7453|componente|ADM-02|Gestão|/gestao/banco|POST manage · report|marks, audit|I|Estado simplificado|
|EST08|Reportar um erro|24:7499|24:7565|componente|EST-06|Estudo|/resultado/:id?revisao=todas|POST marks|marks, attempts|I, B|Captura [D](output/playwright/v1/EST08-1440.png) + [C](output/playwright/v1/EST08-390.png)|
|EST09|Relato enviado|24:7618|24:7677|estado|EST-06|Estudo|/resultado/:id?revisao=todas|POST marks|marks, attempts|I, B|Captura [D](output/playwright/v1/EST09-1440.png) + [C](output/playwright/v1/EST09-390.png)|
|EST10|Questões favoritas|24:7723|24:7785|componente|EST-06|Estudo|/conta|GET profile, POST marks|marks, attempts|I, B|Captura [D](output/playwright/v1/EST10-1440.png) + [C](output/playwright/v1/EST10-390.png)|
|EST11|Treino livre|24:7834|24:7918|componente|EST-01|Estudo|/treino|POST attempts/availability, attempts|bank, attempts|U, I|Componente compartilhado|
|QZ19|O que significa Sensei?|24:7989|24:8045|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ20|O que significa Sensei?|24:8101|24:8163|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|QZ21|O que significa Sensei?|24:8225|24:8288|estado|EST-03|Questão|/quiz, /quiz/:id|PATCH attempts/:id ou practice/:id|attempts ou memória|U, I|Componente compartilhado|
|RES06|Resultado do treino|24:8351|24:8411|estado|HIS-02|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I, B|Captura [D](output/playwright/v1/RES06-1440.png) + [C](output/playwright/v1/RES06-390.png)|
|ATV08|Segunda tentativa|24:8458|24:8522|estado|ALU-06|Atividade|/turmas|POST classes/:id/start|activities, attempts|I|Componente compartilhado|
|ATV09|O que significa Sensei?|24:8573|24:8629|estado|ALU-06|Atividade|/quiz/:id|PATCH attempts/:id|attempts|I|Componente compartilhado|
|ATV10|Confirmar última entrega?|24:8685|24:8746|diálogo|SIM-04|Atividade|/quiz/:id|POST attempts/:id/finish|attempts|I|Componente compartilhado|
|ATV11|Atividade entregue|24:8794|24:8868|estado|ALU-06, ALU-07, CA-03|Atividade|/resultado/:id|GET attempts/:id|attempts, activities|I|Componente compartilhado|
|GUI01|Roteiros|25:7913|25:8020|documentação do protótipo|GUI|Roteiros|Figma|—|—|—|Referência|
|GUI02|Estados e verificações|25:7992|25:8098|documentação do protótipo|GUI|Roteiros|Figma|—|—|—|Referência|
|BIB00|Requisitos por faixa|30:7903|30:8045|rota|BIB-01|FMJ|/requisitos|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB00-1440.png) + [C](output/playwright/v1/BIB00-390.png)|
|BIB03|Branca/Cinza|30:8174|30:8239|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB03-1440.png) + [C](output/playwright/v1/BIB03-390.png)|
|BIB04|Cinza|30:8291|30:8358|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB04-1440.png) + [C](output/playwright/v1/BIB04-390.png)|
|BIB05|Cinza/Azul|30:8412|30:8481|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB05-1440.png) + [C](output/playwright/v1/BIB05-390.png)|
|BIB06|Azul|30:8537|30:8604|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB06-1440.png) + [C](output/playwright/v1/BIB06-390.png)|
|BIB07|Azul/Amarela|30:8658|30:8725|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB07-1440.png) + [C](output/playwright/v1/BIB07-390.png)|
|BIB08|Amarela|30:8779|30:8846|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB08-1440.png) + [C](output/playwright/v1/BIB08-390.png)|
|BIB09|Amarela/Laranja|30:8900|30:8967|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB09-1440.png) + [C](output/playwright/v1/BIB09-390.png)|
|BIB10|Laranja|30:9021|30:9088|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB10-1440.png) + [C](output/playwright/v1/BIB10-390.png)|
|BIB11|Verde|30:9142|30:9209|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB11-1440.png) + [C](output/playwright/v1/BIB11-390.png)|
|BIB12|Roxa|30:9263|30:9332|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB12-1440.png) + [C](output/playwright/v1/BIB12-390.png)|
|BIB13|Marrom|30:9388|30:9457|componente|BIB-01|FMJ|/requisitos?faixa=…|—|content.ts|U, B|Captura [D](output/playwright/v1/BIB13-1440.png) + [C](output/playwright/v1/BIB13-390.png)|
|RES07|Saldo mínimo atingido|30:9513|30:9584|estado|JOG-01, CA-05|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Componente compartilhado|
|ALU08|Confirmar identidade|30:9642|30:9707|componente|CTA-05|Perfil|/conta|GET profile, DELETE me|accounts, classes, attempts|I, B|Passagem no Chrome|
|ALU09|Conta excluída|30:9759|30:9818|estado|CTA-05|Perfil|/conta|GET profile, DELETE me|accounts, classes, attempts|I, B|Captura [D](output/playwright/v1/ALU09-1440.png) + [C](output/playwright/v1/ALU09-390.png)|
|MOD22|Demonstração reiniciada|30:9864|30:9870|estado|EST-04|Confirmação|player|—|estado local|U|Componente compartilhado|
|PRO16|Permissões de Paulo|38:8596|38:8687|rota|TUR-05, D01|Turma|/professor/:groupId/permissoes/:personId|POST classes/:id/rights|classes, members|I, B|Captura [D](output/playwright/v1/permissoes-1440.png) + [C](output/playwright/v1/permissoes-390.png)|
|PRO17|Assumir a turma?|38:8767|38:8831|componente|TUR-05, D03|Turma|/turmas|POST classes/:id/decision|classes, transfers, audit|I, B|Captura [D](output/playwright/v1/PRO17-1440.png) + [C](output/playwright/v1/PRO17-390.png)|
|PRO18|Transferência concluída|38:8884|38:8944|estado|TUR-05|Turma|/turmas|POST classes/:id/decision|classes, transfers, audit|I, B|Captura [D](output/playwright/v1/PRO18-1440.png) + [C](output/playwright/v1/PRO18-390.png)|
|PRO19|Transferência recusada|38:8993|38:9052|estado|D03|Turma|/turmas|POST classes/:id/decision|classes, transfers, audit|I|Componente compartilhado|
|PRO20|Turma excluída|38:9100|38:9157|estado|RN05, TUR-02, D03|Turma|/turmas|POST classes/:id/delete|classes, attempts, audit|I|Componente compartilhado|
|PRO21|Você é auxiliar|38:9203|38:9267|componente|D01|Turma|/turmas|GET classes|classes, members|I, B|Captura [D](output/playwright/v1/PRO21-1440.png) + [C](output/playwright/v1/PRO21-390.png)|
|ALU10|Faixas e pontos|38:9320|38:9380|rota|ADM-04, JOG-01, D02|Perfil|/faixa-virtual|GET me|accounts, progression.ts|U, I, B|Captura [D](output/playwright/v1/faixas-1440.png) + [C](output/playwright/v1/faixas-390.png)|
|EST12|Rodada interrompida|38:9427|38:9493|componente|EST-05, D02|Estudo|/conta|GET attempts/open|attempts|I, B|Captura [D](output/playwright/v1/retomada-1440.png) + [C](output/playwright/v1/retomada-390.png)|
|RES08|Prazo de retomada encerrado|38:9546|38:9617|estado|EST-05, D02|Resultado|/resultado/:id|expiração, GET attempts/:id|attempts, accounts|U, I|Componente compartilhado|
|RES09|Faixa protegida|38:9675|38:9746|estado|JOG-01|Resultado|/resultado/:id|POST attempts/:id/finish|attempts, accounts|U, I|Componente compartilhado|
|MOD23|Sair do estudo?|38:9804|38:9812|diálogo|EST-05|Confirmação|/quiz/:id|PATCH attempts/:id|attempts|I|Componente compartilhado|
|MOD24|Sair da atividade?|38:9820|38:9828|diálogo|SIM-04|Confirmação|/quiz/:id|PATCH attempts/:id|attempts|I, B|Passagem no Chrome|
|MOD25|Estudo em pausa|38:9836|38:9844|estado|EST-05|Confirmação|/quiz/:id|PATCH attempts/:id|attempts|I|Estado simplificado|
