import type { Language } from '../../../../../shared/schemas/settings.schema';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da seção Chats. */
export interface Wording {
  readonly newChat: string;
  readonly untitled: string;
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
  readonly evalsRound: (round: number, of: number) => string;
  readonly evalFailed: (code: number | null) => string;
  readonly send: string;
  readonly stop: string;
  readonly attach: string;
  readonly removeImage: (name: string) => string;
  readonly removeChat: string;
  readonly working: string;
  /** Copiar a resposta que fecha o turno, e o aviso de que copiou. */
  readonly copy: string;
  readonly copied: string;
  /** A spec da execução: o campo da seção lateral, a versão e quando, abrir e a seção dela. */
  readonly spec: string;
  readonly specVersion: (version: number, when: string) => string;
  readonly showSpec: string;
  readonly specTitle: (version: number) => string;
  readonly specVersionTab: (version: number) => string;
  readonly specFailed: (message: string) => string;
  readonly context: (used: number, limit: number | undefined) => string;
  readonly ranTools: (count: number) => string;
  readonly runningTools: (count: number) => string;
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
  readonly reply: string;
  /** Uma pergunta sem resposta (o turno parou antes), no histórico. */
  readonly unanswered: string;
  /** O título de um pedido de aprovação: os itens que um eval apontou na branch. */
  readonly askApproval: (branch: string) => string;
  readonly approveHint: string;
  readonly approve: string;
  /** Como a pessoa respondeu um pedido de aprovação, no histórico (quantos itens de quantos). */
  readonly approvedOf: (approved: number, asked: number) => string;
  /** As seções da barra lateral, pelo que o chat está fazendo. */
  /** O que cada chat da barra está fazendo, dito pelo ponto e pela linha de baixo. */
  readonly asking: string;
  readonly answering: string;
  readonly busy: string;
  readonly unread: string;
  readonly abandoned: string;
  readonly concluded: string;
  /** Os chats arquivados, guardados no fim da barra. */
  /** As conversas arquivadas de um lugar, na galeria. */
  readonly archivedChats: string;
  readonly noArchived: string;
  /** Quando a conversa foi arquivada. */
  readonly archivedOn: (date: string) => string;
  readonly moreArchived: string;
  readonly archiveChat: string;
  readonly unarchiveChat: string;
  /** Por que a tarefa não pode ser arquivada agora. */
  readonly archiveOpenPull: string;
  readonly archiveBusy: string;
  readonly abandonChat: string;
  readonly resumeChat: string;
  /** Marcar (ou desmarcar) a tarefa de iteração como concluída. */
  readonly concludeChat: string;
  readonly reopenChat: string;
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
  /** Onde o chat de um projeto trabalha: o nome da escolha, a dica dela e as opções fixas. */
  readonly workspace: string;
  readonly workspaceHint: string;
  readonly projectFolder: string;
  readonly newWorktree: string;
  /** O visualizador de imagens: abrir uma, onde se está e passar entre elas. */
  readonly viewImage: (name: string) => string;
  readonly imagePosition: (position: number, total: number) => string;
  readonly previousImage: string;
  readonly nextImage: string;
}

/** Uma contagem de tokens curta: 950, 12,4k, 1,2M (com o ponto, em inglês). */
function tokens(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1_000_000) return `${Math.round(count / 100) / 10}k`;
  return `${Math.round(count / 100_000) / 10}M`;
}

const EN: Wording = {
  newChat: 'New chat',
  untitled: 'Untitled chat',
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
  evalsRound: (round, of) => `Evals · round ${String(round)} of ${String(of)}`,
  evalFailed: (code) => (code === null ? 'did not finish' : `exit code ${String(code)}`),
  send: 'Send',
  stop: 'Stop',
  attach: 'Attach images',
  removeImage: (name) => `Remove ${name}`,
  removeChat: 'Delete chat',
  working: 'Working…',
  copy: 'Copy the answer',
  copied: 'Copied',
  spec: 'Spec',
  specVersion: (version, when) => `Version ${String(version)} · ${when}`,
  showSpec: 'Show the spec',
  specTitle: (version) => `Spec · version ${String(version)}`,
  specVersionTab: (version) => `v${String(version)}`,
  specFailed: (message) => `Could not read the spec: ${message}`,
  context: (used, limit) =>
    limit === undefined
      ? `Context: ${tokens(used)} tokens`
      : `Context: ${tokens(used)} of ${tokens(limit)} tokens (${Math.round((used / limit) * 100)}%)`,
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
  reply: 'Reply',
  unanswered: 'No answer',
  askApproval: (branch) => `Approve these changes on ${branch}?`,
  approveHint:
    'Only what you check is approved, and only on this branch. New items will need a new approval.',
  approve: 'Approve',
  approvedOf: (approved, asked) =>
    approved === 0 ? 'Denied' : `Approved ${String(approved)} of ${String(asked)}`,
  asking: 'Waiting for your approval',
  answering: 'Waiting for your answer',
  busy: 'Working',
  unread: 'Finished, unread',
  abandoned: 'Abandoned',
  concluded: 'Concluded',
  archivedChats: 'Archived conversations',
  noArchived: 'No archived conversation here.',
  archivedOn: (date) => `Archived on ${date}`,
  moreArchived: 'Show more',
  archiveChat: 'Archive',
  unarchiveChat: 'Unarchive',
  archiveOpenPull: 'Has an open pull request: archive it after the merge',
  archiveBusy: 'Still working: wait or stop it before archiving',
  abandonChat: 'Abandon task',
  resumeChat: 'Resume task',
  concludeChat: 'Mark task as concluded',
  reopenChat: 'Reopen task',
  room: (name) => `Room ${name}`,
  stopAgent: (name) => `Stop ${name}`,
  askedBy: (name) => `${name} is waiting for you`,
  openHelper: (label, model) => `${label} · ${model} – open beside`,
  helperWaiting: (label) => `${label} – not started`,
  viewImage: (name) => `View ${name}`,
  imagePosition: (position, total) => `Image ${String(position)} of ${String(total)}`,
  previousImage: 'Previous image',
  nextImage: 'Next image',
};

