# Regras deste projeto — Gestão Financeira Pessoal

## Repositório e publicação
- Repositório: `github.com/AfonsoFidanza/gestao` (remoto `origin`, ramo `main`).
- Site: `https://afonsofidanza.github.io/gestao/`, servido via GitHub Pages a partir do `main`.
- Antes de começar qualquer alteração, confirma que a pasta local está igual ao `origin/main`
  (`git fetch` + `git status`). A versão publicada é a referência — nunca trabalhes sobre uma
  cópia local desatualizada.

## Estrutura dos ficheiros
- `index.html` — HTML da app + o bloco do Firebase (`<script type="module">`), que fica inline.
  O nome tem de ser sempre `index.html` — é o que o GitHub Pages procura como página principal.
- `style.css` — todo o CSS.
- `app.js` — todo o JavaScript da app (script clássico, carregado no fim do `<body>`, sem `defer`).
- `guias/` — os guias em PDF, descarregados só quando são abertos.
- `manifest.json` + `icons/` — tornam a app instalável (PWA) com o nome **PerFin**. Os ícones
  são gerados a partir do logo original (`perfin_4.png`, 1024×1024, fundo `#14213D`).
  Os caminhos no manifest são relativos (`./`) por causa do subcaminho `/gestao/` do GitHub Pages.
  No iPhone, o ícone fica guardado na instalação: depois de mudar o ícone é preciso remover
  e voltar a adicionar ao ecrã principal.
- Se receberes uma nova versão da app com outro nome de ficheiro (ex: vinda de uma conversa
  no Claude.ai), renomeia para `index.html`. Se vier num ficheiro único (CSS e JS inline),
  avisa-me antes de a aplicar, porque tem de ser separada outra vez em `style.css` e `app.js`.
- Não cries outros ficheiros de código além destes, a menos que eu peça explicitamente.

## Cache (importante ao publicar)
- O `index.html` carrega `style.css?v=N` e `app.js?v=N`.
- Sempre que `style.css` ou `app.js` mudarem, sobe o número `v` correspondente no
  `index.html`. Sem isto, quem já visitou o site pode ficar com a versão antiga em cache.

## Antes de qualquer commit ou push
- Corre uma verificação de sintaxe ao JavaScript, para nunca publicar um ficheiro partido:
  `node --check app.js` e também o bloco `<script type="module">` do `index.html`.
- Confirma que os valores da app não mudaram quando a alteração não era suposto mudá-los
  (ex: comparar o património antes e depois com uma cópia de segurança exportada).
- Mostra-me sempre um resumo claro do que mudou (diff) entre a versão atual no
  repositório e a nova versão, antes de pedires confirmação.

## Confirmação obrigatória
- NUNCA faças commit ou push sem eu confirmar explicitamente que sim.
- Isto aplica-se mesmo que eu tenha dado a entender que "está tudo bem" —
  pede sempre uma confirmação clara e direta antes de publicar.
- Depois de eu confirmar, faz commit com uma mensagem descritiva (o que mudou e
  porquê, não apenas "update"), e depois o push.

## Notas gerais
- A app usa Firebase (autenticação + Firestore) para sincronização de dados —
  não alteres a configuração do Firebase (`firebaseConfig`, no `index.html`) sem confirmares comigo.
- Não alteres a chave de armazenamento local `livroRazao_teste_UI_v1` (em `app.js`).
- Testar localmente: `python3 -m http.server 8000` na pasta e abrir `http://localhost:8000`.
  Com login, as alterações feitas em `localhost` vão para os dados reais no Firestore.
- O `renderAll()` desenha primeiro o ecrã ativo e os outros em segundo plano. Há passos que
  escrevem noutros ecrãs (ex: o do Crédito também escreve nas Projeções; Recorrentes e
  Overrides escrevem nas Transações) — não adies o desenho de ecrãs escondidos sem ter isto em conta.
