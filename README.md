# Judô Quiz

Aplicação de preparação para exames de graduação de judô. A plataforma é independente e **não representa exame oficial da FMJ**. A pontuação indica apenas desempenho no quiz.

## Iniciar com Neon

**O Neon é o banco principal do Judô Quiz.** A API roda neste computador e acessa o PostgreSQL hospedado no Neon. Para desenvolver com contas, turmas e histórico, você só precisa de Node.js 22.12 ou superior, pnpm e acesso à branch de desenvolvimento. A instalação de [PostgreSQL local para testes](#postgresql-local-para-testes) é opcional.

### Preparar o ambiente

Na raiz do repositório, instale as dependências e confira a proteção dos arquivos de conexão. Os exemplos usam PowerShell. A verificação de 16/12/2026 usou Node.js 26.13 e pnpm 11.25.

```powershell
pnpm install --frozen-lockfile
git check-ignore -v -- .env.v1-app .env.v1-migrate
git ls-files -- .env.v1-app .env.v1-migrate
```

O primeiro comando Git deve mostrar os dois arquivos ignorados. O segundo deve retornar vazio. Se o ambiente já estiver configurado, siga para [iniciar a API e o frontend](#iniciar-a-api-e-o-frontend).

No console do Neon, selecione o projeto `empty-tooth-37103592`, a branch de desenvolvimento `dev-judoquiz-v1-01a27c72` (`br-nameless-water-becqh7xf`) e o banco `judoquiz`. Salve cada URL de conexão em uma única linha no arquivo correspondente, sem nome de variável.

| Arquivo na raiz | Papel no banco | Quando é necessário |
| --- | --- | --- |
| `.env.v1-app` | `judoquiz_app` | Verificar a conexão, iniciar a API e rodar testes de integração |
| `.env.v1-migrate` | `judoquiz_migrator` | Aplicar migrações, promover o primeiro administrador e rodar testes de integração |

Mantenha essas URLs fora do Git, dos comandos e do frontend. O modo Neon dispensa `.env.neon`, as senhas do PostgreSQL local e `pnpm db:bootstrap`. O [controle de destino](server/target.ts) exige conexão direta com TLS `verify-full` e confere a branch, o banco, o esquema `public`, o papel e a permissão de criação.

### Iniciar a API e o frontend

No primeiro terminal, verifique a conexão e inicie a API. A verificação deve identificar `judoquiz_app` no banco `judoquiz` com `schema_create` igual a `false`.

```powershell
pnpm check:neon
```

Se houver migrações pendentes, execute `pnpm db:neon` antes de iniciar a API. A branch de desenvolvimento já tem a migração 001 registrada. Se esse registro faltar, o migrador interrompe a operação. Confira o destino antes de prosseguir e nunca reaplique a 001 sobre dados existentes.

```powershell
$env:FRONTEND_ORIGIN='http://localhost:5173'
pnpm api:neon
```

Mantenha a API aberta. No segundo terminal, na raiz do projeto, aponte o frontend para a API.

```powershell
$env:VITE_API_URL='http://127.0.0.1:3001'
pnpm dev --strictPort
```

Abra [o Judô Quiz](http://localhost:5173). O endereço `127.0.0.1:3001` identifica a API em execução na máquina. Os dados das contas e turmas ficam no Neon.

### Primeiro administrador de desenvolvimento

Cadastre a conta pela interface. Se ainda não houver administrador na branch Neon, execute o comando abaixo, substituindo `SEU_USUARIO` pelo nome cadastrado.

```powershell
node --import tsx server/manage.ts promote SEU_USUARIO --neon-dev
```

Entre novamente na conta após a promoção, que revoga as sessões anteriores. As concessões seguintes exigem autorização de outro administrador no painel e justificativa.

### Estudo sem API

Para estudar sem contas nem banco de dados, abra um terminal separado no PowerShell 7.7 e execute os comandos abaixo. A variável vazia desativa a conexão com a API mesmo se houver um valor no arquivo `.env`.

```powershell
$env:VITE_API_URL=''
pnpm dev
```

A interface da V1 é a mesma nos dois modos. Sem API, a página inicial oferece **Escolher faixa** e **Treino livre**. Visitantes podem consultar os requisitos das 11 faixas, fazer simulados e revisar as respostas. As questões e os gabaritos vêm no pacote e os resultados ficam no navegador. Contas, turmas e pontuação virtual exigem a API.

## API e contas

O backend usa Node.js, TypeScript, Express e o driver `pg`, com até cinco conexões por pool. A API consulta o papel atual da conta a cada requisição autenticada.

### Frontend e API hospedada

O piloto usa o Pages para a interface, Render Free para a API e um projeto Neon Free dedicado, `judoquiz-pages-piloto`. A branch do banco é `pages-piloto`. O [Blueprint](render.yaml) define o plano Free, a região Ohio, deploy manual e a origem planejada `https://judoquiz.com.br`. A primeira chamada após 15 minutos de inatividade pode levar cerca de um minuto. Rodadas de visitantes em andamento ficam na memória da API. Os resultados de usuários autenticados persistem no Neon. [Limites do Render Free](https://render.com/docs/free)

1. Antes de atualizar o esquema em produção, confirme o backup, a recuperação isolada e a janela de manutenção. Desabilite o deploy automático da API e mantenha a aprovação manual do Pages. Use a credencial do migrador em um terminal autorizado. A configuração do piloto nesta máquina usa arquivos ignorados pelo Git.

   ```powershell
   $env:NEON_PRODUCTION_BRANCH_ID='br-green-voice-bn02hl7s'
   $env:MIGRATION_DATABASE_URL=(Get-Content -Raw .env.pages-migrate).Trim()
   try { pnpm db:production } finally { Remove-Item Env:MIGRATION_DATABASE_URL }
   $env:DATABASE_URL=(Get-Content -Raw .env.pages-app).Trim()
   try { pnpm check:production } finally { Remove-Item Env:DATABASE_URL }
   ```

2. Configure o Web Service conforme o Blueprint, com a conexão de `judoquiz_app` em `DATABASE_URL`. O processo confere branch, banco, TLS e privilégios na inicialização. Verifique HTTP 200 em `/healthz`.
3. No repositório GitHub, abra **Settings → Secrets and variables → Actions → Variables** e defina `VITE_API_URL` como a origem HTTPS do Render, sem `/api`. Após concluir os critérios de liberação do manifesto, selecione o modo `connected` em **Publicar no GitHub Pages** para incorporar o endereço ao frontend.
4. Acesse o Pages, cadastre uma conta, conclua um simulado e abra o histórico em outra sessão com a mesma conta. Para conceder o primeiro acesso administrativo, use `pnpm db:promote:production SEU_USUARIO` no ambiente do migrador depois do cadastro. Para enviar códigos de recuperação, siga a [configuração de e-mail](#recuperação-de-senha).

### Contas e pontuação

- `POST /api/accounts`, `POST /api/sessions`, `DELETE /api/sessions/current` e `GET/PATCH/DELETE /api/me` atendem cadastro, sessão e perfil. O login devolve um token Bearer mantido apenas na memória do navegador, válido por oito horas para contas comuns ou uma hora para administradores. Recarregar a página exige entrar novamente. Alterações de perfil e exclusão exigem a senha atual. A confirmação de logout remoto depende da resposta da API.
- `POST /api/attempts` inicia o simulado autenticado. Envie `{answers: [{questionId, selected}]}` a `POST /api/attempts/:id/finish`. Use `GET /api/attempts` para as 100 finalizações mais recentes e `GET /api/attempts/:id` para uma tentativa própria. O servidor guarda o baralho usado na tentativa e devolve o resultado já gravado em reenvios.
- `GET /api/admin/accounts` lista contas para administradores. O painel de gestão em `/gestao` usa `GET /api/manage` e `POST /api/manage`. O diretório administrativo omite saldo e faixa virtual.
- D02 substitui os valores provisórios. Cada acerto vale 10 e cada erro desconta 15. O saldo tem piso zero. Em `src/progression.ts` cada faixa tem um valor de entrada e outro para permanecer. O simulado oficial sorteia o programa obrigatório cumulativo da faixa vigente, sem filtros. Branca usa o primeiro conjunto Branca/Cinza. A elegibilidade é conferida na abertura e na entrega. Treinos, outras faixas e atividades docentes ficam no histórico sem movimentar o saldo.
- Com `VITE_API_URL` definido, o cliente recebe a lista de graduações e requisitos. O Vite exclui os módulos de questões e respostas. O servidor só retorna a correção individual depois da escolha no estudo. Em atividade de turma, o servidor controla a liberação da revisão. O editor administrativo continua exigindo acesso ao banco completo.
- Sem conta, no site conectado, o visitante usa `POST /api/practice/availability`, `POST /api/practice` e `PATCH /api/practice/:id`. Cada rodada vale por uma hora ou até o reinício do processo. As respostas corrigidas e o resultado concluído ficam no navegador. Não há pontos ou matrícula. Uma instalação com várias réplicas precisará de afinidade de sessão ou armazenamento compartilhado para essas rodadas.
- O build independente sem API precisa das respostas para a correção local. Não distribua esse build em um ambiente de avaliação que dependa de sigilo. Uma questão usada em treino e atividade também pode ser reconhecida pelo aluno. A proteção do pacote conectado impede a inclusão em massa do gabarito e não torna o conteúdo inédito.

## V1 em desenvolvimento

Consulte a [matriz de cobertura](COBERTURA-V1.md) antes de publicar. A referência é o DOCX 1.2 de 15/12/2026. A V1 atende contas convencionais. Kids e cobrança continuam fora do produto.

### Percorrer os fluxos

1. Abra [o frontend](http://localhost:5173) em perfis separados do navegador para cada participante. O primeiro administrador pode aprovar uma solicitação em **Administração**. A solicitação parte de **Minha conta** e pede nome completo, academia, graduação e justificativa. A aprovação preserva o acesso de aluno.
2. Com o acesso docente, abra **Turmas**, crie uma turma e convide um aluno por usuário ou compartilhe o link. Quem entra por código ou link aguarda aprovação. Um professor pode participar como aluno de outra turma. As permissões de auxiliar são configuradas na turma pelo responsável.
3. Na turma, use **Novo simulado**, selecione questões, confira regras, prévia e destinatários e publique. Selecionar outras turmas cria rascunhos independentes. O aluno responde em **Turmas** e consulta a nota ali ou no histórico. O professor acessa as entregas em `/professor/entregas`. Notas e respostas individuais têm permissões distintas.
4. Para pontuar, inicie **Simulado da minha faixa**. A quantidade autenticada vai de 1 a 100. O servidor informa a disponibilidade antes do início. Use **Pausar rodada** e retome pela conta. O histórico filtra as últimas 100 tentativas por data, modalidade, faixa e turma. Revisões liberadas permitem favoritar, relatar um erro e rever o trecho de mídia.
5. Antes de excluir uma conta, confira as turmas afetadas. Se quiser preservá-las, transfira a responsabilidade e aguarde o aceite. Arquivamento e convite pendente não impedem a exclusão. Os demais alunos conservam as próprias entregas.

### Migrações e retomada

A 002 cria perfis, permissões e turmas, registra as autorizações docentes, as atividades, os destinatários, o estado das respostas, correções do banco, favoritos, denúncias e auditoria. Preserva IDs, hashes, sessões, faixas e saldos legados literalmente. Não reclassifica resultados. A próxima rodada elegível usa a faixa persistida e a nova tabela. Tentativas legadas em aberto sem prova de sorteio oficial ficam sem efeito no saldo. O perfil convencional tem ID separado e relação um para um com a conta. O histórico legado continua referenciando a conta.

A 003 adiciona a função restrita de concessão e revogação administrativa, a justificativa na auditoria, os rascunhos editoriais e o tratamento dos relatos de erro. Alterar o acesso administrativo ou suspender uma conta encerra as sessões afetadas. O papel da API continua sem permissão direta de atualização da coluna de papel administrativo.

A 004 acrescenta confirmação de e-mail e um endereço pendente para alterações de perfil. Contas existentes precisam confirmar o endereço antes de habilitar a recuperação. Durante o corte, sessões e códigos de recuperação antigos são revogados, preservando histórico, pontuação, contas e vínculos. A 005 reserva um orçamento global de envios no PostgreSQL, compartilhado por todas as instâncias da API. Valide a atualização em banco descartável antes de aplicá-la no destino autorizado. Na entrada pública atual do Render, configure `API_CLIENT_IP_HEADER=cf-connecting-ip`: os limitadores usam esse endereço validado pelo edge e ignoram `X-Forwarded-For`. Na ausência de um endereço válido, usam o endereço do socket. Solicitações privadas da rede do Render exigirão reavaliar a confiança de origem antes de adicionar outros serviços.

O migrador aplica os scripts e registra os nomes numa única transação com trava consultiva. Se falhar, corrija a causa e repita no mesmo destino verificado. Para recuperar após uma migração confirmada, restaure primeiro em outra branch ou cópia local a partir do backup anterior, compare as linhas de histórico e prepare uma migração corretiva. Não remova registros de controle para forçar reexecução.

A API salva cada resposta antes de avançar. Na tela ativa o cliente envia presença a cada 30 s. Pausar registra a interrupção imediatamente. Depois de 90 s sem presença, considera-se interrompida a partir da última presença mais 90 s. No simulado oficial da faixa vigente, a primeira interrupção fixa o limite de 24 horas. O estudo livre não recebe esse limite. A API agenda o vencimento mais próximo e verifica pendências também ao iniciar. Se ficar desligada, regulariza ao voltar. Uma nova entrega vencida só usa respostas já salvas. Saldo e resultado usam a mesma transação com bloqueio por conta. A atividade de turma usa o menor prazo entre duração e término. Pausar uma atividade permite sair com o relógio correndo. Saída, remoção e encerramento concluem as abertas com respostas registradas. A exclusão de turma mantém as versões nas tentativas dos alunos.

## Verificações e testes

### Sem banco de dados

```powershell
pnpm test
pnpm build
pnpm test:connected
```

O teste `test:connected` gera artefatos temporários dos modos normal e Pages conectados e do Pages independente. Confere os módulos e explicações do banco, a ausência do script experimental e o manifesto de distribuição. O build normal local permite API de loopback ou ausência de API. O Pages exige a escolha explícita de release (veja abaixo).

### Integração com Neon

Para testar a API no banco principal de desenvolvimento, configure os dois arquivos de conexão do Neon e execute `pnpm test:neon`. O teste cria e remove contas sintéticas, verifica a promoção administrativa e deixa eventos de auditoria sem vínculo pessoal. Use somente a branch de desenvolvimento indicada acima.

### PostgreSQL local para testes

Use esta alternativa para testar a API sem gravar no Neon. Os roteiros `test:upgrade` e `test:browser` exigem essa instalação local. Quem usa apenas a aplicação com Neon pode pular esta seção.

Prepare uma instância de testes em `127.0.0.1:5432`, com banco `judoquiz`, esquema `public` e login `judoquiz_app` com `CONNECT` no banco e `USAGE` no esquema. O administrador local é `postgres`. O migrador usa o login dedicado `judoquiz_migrator`.

```powershell
git check-ignore -v -- .env .env.migrations
git ls-files -- .env .env.migrations
if (-not (Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Confira que o Git ignora os dois arquivos e que nenhum deles está versionado. Preencha `POSTGRES_ADMIN_PASSWORD` e `JUDOQUIZ_APP_PASSWORD` diretamente no `.env` com as senhas locais. Use aspas se a senha contiver espaços ou `#`. O inicializador codifica os caracteres da URL em memória.

```powershell
pnpm db:check
pnpm db:bootstrap
pnpm db:migrate
pnpm test:db
pnpm test:upgrade
```

Na primeira instalação, `db:bootstrap` cria a credencial do migrador em `.env.migrations`. Restrinja o acesso a esse arquivo. O comando `db:migrate` aplica as migrações locais. O teste `test:db` executa a integração na instância de testes. O teste `test:upgrade` usa o administrador local em dois esquemas temporários e desfaz as alterações ao terminar.

Para testes manuais, use `pnpm api:local` em vez de `pnpm api:neon` e inicie o frontend como no [fluxo principal](#iniciar-a-api-e-o-frontend). Use uma única API por porta. Para promover a primeira conta de teste nessa instância, use `pnpm db:promote SEU_USUARIO`.

Para trocar as senhas locais sem registrá-las no histórico do terminal, abra o `psql` como administrador, execute `\password postgres` e `\password judoquiz_app` e atualize o `.env`.

#### Testes no Chrome

O roteiro de navegador usa contas sintéticas no PostgreSQL local, Vite na porta 5179 e uma API de teste em porta aleatória. Se o Playwright estiver instalado fora do projeto, ajuste `PLAYWRIGHT_MODULE` para o caminho do módulo disponível na sua máquina. O exemplo abaixo usa o cache da máquina de desenvolvimento.

```powershell
$env:PLAYWRIGHT_MODULE="$HOME/AppData/Local/npm-cache/_npx/31e32ef8478fbf80/node_modules/playwright"
pnpm test:browser
pnpm test:offline
```

O roteiro lê [as dimensões do Figma](test/figma-v1.json), confere 202 pares e percorre uma seleção de telas. Gera capturas e o índice local em `output/playwright/v1/index.html` a partir da [matriz de cobertura](COBERTURA-V1.md). Para reconstruir só o índice, use `node test/visual-index.mjs`.

Execute `pnpm test:offline` depois de gerar o índice. O teste compila uma cópia temporária local sem API, bloqueia requisições externas da página de estudo e verifica navegação por hash, correção, revisão, recarga e o índice visual. Para gerar a versão independente local, use `pnpm build` no terminal configurado para [estudo sem API](#estudo-sem-api). Para testar o artefato independente de distribuição, defina também `$env:JUDOQUIZ_RELEASE_MODE='independent'` antes de executar `pnpm build:pages`.

## Recuperação de senha

`server/delivery.ts` implementa a [API de envio do Resend](https://resend.com/docs/api-reference/emails/send-email). É opcional. Use um endereço de domínio verificado em `JUDOQUIZ_EMAIL_FROM` e uma chave com permissão de envio em `JUDOQUIZ_RESEND_KEY`. Injete ambas exclusivamente no ambiente do processo da API antes de iniciá-la. O script de desenvolvimento não carrega essas duas configurações automaticamente de um arquivo. Não use o prefixo do Vite. Não inclua os valores em comandos, logs, commits ou capturas.

O domínio de envio dedicado planejado é `notify.judoquiz.com.br`. Use uma chave com acesso somente de envio, restrita a esse domínio. A migração 005 protege o plano Free com janelas móveis de 10 tentativas por segundo, 100 por 24 horas e 3.000 por 31 dias. A reserva é feita no PostgreSQL antes de chamar o provedor e continua contabilizada se a entrega falhar. O registro contém apenas o instante da reserva, sem destinatários ou códigos de verificação.

Sem configuração, a recuperação e a solicitação de confirmação respondem 503. Uma configuração incompleta impede a inicialização. Antes de habilitar recuperação, o usuário confirma o endereço em Minha conta → Segurança. Ao alterar o e-mail, o novo endereço permanece pendente até confirmação e a recuperação fica suspensa. Um pedido válido gera código de uso único por 30 minutos; o banco guarda apenas o resumo criptográfico. Troca de senha/e-mail e suspensão invalidam códigos anteriores. A resposta de recuperação é genérica e o envio ocorre fora da resposta HTTP. Existem limites de IP, conta e endereço no processo da API; para múltiplas instâncias, configure mecanismo compartilhado antes de ampliar a escala. A confirmação real de entrega exige credenciais, remetente e destinatário autorizados.

## Gestão, mídia e relatórios

- Acesse `/gestao` para usuários, pedidos docentes, banco, programa e auditoria. Em **Banco oficial**, selecione uma questão ou crie uma nova. Escolha a demonstração, confira a prévia, informe referência, autoria e licença e marque a autorização. Um vídeo pode ter o trecho reduzido dentro dos limites cadastrados. Mídias sem autorização podem ficar em rascunho. A API valida as condições de publicação mesmo sem o formulário. O trecho e os dados editoriais integram a versão em JSON. As versões anteriores permanecem nas tentativas.
- Em **Banco oficial → Arquivos e fontes**, filtre por tipo ou nome. A tela mostra o arquivo, a fonte, as questões publicadas, arquivadas e em rascunho que usam a demonstração. A edição é por questão. Não faz upload nem publica arquivos. Para cadastrar novas fontes locais, use as instruções de conteúdo e vídeos abaixo. A permissão de uso na plataforma não implica permissão para redistribuição.
- Em `/professor/entregas`, selecione atividade e aluno. A lista mostra pendentes, aproveitamento abaixo da meta, nota considerada, duração e comentários. As respostas detalhadas exigem permissão específica. A conclusão usa os destinatários atuais. A média docente de uma atividade usa uma nota por aluno que entregou, conforme a regra configurada no simulado. Notas zero participam. Ausências ficam fora. Os dados de ex-alunos continuam consultáveis na atividade. Não há comparação anônima entre alunos ou estatística de erros por questão.

## Preparar publicação no GitHub Pages

O workflow exige a seleção explícita de `connected` ou `independent`. No modo conectado, a variável de Actions `VITE_API_URL` deve conter uma origem HTTPS válida, sem caminho, parâmetros ou barra final. No modo independente, a URL deve estar vazia; o catálogo e o gabarito ficam no pacote por definição. A V1 é formativa: a proteção da revisão e da pontuação não garante ineditismo de questões compartilhadas com estudo público.

O manifesto `release-assets.json` registra a decisão de distribuição, os ativos aprovados (caminho, SHA-256 e referência de autorização), excluídos (caminho e justificativa) e pendentes. Em 23/12/2026, o responsável pelo Judô Quiz aprovou os 125 arquivos públicos, incluindo os 112 vídeos, todos identificados por hash. O build de distribuição copia somente ativos aprovados e o workflow bloqueia upload/publicação enquanto `readyForDistribution` não estiver aprovado, houver pendências ou o inventário divergir de `public/`. A publicação do site ainda depende das demais verificações de liberação e de decisão explícita de publicação.

O projeto está configurado para o repositório `dpmaia/Judoquiz`. O piloto usa `https://dpmaia.github.io/Judoquiz/` e a publicação planejada usa `https://judoquiz.com.br/`. A compilação aceita `/Judoquiz/` para o piloto ou `/` para o domínio próprio, mantém a navegação por `#` nos dois destinos do Pages e ajusta os caminhos dos arquivos locais. O desenvolvimento local continua usando os endereços normais.

O fluxo em `.github/workflows/deploy-pages.yml` é **manual**: enviar alterações para o GitHub não publica o protótipo automaticamente. Quando o conteúdo e os vídeos estiverem prontos para distribuição:

1. Submeta as alterações por pull request para a branch `main`. O workflow **Verificar segurança e build** valida a integração sem publicação.
2. Com autorização de release, configure DNS e o domínio próprio no Pages e confirme HTTPS. A origem do frontend no Render deve corresponder ao domínio escolhido.
3. Em **Settings → Pages → Build and deployment → Source**, selecione **GitHub Actions**.
4. Em **Actions → Publicar no GitHub Pages**, escolha **Run workflow**, informe o modo e o caminho base correspondentes ao domínio e aprove o ambiente `github-pages` após validar o artefato.

O fluxo instala as dependências a partir de `pnpm-lock.yaml`, roda testes, compila e confere exatamente o `dist` antes de enviar o artefato. O job de publicação tem permissões próprias e depende da aprovação do build. Para conferir uma compilação local do Pages, defina `$env:JUDOQUIZ_RELEASE_MODE`, a `VITE_API_URL` correspondente ao modo e `$env:JUDOQUIZ_PAGES_BASE='/'` para o domínio próprio (ou `'/Judoquiz/'` para o piloto) antes de executar `pnpm build:pages` e `pnpm verify:release`. Esses comandos geram e inspecionam arquivos locais.

### Incluir vídeos na publicação

Coloque os vídeos autorizados em `public/videos/` com o nome `ID_DO_YOUTUBE.mp4` ou `ID_DO_YOUTUBE.webm`. Cadastre no manifesto a aprovação de distribuição e o hash correspondente de cada arquivo. O build de release inclui esses arquivos aprovados e o quiz os associa ao banco pelo identificador de 11 caracteres. Vídeos sem aprovação ficam indisponíveis no release.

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

A sobreposição CSS ao player do YouTube é um experimento apenas para uso local e privado. O build de distribuição exclui o player experimental e seu script externo. A política CSP da SPA de distribuição permite apenas scripts próprios. O player local mostra o trecho assim que o primeiro quadro está pronto e mantém pausa, reinício e máscara. O player informa a origem dos vídeos no Instituto Kodokan (Kodokan × IJF Academy), os direitos reservados e a ausência de afiliação do Judô Quiz com o Kodokan. A aprovação de distribuição do responsável está registrada no manifesto. A publicação permanece condicionada às verificações do ambiente hospedado.

Para continuar: revisar as questões com um professor de judô, ajustar demonstrações que revelem o nome apesar da máscara e concluir as verificações operacionais antes da publicação.