const PT: Wording = {
  newChat: 'Novo chat',
  untitled: 'Chat sem título',
  chatsFailed: 'Não deu para ler os chats.',
  chatFailed: 'Não deu para ler este chat.',
  starterTitle: 'Um chat avulso',
  starterHint:
    'Converse direto com o Claude Code ou o Codex, sem agente. O histórico inteiro fica em ~/.verbo-ade/chats.',
  welcomeTitle: 'Conecte um provedor',
  welcomeHint:
    'O Verbo ADE conversa pela sua própria conta do Claude Code ou do Codex. Conecte uma para começar.',
  connect: 'Conectar um provedor',
  account: 'Conta',
  accountHint: 'A conta do provedor em que o chat roda.',
  noAccounts: 'Conecte uma conta em Configurações para começar um chat.',
  unlinked: 'Este chat não tem conta nesta máquina.',
  message: 'Mensagem',
  messageHint: 'Pergunte qualquer coisa… (Enter envia, Ctrl+Enter quebra a linha)',
  workspace: 'Onde trabalhar',
  workspaceHint: 'Fica fixo depois da primeira mensagem.',
  projectFolder: 'Pasta do projeto',
  newWorktree: 'Nova worktree',
  messageTo: (name) => `Mensagem para @${name}… (Enter envia, Ctrl+Enter quebra a linha)`,
  resumed: 'Retomado depois que o servidor reiniciou',
  evalsRound: (round, of) => `Evals · rodada ${String(round)} de ${String(of)}`,
  evalFailed: (code) => (code === null ? 'não terminou' : `código ${String(code)}`),
  send: 'Enviar',
  stop: 'Parar',
  attach: 'Anexar imagens',
  removeImage: (name) => `Tirar ${name}`,
  removeChat: 'Apagar chat',
  working: 'Trabalhando…',
  copy: 'Copiar a resposta',
  copied: 'Copiada',
  spec: 'Spec',
  specVersion: (version, when) => `Versão ${String(version)} · ${when}`,
  showSpec: 'Ver a spec',
  specTitle: (version) => `Spec · versão ${String(version)}`,
  specVersionTab: (version) => `v${String(version)}`,
  specFailed: (message) => `A spec não se lê: ${message}`,
  context: (used, limit) =>
    limit === undefined
      ? `Contexto: ${tokens(used)} tokens`
      : `Contexto: ${tokens(used)} de ${tokens(limit)} tokens (${Math.round((used / limit) * 100)}%)`,
  ranTools: (count) => (count === 1 ? 'Executou 1 comando' : `Executou ${count} comandos`),
  runningTools: (count) => `Executando ${count} comandos…`,
  output: 'Saída completa',
  hideOutput: 'Esconder saída',
  loading: 'Carregando…',
  fileFailed: 'Não deu para ler o arquivo.',
  askPermission: (tool) => `Permitir ${tool}?`,
  allow: 'Permitir',
  allowAlways: 'Permitir sempre neste chat',
  deny: 'Negar',
  decisions: { allow: 'Permitido', always: 'Permitido sempre', deny: 'Negado' },
  askQuestions: 'O assistente tem uma pergunta',
  otherAnswer: 'Outra resposta',
  reply: 'Responder',
  unanswered: 'Sem resposta',
  askApproval: (branch) => `Aprovar estas mudanças em ${branch}?`,
  approveHint:
    'Só o que você marcar fica aprovado, e só nesta branch. Itens novos vão precisar de outra aprovação.',
  approve: 'Aprovar',
  approvedOf: (approved, asked) =>
    approved === 0 ? 'Negado' : `Aprovado(s) ${String(approved)} de ${String(asked)}`,
  asking: 'Espera sua aprovação',
  answering: 'Espera sua resposta',
  busy: 'Trabalhando',
  unread: 'Terminou, não lida',
  abandoned: 'Abandonada',
  concluded: 'Concluída',
  archivedChats: 'Conversas arquivadas',
  noArchived: 'Nenhuma conversa arquivada aqui.',
  archivedOn: (date) => `Arquivada em ${date}`,
  moreArchived: 'Ver mais',
  archiveChat: 'Arquivar',
  unarchiveChat: 'Desarquivar',
  archiveOpenPull: 'Tem um PR aberto: arquive depois do merge',
  archiveBusy: 'Ainda trabalhando: espere ou interrompa antes de arquivar',
  abandonChat: 'Abandonar tarefa',
  resumeChat: 'Retomar tarefa',
  concludeChat: 'Marcar tarefa como concluída',
  reopenChat: 'Reabrir tarefa',
  room: (name) => `Sala ${name}`,
  stopAgent: (name) => `Parar ${name}`,
  askedBy: (name) => `${name} está esperando você`,
  openHelper: (label, model) => `${label} · ${model} – abrir ao lado`,
  helperWaiting: (label) => `${label} – não começou`,
  viewImage: (name) => `Ver ${name}`,
  imagePosition: (position, total) => `Imagem ${String(position)} de ${String(total)}`,
  previousImage: 'Imagem anterior',
  nextImage: 'Próxima imagem',
};

const WORDINGS: Readonly<Record<Language, Wording>> = { en: EN, pt: PT };

/** Os textos da seção Chats, no idioma da interface (o mesmo do useText). */
export function useWording(): Wording {
  return WORDINGS[useText().locale];
}
