/** Os textos da seção Chats. */
export interface Wording {
  readonly newChat: string;
  readonly untitled: string;
  /** Os grupos das conversas na barra: o que espera a pessoa, o que ela não leu, o resto e o que roda. */
  readonly waitingYou: string;
  readonly toRead: string;
  readonly recent: string;
  readonly running: string;
  /** A busca que não achou nenhuma conversa. */
  readonly noChatFound: string;
  readonly chatsFailed: string;
  readonly chatFailed: string;
  readonly starterTitle: string;
  readonly starterHint: string;
  readonly welcomeTitle: string;
  readonly welcomeHint: string;
  readonly connect: string;
  readonly account: string;
  readonly accountHint: string;
  readonly noAccounts: string;
  readonly unlinked: string;
  readonly message: string;
  readonly messageHint: string;
  /** O convite da caixa numa sala: a mensagem vai para quem a conduz. */
  readonly messageTo: (name: string) => string;
  /** A marca de um turno retomado depois que o servidor parou no meio dele. */
  readonly resumed: string;
  /** A marca de uma rodada dos evals do agente, e como cada um terminou. */
  readonly evalsRound: (round: string, of: string) => string;
  /** Um eval que não terminou, e um que saiu com um código (já escrito). */
  readonly evalUnfinished: string;
  readonly evalExit: (code: string) => string;
  /** Como a rodada terminou: todos os evals passaram, ou algum falhou. */
  readonly evalsAllPassed: string;
  readonly evalsSomeFailed: string;
  /** O que pressionar uma rodada de evals faz: abrir a execução dos testes. */
  readonly evalOpenRun: string;
  /**
   * As ferramentas do próprio app na conversa, cada uma numa faixa: o que a faixa diz enquanto a
   * ferramenta roda, como cada coisa ficou e o que pressionar abre.
   */
  readonly own: {
    readonly tests: string;
    readonly sandboxStart: string;
    readonly sandboxStatus: string;
    readonly sandboxStop: string;
    readonly pullOpening: string;
    readonly pull: (number: string) => string;
    readonly pullOpened: string;
    readonly failed: string;
    readonly openSandbox: string;
    readonly openPull: string;
    readonly testStates: Readonly<Record<string, string>>;
    readonly sandboxStates: Readonly<Record<string, string>>;
  };
  /**
   * Um comando que o agente deixou rodando em background, numa faixa da conversa: o que ela diz, a
   * máquina e o chat de onde ele veio, como ele está e o botão de parar.
   */
  readonly background: {
    readonly title: string;
    /** A faixa enquanto a ferramenta ainda não respondeu. */
    readonly starting: string;
    readonly machine: (name: string) => string;
    readonly chat: (title: string) => string;
    readonly stop: string;
    readonly running: string;
    /** Terminou sozinho, com o código (já escrito). */
    readonly exited: (code: string) => string;
    /** Terminou morto por um sinal de fora, sem código. */
    readonly signaled: string;
    readonly stoppedByPerson: string;
    readonly stoppedByAgent: string;
    /** O comando não está na lista da máquina: o servidor reiniciou depois que ele começou. */
    readonly gone: string;
  };
  readonly send: string;
  /** O botão de enviar enquanto o turno roda: a mensagem entra no meio dele. */
  readonly steer: string;
  /** O convite da caixa enquanto o turno roda. */
  readonly steerHint: string;
  readonly stop: string;
  readonly attach: string;
  readonly removeImage: (name: string) => string;
  readonly removeChat: string;
  readonly working: string;
  /** O raciocínio do modelo, fechado num quadro: o nome dele e, enquanto chega, que está pensando. */
  readonly thought: string;
  readonly thinking: string;
  /** Copiar a resposta que fecha o turno, e o aviso de que copiou. */
  readonly copy: string;
  readonly copied: string;
  /** Copiar o texto de uma mensagem da pessoa. */
  readonly copyMessage: string;
  /** A spec da execução: o campo da seção lateral, a versão e quando, abrir e a seção dela. */
  readonly spec: string;
  readonly specVersion: (version: string, when: string) => string;
  readonly showSpec: string;
  readonly specTitle: (version: string) => string;
  readonly specVersionTab: (version: string) => string;
  readonly specFailed: (message: string) => string;
  /** O contexto em uso, só com os tokens, e com a janela e a porcentagem (já escritos). */
  readonly context: (used: string) => string;
  readonly contextOf: (used: string, limit: string, share: string) => string;
  readonly ranTools: (count: number) => string;
  readonly runningTools: (count: string) => string;
  readonly output: string;
  readonly hideOutput: string;
  readonly loading: string;
  readonly fileFailed: string;
  /** O título de um pedido de permissão: usar a ferramenta. */
  readonly askPermission: (tool: string) => string;
  readonly allow: string;
  readonly allowAlways: string;
  readonly deny: string;
  /** Como a pessoa respondeu um pedido de permissão, no histórico. */
  readonly decisions: Readonly<Record<'allow' | 'always' | 'deny', string>>;
  readonly askQuestions: string;
  readonly otherAnswer: string;
  /** Embaixo da opção de escrever a resposta, e no campo vazio dela. */
  readonly otherAnswerHint: string;
  readonly reply: string;
  /** Uma pergunta sem resposta (o turno parou antes), no histórico. */
  readonly unanswered: string;
  /** O título de um pedido de aprovação: os itens que um eval apontou na branch. */
  readonly askApproval: (branch: string) => string;
  readonly approveHint: string;
  readonly approve: string;
  /** Como a pessoa respondeu um pedido de aprovação, no histórico (quantos itens de quantos). */
  readonly approvedOf: (approved: string, asked: string) => string;
  /** As seções da barra lateral, pelo que o chat está fazendo. */
  /** O que cada chat da barra está fazendo, dito pelo ponto e pela linha de baixo. */
  readonly asking: string;
  readonly answering: string;
  readonly busy: string;
  readonly unread: string;
  /** Os chats arquivados, guardados no fim da barra. */
  /** As conversas arquivadas de um lugar, na galeria. */
  readonly archivedChats: string;
  readonly noArchived: string;
  /** Quando a conversa foi arquivada. */
  readonly archivedOn: (date: string) => string;
  readonly moreArchived: string;
  readonly archiveChat: string;
  /** Recolher e mostrar os agentes de uma sala, na árvore embaixo do orquestrador. */
  readonly foldRoom: string;
  readonly unfoldRoom: string;
  /** Quantas conversas um agente da sala tem (uma por tarefa que recebeu), ao lado do nome. */
  readonly conversations: (count: number) => string;
  readonly unarchiveChat: string;
  /** O convite da caixa de uma conversa arquivada: por que ela não recebe mensagem. */
  readonly archivedComposer: string;
  /** Por que a tarefa não pode ser arquivada agora. */
  readonly archiveBusy: string;
  /** O que aparece embaixo do nome de uma conversa com uma sala, na barra. */
  readonly room: (name: string) => string;
  /** Na conversa de vários agentes: parar um deles. */
  readonly stopAgent: (name: string) => string;
  /** Quem é que pede, quando o pedido é de um agente que trabalha para o chat aberto. */
  readonly askedBy: (name: string) => string;
  /** Uma linha de subagente na conversa: a parte dele e o modelo, e que pressioná-la o abre ao lado. */
  readonly openHelper: (label: string, model: string) => string;
  /** Uma parte passada a um subagente que ainda não começou (ou não começou nunca). */
  readonly helperWaiting: (label: string) => string;
  /** O que pressionar uma linha de subagente faz, escrito no fim dela. */
  readonly openSubagent: string;
  /** Onde o chat de um projeto trabalha: o nome da escolha, a dica dela e as opções fixas. */
  readonly workspace: string;
  readonly workspaceHint: string;
  readonly projectFolder: string;
  readonly newWorktree: string;
  /** O visualizador de imagens: abrir uma, onde se está e passar entre elas. */
  readonly viewImage: (name: string) => string;
  readonly imagePosition: (position: string, total: string) => string;
  readonly previousImage: string;
  readonly nextImage: string;
}

