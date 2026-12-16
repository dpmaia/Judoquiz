# Judô Quiz

Aplicação de preparação para exames de graduação de judô. A plataforma é independente e **não representa exame oficial da FMJ**. A pontuação indica apenas desempenho no quiz.

## Iniciar

Use Node.js 22.12+ e pnpm. A verificação de 16/12/2026 usou Node.js 26.13 e pnpm 11.25. Para trabalhar com as contas e turmas neste computador, siga [Neon isolado](#neon-isolado). Para rodar só o estudo local no PowerShell, sem definir `VITE_API_URL`, use

```powershell
Set-Location D:\Code\Judoquiz
pnpm install --frozen-lockfile
pnpm dev
```

Abra o endereço mostrado pelo Vite. Use `pnpm test` e `pnpm build` para verificar.

## API e PostgreSQL no Windows

O backend usa Node.js, TypeScript, Express e o driver `pg`. O PostgreSQL local deve estar disponível em `127.0.0.1:5432`, com banco `judoquiz`, schema `public` e login `judoquiz_app` com `CONNECT` e `USAGE`. O provisionamento usa `postgres` e as migrations são executadas pelo login dedicado `judoquiz_migrator`.

Crie o `.env` uma única vez. Antes de inserir credenciais, confira que o primeiro comando Git mostra a regra de exclusão e que o segundo não lista o arquivo.

```powershell
git check-ignore -v -- .env .env.migrations
git ls-files -- .env .env.migrations
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Preencha `POSTGRES_ADMIN_PASSWORD` e `JUDOQUIZ_APP_PASSWORD` diretamente no `.env`. Use uma linha por senha e coloque o valor entre aspas simples, duplas ou crases quando houver espaços, `#` ou aspas no conteúdo. Escolha um delimitador ausente no valor, por exemplo `JUDOQUIZ_APP_PASSWORD='exemplo #@% com espaços'`. Informe os caracteres originais. O inicializador aplica a codificação da URL em memória.

```powershell
pnpm db:check
pnpm db:bootstrap
pnpm db:migrate
pnpm api:local
```

`db:check` mostra a versão real do servidor, o usuário, o banco, o schema e o indicador `schema_create`. É seguro compartilhar esses campos, os códigos de erro dos comandos e o resumo dos testes. `db:bootstrap` gera a credencial do migrador em `.env.migrations` na primeira instalação. Mantenha esse arquivo local e acessível só para quem administra o banco. `db:migrate` registra e aplica os SQLs versionados em `server/migrations/`. Em um segundo terminal, rode `pnpm dev --strictPort` e acesse `http://localhost:5173`.

Cadastre a conta desejada pela tela **Conta** e execute o comando local de promoção usando seu nome de usuário. A API consulta o papel atual no banco em cada requisição autenticada.

```powershell
pnpm db:promote SEU_USUARIO
pnpm test:db
```

O teste de integração cria e remove contas temporárias e valida o comando de promoção. Quando já existe um administrador, valida a recusa de uma segunda promoção. Para trocar senhas de conexão sem deixá-las no histórico do terminal, abra o `psql` como administrador, execute `\password postgres` e `\password judoquiz_app` e depois atualize o `.env`.

### Frontend e API hospedada

`VITE_API_URL` recebe somente a origem pública da API, sem `/api`. Configure essa variável antes do build e use `FRONTEND_ORIGIN` na API com a origem exata do frontend. Para o Pages, defina a variável de Actions `VITE_API_URL` com uma URL HTTPS e use `FRONTEND_ORIGIN=https://dpmaia.github.io` no servidor. Sem `VITE_API_URL`, a compilação estática mantém o estudo local. O iniciador genérico `pnpm api` aceita `DATABASE_URL` somente no processo do servidor e recusa branches Neon. Para a branch de desenvolvimento use `pnpm api:neon`. A futura hospedagem da API exige definir e autorizar o destino Neon de produção, configurar TLS e executar um processo contínuo separado do Pages. Use `API_HOST=0.0.0.0` se a plataforma precisar expor a porta do processo. O proxy HTTPS deve encaminhar a API sem registrar cabeçalhos de autorização ou corpos das requisições. O limite de tentativas de autenticação é por IP no processo da API.

### Contas e pontuação

- `POST /api/accounts`, `POST /api/sessions`, `DELETE /api/sessions/current` e `GET/PATCH/DELETE /api/me` atendem cadastro, sessão e perfil. O login devolve um token Bearer com validade de sete dias. Alterações de perfil e exclusão exigem a senha atual.
- `POST /api/attempts` inicia o simulado autenticado. Envie `{answers: [{questionId, selected}]}` a `POST /api/attempts/:id/finish`. Use `GET /api/attempts` para as 100 finalizações mais recentes e `GET /api/attempts/:id` para uma tentativa própria. O servidor guarda o baralho usado na tentativa e devolve o resultado já gravado em reenvios.
- `GET /api/admin/accounts` lista contas para administradores. O painel de gestão em `/gestao` usa `GET /api/manage` e `POST /api/manage`. O diretório administrativo omite saldo e faixa virtual.
- D02 substitui os valores provisórios. Cada acerto vale 10 e cada erro desconta 15. O saldo tem piso zero. Em `src/progression.ts` cada faixa tem um valor de entrada e outro para permanecer. O simulado oficial sorteia o programa obrigatório cumulativo da faixa vigente, sem filtros. Branca usa o primeiro conjunto Branca/Cinza. A elegibilidade é conferida na abertura e na entrega. Treinos, outras faixas e atividades docentes ficam no histórico sem movimentar o saldo.
- Com `VITE_API_URL` definido, o cliente recebe a lista de graduações e requisitos. O Vite exclui os módulos de questões e respostas. O servidor só retorna a correção individual depois da escolha no estudo. Em atividade de turma, o servidor controla a liberação da revisão. O editor administrativo continua exigindo acesso ao banco completo.
- Sem conta, no site conectado, o visitante usa `POST /api/practice/availability`, `POST /api/practice` e `PATCH /api/practice/:id`. Cada rodada vale por uma hora ou até o reinício do processo. As respostas corrigidas e o resultado concluído ficam no navegador. Não há pontos ou matrícula. Uma instalação com várias réplicas precisará de afinidade de sessão ou armazenamento compartilhado para essas rodadas.
- O build independente sem API precisa das respostas para a correção local. Não distribua esse build em um ambiente de avaliação que dependa de sigilo. Uma questão usada em treino e atividade também pode ser reconhecida pelo aluno. A proteção do pacote conectado impede a inclusão em massa do gabarito e não torna o conteúdo inédito.

## V1 em desenvolvimento

Consulte a [matriz de cobertura](COBERTURA-V1.md) antes de publicar. A referência é o DOCX 1.2 de 15/12/2026. A V1 atende contas convencionais. Kids e cobrança continuam fora do produto.

### Neon isolado

Projeto `empty-tooth-37103592`, branch `dev-judoquiz-v1-01a27c72` (`br-nameless-water-becqh7xf`), banco `judoquiz`, schema `public`. A branch herdou a 001 com histórico e nenhuma conta ou tentativa. Não use bootstrap nem .env.neon. O arquivo `server/target.ts` fixa o endpoint, exige conexão direta com TLS verify-full e confere branch, banco, papel e permissão de criação antes do uso. Pool de até cinco conexões. Não reutilize estas credenciais em outro ambiente.

Os arquivos locais ignorados `.env.v1-app` e `.env.v1-migrate` estão separados. Para reproduzir em outra máquina autorizada, salve em cada arquivo uma única linha com a conexão da branch de desenvolvimento para o papel correspondente, respectivamente judoquiz_app e judoquiz_migrator. Obtenha as conexões em canal privado pelo console Neon. Não as passe pela linha de comando. O cliente web recebe somente a origem pública. Use um único servidor de API por porta.

```powershell
git check-ignore .env.v1-app .env.v1-migrate
pnpm check:neon
pnpm db:neon
pnpm db:neon
pnpm test:neon
$env:FRONTEND_ORIGIN='http://localhost:5173'
pnpm api:neon
```

Em outro terminal, também para o modo PostgreSQL local com `pnpm api:local` na porta 3001, execute

```powershell
$env:VITE_API_URL='http://127.0.0.1:3001'
pnpm dev --strictPort
```

Para provisionar o primeiro administrador de desenvolvimento, após cadastrar uma conta de teste, use `node --import tsx server/manage.ts promote SEU_USUARIO --neon-dev`. Atualize a página da conta após a promoção. O comando só funciona quando não há administrador. As concessões seguintes exigem autorização de outro administrador no painel e justificativa. O teste de integração usa uma conta sintética temporária com ID e nome próprios quando já existe administrador. No Neon, a ausência do registro da 001 interrompe a migração. Não execute a 001 novamente em banco populado.

### Percorrer os fluxos

1. Abra [o frontend](http://localhost:5173) em perfis separados do navegador para cada participante. O primeiro administrador pode aprovar uma solicitação em **Administração**. A solicitação parte de **Minha conta** e pede nome completo, academia, graduação e justificativa. A aprovação preserva o acesso de aluno.
2. Com o acesso docente, abra **Turmas**, crie uma turma e convide um aluno por usuário ou compartilhe o link. Quem entra por código ou link aguarda aprovação. Um professor pode participar como aluno de outra turma. As permissões de auxiliar são configuradas na turma pelo responsável.
3. Na turma, use **Novo simulado**, selecione questões, confira regras, prévia e destinatários e publique. Selecionar outras turmas cria rascunhos independentes. O aluno responde em **Turmas** e consulta a nota ali ou no histórico. O professor acessa as entregas em `/professor/entregas`. Notas e respostas individuais têm permissões distintas.
4. Para pontuar, inicie **Simulado da minha faixa**. A quantidade autenticada vai de 1 a 100. O servidor informa a disponibilidade antes do início. Use **Pausar rodada** e retome pela conta. O histórico filtra as últimas 100 tentativas por data, modalidade, faixa e turma. Revisões liberadas permitem favoritar, relatar um erro e rever o trecho de mídia.
5. Antes de excluir uma conta, confira as turmas afetadas. Se quiser preservá-las, transfira a responsabilidade e aguarde o aceite. Arquivamento e convite pendente não impedem a exclusão. Os demais alunos conservam as próprias entregas.

### Migrações e retomada

A 002 cria perfis, permissões e turmas, registra as autorizações docentes, as atividades, os destinatários, o estado das respostas, correções do banco, favoritos, denúncias e auditoria. Preserva IDs, hashes, sessões, faixas e saldos legados literalmente. Não reclassifica resultados. A próxima rodada elegível usa a faixa persistida e a nova tabela. Tentativas legadas em aberto sem prova de sorteio oficial ficam sem efeito no saldo. O perfil convencional tem ID separado e relação um para um com a conta. O histórico legado continua referenciando a conta.

A 003 adiciona a função restrita de concessão e revogação administrativa, a justificativa na auditoria, os rascunhos editoriais e o tratamento dos relatos de erro. Alterar o acesso administrativo ou suspender uma conta encerra as sessões afetadas. O papel da API continua sem permissão direta de atualização da coluna de papel administrativo.

O migrador aplica os scripts e registra os nomes numa única transação com trava consultiva. Se falhar, corrija a causa e repita no mesmo destino verificado. Para recuperar após uma migração confirmada, restaure primeiro em outra branch ou cópia local a partir do backup anterior, compare as linhas de histórico e prepare uma migração corretiva. Não remova registros de controle para forçar reexecução.

A API salva cada resposta antes de avançar. Na tela ativa o cliente envia presença a cada 30 s. Pausar registra a interrupção imediatamente. Depois de 90 s sem presença, considera-se interrompida a partir da última presença mais 90 s. No simulado oficial da faixa vigente, a primeira interrupção fixa o limite de 24 horas. O estudo livre não recebe esse limite. A API agenda o vencimento mais próximo e verifica pendências também ao iniciar. Se ficar desligada, regulariza ao voltar. Uma nova entrega vencida só usa respostas já salvas. Saldo e resultado usam a mesma transação com bloqueio por conta. A atividade de turma usa o menor prazo entre duração e término. Pausar uma atividade permite sair com o relógio correndo. Saída, remoção e encerramento concluem as abertas com respostas registradas. A exclusão de turma mantém as versões nas tentativas dos alunos.

### Verificações e configuração pendente

```powershell
pnpm test
pnpm build
pnpm build:pages
pnpm test:db
pnpm test:upgrade
pnpm test:neon
pnpm test:connected
$env:PLAYWRIGHT_MODULE="$HOME/AppData/Local/npm-cache/_npx/31e32ef8478fbf80/node_modules/playwright"
pnpm test:browser
pnpm test:offline
```

O último caminho indica o cache já instalado neste computador. Em outra máquina aponte para o módulo Playwright disponível. O roteiro usa Chrome, Vite na porta 5179 e porta aleatória de API local. Usa contas sintéticas no PostgreSQL local e salva capturas em `output/playwright/v1`. O ensaio de upgrade usa o administrador local em dois esquemas temporários com rollback. Os testes de API limpam suas contas e deixam eventos de auditoria sem vínculo pessoal.

O teste `test:connected` compila em memória os modos normal e Pages com API. Verifica a ausência dos módulos do banco e das explicações. O roteiro de navegador lê [as dimensões do Figma](test/figma-v1.json), confere 202 pares e percorre uma seleção de telas com verificação da área útil e das ações. A etapa final atualiza o [índice de capturas](output/playwright/v1/index.html) a partir da [matriz de cobertura](COBERTURA-V1.md). Para reconstruir só o índice, use `node test/visual-index.mjs`.

Para testar a versão independente mesmo quando há uma origem de API definida no ambiente, use `pnpm test:offline` depois do teste de navegador. O comando monta uma cópia temporária no cache local, desativa a API no processo de compilação e bloqueia requisições externas da página de estudo. Verifica a rota por hash, correção, revisão e recarga. Para construir a versão independente em `dist`, defina `$env:VITE_API_URL=''` em um novo terminal PowerShell 7.7 e execute `pnpm build:pages`. Feche esse terminal ao terminar. A versão independente leva o banco local no pacote.

### Recuperação de senha

`server/delivery.ts` implementa a [API de envio do Resend](https://resend.com/docs/api-reference/emails/send-email). É opcional. Use um endereço de domínio verificado em `JUDOQUIZ_EMAIL_FROM` e uma chave com permissão de envio em `JUDOQUIZ_RESEND_KEY`. Injete ambas exclusivamente no ambiente do processo da API antes de iniciá-la. O script de desenvolvimento não carrega essas duas configurações automaticamente de um arquivo. Não use o prefixo do Vite. Não inclua os valores em comandos, logs, commits ou capturas.

Sem configuração, a recuperação responde 503. Uma configuração incompleta impede a inicialização. Um pedido válido gera código de uso único por 30 minutos. O banco guarda o resumo criptográfico. O código é invalidado se o envio falhar. A resposta é genérica para não confirmar se uma conta existe. O teste do transporte usa HTTP em loopback. A integração com PostgreSQL verifica uso único. Nenhuma mensagem externa foi enviada. A confirmação de entrega em caixa postal depende de credenciais, remetente e destinatário autorizados.

### Gestão, mídia e relatórios

- Acesse `/gestao` para usuários, pedidos docentes, banco, programa e auditoria. Em **Banco oficial**, selecione uma questão ou crie uma nova. Escolha a demonstração, confira a prévia, informe referência, autoria e licença e marque a autorização. Um vídeo pode ter o trecho reduzido dentro dos limites cadastrados. Mídias sem autorização podem ficar em rascunho. A API valida as condições de publicação mesmo sem o formulário. O trecho e os dados editoriais integram a versão em JSON. As versões anteriores permanecem nas tentativas.
- Em **Banco oficial → Arquivos e fontes**, filtre por tipo ou nome. A tela mostra o arquivo, a fonte, as questões publicadas, arquivadas e em rascunho que usam a demonstração. A edição é por questão. Não faz upload nem publica arquivos. Para cadastrar novas fontes locais, use as instruções de conteúdo e vídeos abaixo. A permissão de uso na plataforma não implica permissão para redistribuição.
- Em `/professor/entregas`, selecione atividade e aluno. A lista mostra pendentes, aproveitamento abaixo da meta, nota considerada, duração e comentários. As respostas detalhadas exigem permissão específica. A conclusão usa os destinatários atuais. A média docente de uma atividade usa uma nota por aluno que entregou, conforme a regra configurada no simulado. Notas zero participam. Ausências ficam fora. Os dados de ex-alunos continuam consultáveis na atividade. Não há comparação anônima entre alunos ou estatística de erros por questão.

## Preparar publicação no GitHub Pages

O projeto está configurado para o repositório `dpmaia/Judoquiz`, cujo endereço será `https://dpmaia.github.io/Judoquiz/`. A compilação de publicação usa `/Judoquiz/` como caminho base, mantém a navegação por `#` para que as páginas internas funcionem no Pages e ajusta os caminhos das imagens locais. O desenvolvimento local continua usando os endereços normais.

O fluxo em `.github/workflows/deploy-pages.yml` é **manual**: enviar alterações para o GitHub não publica o protótipo automaticamente. Quando o conteúdo e os vídeos estiverem prontos para distribuição:

1. Envie estas alterações para a branch padrão do repositório.
2. Em **Settings → Pages → Build and deployment → Source**, selecione **GitHub Actions**.
3. Em **Actions → Publicar no GitHub Pages**, escolha **Run workflow**.

O fluxo instala as dependências a partir de `pnpm-lock.yaml`, roda os testes, compila e publica `dist`. Para conferir a compilação local do Pages, execute `pnpm build:pages`. Isso apenas cria arquivos em `dist`; não publica o site.

### Incluir vídeos na publicação

Coloque os vídeos autorizados em `public/videos/` com o nome `ID_DO_YOUTUBE.mp4` ou `ID_DO_YOUTUBE.webm`. O build do Pages copia esses arquivos e o quiz os associa ao banco pelo identificador de 11 caracteres.

Com FFmpeg instalado, rode `node scripts/prepare-pages-videos.mjs` para converter os originais numerados em `Videos/` para MP4 de 480p, dando preferência às cópias compatíveis em `Videos/.browser/`. Para preparar só um vídeo, acrescente o ID ao comando, por exemplo `node scripts/prepare-pages-videos.mjs yhu1mfy2vJ4`. As cópias são geradas em `public/videos/` e mantêm os tempos dos trechos. Inclua no commit os arquivos dessa pasta autorizados para distribuição.

Para conferir o resultado local, rode `pnpm build:pages` seguido de `pnpm exec vite preview --mode github-pages` e abra o caminho `/Judoquiz/`.

## O que está implementado

- 11 faixas, da branca/cinza à marrom, com representação visual e requisitos vinculados ao art. 8º do regulamento.
- Simulado local de 10 ou 20 questões. Na conta, quantidade personalizável. Os filtros por categoria e conteúdo ficam disponíveis no estudo sem pontos. No oficial o servidor define o programa obrigatório, embaralha as alternativas e avisa se faltarem questões.
- Treino livre, feedback, resultado por categoria e revisão de erros. Rodadas sem conta usam o armazenamento do navegador. Simulados autenticados entram no histórico da conta.
- Banco de 242 questões para as 11 faixas: 110 demonstrações técnicas da playlist, teoria por graduação, saudações, ukemi e kumi-kata. No modo cumulativo, cada faixa inclui as anteriores. Quando o filtro oferece menos questões que o total solicitado, a interface avisa e usa somente as disponíveis.
- A [playlist Kodokan × IJF Academy](https://www.youtube.com/playlist?list=PLtz539PTepc16H2iu5F3Q3D7_He1EYlIQ) foi catalogada: 100 técnicas, 10 demonstrações de saídas, 8 vídeos de visão geral e 1 abertura. Cada uma das 110 demonstrações técnicas ou saídas tem uma pergunta visual; os oito vídeos de visão geral não são tratados como técnicas individuais.
- As projeções fora dos cinco grupos do Go Kyô e duas técnicas fora das exigências de estrangulamento/chave de cotovelo aparecem **somente no treino complementar**. O simulado usa as técnicas vinculadas aos requisitos da FMJ. A distribuição de exemplos dentro do 1º Kyô e das imobilizações por faixa é editorial, pois o regulamento não nomeia as técnicas exigidas em cada etapa.
- Player em proporção 16:9, com pausa, reinício e reprodução dos trechos configurados. Em desenvolvimento e na prévia local, o player prefere os arquivos da pasta `Videos/`. A cobertura do nome, quando configurada, é fixa no simulado e opcional no treino.
- Catálogo por faixa com acesso à configuração do simulado. O resultado mostra acertos por categoria e dá acesso direto à revisão dos erros.

## Vídeos locais

Coloque os arquivos WebM ou MP4 na pasta `Videos/`, com nomes terminados em `_ID_DO_YOUTUBE.webm` ou `_ID_DO_YOUTUBE.mp4`, e reinicie o Vite. O identificador de 11 caracteres faz a associação com o banco. Na prévia de produção local, use `pnpm build` seguido de `pnpm exec vite preview`. A pasta `Videos/` é ignorada pelo Git. Apenas os arquivos de `public/videos/` entram na publicação.

Se um original não abrir no navegador, o player dá preferência à cópia compatível em `Videos/.browser/ID_DO_YOUTUBE.mp4`. Para originais MKV com vídeo H.264, o comando abaixo gera essa cópia sem recodificar e remove áudio, capítulos e metadados:

```powershell
New-Item -ItemType Directory -Path Videos/.browser -Force
ffmpeg -i "Videos/NOME_ID_DO_YOUTUBE.mkv" -map 0:v:0 -c:v copy -an -map_metadata -1 -map_chapters -1 -movflags +faststart "Videos/.browser/ID_DO_YOUTUBE.mp4"
```

O acervo local atual cobre os 112 vídeos de origem das questões, incluindo Ukemi e Kumi-kata. Se um arquivo estiver ausente em outra instalação, o quiz usa o player do YouTube.

## Fontes e limites editoriais

O único documento usado para definir o conteúdo curricular é o PDF **Regulamento para Exame e Promoção de Faixas e Graduação Inferior** da FMJ fornecido pelo usuário. A capa indica **2022**; o art. 18º e a assinatura final indicam aprovação em **5 de maio de 2018**. O nome do arquivo não foi usado como identificação da edição.

O art. 8º, p. 6, determina programa cumulativo. Os requisitos das duas primeiras faixas estão na p. 7. Os programas seguintes ocupam as pp. 7–11. Cada requisito e questão no código traz referência de página. Perguntas sobre a estrutura do regulamento, como o número de técnicas exigidas por faixa ou o grupo curricular citado, foram retiradas do quiz; esses dados continuam no catálogo de requisitos.

O regulamento cita projeções por Kyô, mas **não lista nominalmente essas técnicas**. Os 40 nomes dos cinco grupos foram mapeados com a apostila Judocon, pp. 35–44; a atribuição de uma técnica específica a uma faixa inicial do 1º Kyô é editorial e não uma exigência nominal da FMJ. A apostila também fundamenta classificações e explicações, sem substituir a sequência de graduações da FMJ, que é diferente. O regulamento apresenta grafias variáveis e prováveis erros de digitação. As questões sobre contagem conservam as grafias do PDF. Não foram criadas questões sobre passagens ambíguas, como a data `1822` na narrativa da p. 11. O texto chama Tóquio 1964 de participação olímpica não oficial e Munique 1972 de inclusão oficial; a [IJF registra inclusão oficial já para Tóquio 1964](https://www.ijf.org/news/show/tokyo-1964-the-first-chapter). O quiz pergunta apenas sobre a primeira aparição, em 1964.

A apostila Judocon fornece nomes, classificações e explicações de apoio, mas a FMJ define o conteúdo por faixa. Alguns termos de arbitragem do documento são históricos; as perguntas os identificam como vocabulário do programa e não como regras atuais de competição. Os vídeos são demonstrações visuais. A [IJF descreve a série conjunta com o Kodokan](https://www.ijf.org/news/show/kodokan-launched-official-youtube-channel).

## Cadastrar conteúdo

- **Graduação/requisito:** edite `src/content.ts`, mantendo `gradeId`, categoria e referência de página. A interface lê esse catálogo.
- **Técnica:** o manifesto `src/playlist.json` guarda os IDs, nomes, duração e grupos dos vídeos; `src/expandedContent.ts` cria técnica, mídia e pergunta. Não atribua à FMJ um nome de técnica que ela não enumera.
- **Mídia:** inclua um item em `media` com origem `youtube` ou `local`, ID/caminho, início e fim. Verifique o ID e o título no canal original antes de associar. Para arquivo próprio ou licenciado, use `source: 'local'` e `path` em `public/`.
- **Questão:** as perguntas teóricas adicionais estão em `src/theoryContent.ts`. Cada item precisa de quatro opções diferentes, uma única resposta e referência. Para reconhecimento visual, informe `mediaId` para vídeo ou `imagePath` para imagem; associe `techniqueId` quando houver técnica cadastrada. Use `scope: 'supplemental'` para material do treino que não deve entrar no simulado FMJ.

O frontend e a API compartilham esse catálogo e a lógica de seleção em `src/quiz.ts`.

## Pendências e uso privado

Todas as faixas têm questões próprias, mas o quiz não substitui a demonstração física exigida no exame. O levantamento atualizado está em [REFERENCIAS_VISUAIS.md](REFERENCIAS_VISUAIS.md). A cobertura teórica e o mapeamento editorial de técnicas devem ser revisados por um professor da FMJ antes de apresentar o conteúdo como preparação validada. Os vídeos de técnicas proibidas assinaladas pela Judocon entram apenas no treino complementar de reconhecimento, sem instrução de execução.

A sobreposição CSS ao player do YouTube é um **experimento temporário apenas para uso local e privado**. No simulado, ela permanece ligada quando configurada para o vídeo; no treino, pode ser ligada ou desligada. Os players não exibem os controles nativos. Use os botões do quiz para pausar e reiniciar. O player local mostra o trecho assim que o primeiro quadro está pronto. No YouTube, a tela de preparação cobre a busca do trecho. A sobreposição no YouTube pode contrariar as políticas da plataforma e não garante ocultação completa por todas as interfaces ou recursos de acessibilidade do player. Antes de distribuir, publicar ou usar versões editadas das demonstrações, revise as licenças e obtenha as autorizações necessárias. O projeto não deve ser publicado ou implantado com essa configuração experimental.

Para continuar: revisar as questões com um professor de judô, ajustar demonstrações que revelem o nome apesar da máscara e substituir o player experimental por vídeos próprios ou licenciados antes de preparar uma versão distribuível.