export const enCatalog: Wording = {
  newChat: 'New chat',
  untitled: 'Untitled chat',
  waitingYou: 'Waiting for you',
  toRead: 'To read',
  recent: 'Recent',
  running: 'Running',
  noChatFound: 'No conversation found',
  chatsFailed: 'Could not read the chats.',
  chatFailed: 'Could not read this chat.',
  starterTitle: 'A chat of its own',
  starterHint:
    'Talk straight to Claude Code or Codex, without an agent. The whole history is saved in ~/.verbo-ade/chats.',
  welcomeTitle: 'Connect a provider',
  welcomeHint:
    'Verbo ADE chats through your own Claude Code or Codex account. Connect one to start talking.',
  connect: 'Connect a provider',
  account: 'Account',
  accountHint: 'The account of the provider the chat runs in.',
  noAccounts: 'Connect an account in Settings to start a chat.',
  unlinked: 'This chat has no account on this machine.',
  message: 'Message',
  messageHint: 'Ask anything… (Enter sends, Ctrl+Enter breaks the line)',
  workspace: 'Where to work',
  workspaceHint: 'Fixed after the first message.',
  projectFolder: 'Project folder',
  newWorktree: 'New worktree',
  messageTo: (name) => `Message @${name}… (Enter sends, Ctrl+Enter breaks the line)`,
  resumed: 'Resumed after the server restarted',
  evalsRound: (round, of) => `Evals · round ${round} of ${of}`,
  evalUnfinished: 'did not finish',
  evalExit: (code) => `exit code ${code}`,
  evalsAllPassed: 'All passed',
  evalsSomeFailed: 'Some failed',
  evalOpenRun: 'Open the run',
  own: {
    tests: 'Tests',
    sandboxStart: 'Starting the sandbox',
    sandboxStatus: 'Checking the sandbox',
    sandboxStop: 'Stopping the sandbox',
    pullOpening: 'Opening the pull request',
    pull: (number) => `Pull request #${number}`,
    pullOpened: 'Opened',
    failed: 'Failed',
    openSandbox: 'Open the sandbox',
    openPull: 'Open on GitHub',
    testStates: {
      queued: 'Queued',
      running: 'Running',
      passed: 'Passed',
      failed: 'Failed',
      cancelled: 'Cancelled',
      error: 'Error',
    },
    sandboxStates: {
      stopped: 'Stopped',
      queued: 'Queued',
      preparing: 'Preparing',
      starting: 'Starting',
      running: 'Up',
      stopping: 'Stopping',
      failed: 'Down',
    },
  },
  background: {
    title: 'In background',
    starting: 'Starting in background',
    machine: (name) => `machine ${name}`,
    chat: (title) => `chat ${title}`,
    stop: 'Stop',
    running: 'Running',
    exited: (code) => `Exited (code ${code})`,
    signaled: 'Ended by a signal',
    stoppedByPerson: 'Stopped by you',
    stoppedByAgent: 'Stopped by the agent',
    gone: 'No longer on this machine',
  },
  send: 'Send',
  steer: 'Send now, without waiting for the turn to end',
  steerHint: 'Add something while the agent works… (Enter sends now)',
  stop: 'Stop',
  attach: 'Attach images',
  removeImage: (name) => `Remove ${name}`,
  removeChat: 'Delete chat',
  working: 'Working…',
  thought: 'Thought',
  thinking: 'Thinking…',
  copy: 'Copy the answer',
  copied: 'Copied',
  copyMessage: 'Copy the message',
  spec: 'Spec',
  specVersion: (version, when) => `Version ${version} · ${when}`,
  showSpec: 'Show the spec',
  specTitle: (version) => `Spec · version ${version}`,
  specVersionTab: (version) => `v${version}`,
  specFailed: (message) => `Could not read the spec: ${message}`,
  context: (used) => `Context: ${used} tokens`,
  contextOf: (used, limit, share) => `Context: ${used} of ${limit} tokens (${share}%)`,
  ranTools: (count) => (count === 1 ? 'Ran 1 command' : `Ran ${count} commands`),
  runningTools: (count) => `Running ${count} commands…`,
  output: 'Full output',
  hideOutput: 'Hide output',
  loading: 'Loading…',
  fileFailed: 'Could not read the file.',
  askPermission: (tool) => `Allow ${tool}?`,
  allow: 'Allow',
  allowAlways: 'Always allow in this chat',
  deny: 'Deny',
  decisions: { allow: 'Allowed', always: 'Always allowed', deny: 'Denied' },
  askQuestions: 'The assistant has a question',
  otherAnswer: 'Another answer',
  otherAnswerHint: 'Write it in your own words',
  reply: 'Reply',
  unanswered: 'No answer',
  askApproval: (branch) => `Approve these changes on ${branch}?`,
  approveHint:
    'Only what you check is approved, and only on this branch. New items will need a new approval.',
  approve: 'Approve',
  approvedOf: (approved, asked) => `Approved ${approved} of ${asked}`,
  asking: 'Waiting for your approval',
  answering: 'Waiting for your answer',
  busy: 'Working',
  unread: 'Finished, unread',
  archivedChats: 'Archived conversations',
  noArchived: 'No archived conversation here.',
  archivedOn: (date) => `Archived on ${date}`,
  moreArchived: 'Show more',
  archiveChat: 'Archive',
  foldRoom: 'Hide who works for it',
  unfoldRoom: 'Show who works for it',
  conversations: (count) => `×${String(count)}`,
  unarchiveChat: 'Unarchive',
  archivedComposer: 'This conversation is archived: unarchive it to continue, or start a new one.',
  archiveBusy: 'Still working: wait or stop it before archiving',
  room: (name) => `Room ${name}`,
  stopAgent: (name) => `Stop ${name}`,
  askedBy: (name) => `${name} is waiting for you`,
  openHelper: (label, model) => `${label} · ${model} – open beside`,
  helperWaiting: (label) => `${label} – not started`,
  openSubagent: 'Open',
  viewImage: (name) => `View ${name}`,
  imagePosition: (position, total) => `Image ${position} of ${total}`,
  previousImage: 'Previous image',
  nextImage: 'Next image',
};
