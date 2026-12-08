import { z } from 'zod';
import { storedFile } from '../kernel/stored';
import type { AppError } from '../kernel/error';
import type { Result } from '../kernel/result';
import { runtimeSchema, slugSchema, type Runtime } from './agent.schema';
import { approvalItemSchema } from './approval.schema';
import { effortSchema, harnessIdSchema } from './harness.schema';
import type { CommandGate } from './command.schema';
import type { McpServer } from './mcp.schema';
import type { Tokens } from './metrics.schema';
import { branchSchema, projectPathSchema } from './project.schema';

/** O id de um chat: o nome da pasta dele em `~/.verbo-ade/chats/` (kebab-case, nunca sai da pasta). */
export const chatIdSchema = slugSchema;

/** Um caminho relativo à pasta do chat (`attachments/…`, `outputs/…`), sem subir de pasta. */
export const chatPathSchema = z
  .string()
  .regex(/^(?:attachments|outputs)\/[A-Za-z0-9._-]+$/, 'Um arquivo de attachments/ ou outputs/.');

/** Os tipos de imagem que o chat aceita. */
export const mediaTypeSchema = z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

/**
 * Com quem o chat conversa: um agente (o chat roda com o prompt e os MCPs dele) ou uma sala (o
 * líder dela conversa e delega as partes aos outros agentes, como o fluxo da sala prevê).
 */
export const subjectSchema = z.strictObject({
  kind: z.enum(['agent', 'room']),
  slug: slugSchema,
});

/**
 * A cópia de trabalho de uma tarefa delegada: uma worktree do projeto só dela (registrada como um
 * sandbox), a branch dela e a branch de onde ela saiu.
 */
const worktreeSchema = z.strictObject({
  path: projectPathSchema,
  branch: branchSchema,
  from: branchSchema,
});

/**
 * A revisão de um pull request que o chat faz (aberto pelo gatilho da fila dos pull requests): o
 * repositório (`dono/nome`), o número, o commit revisado e o login da conta da hospedagem com que ele
 * publica a revisão e faz o merge.
 */
const reviewSchema = z.strictObject({
  repository: z.string().min(1),
  number: z.number().int().positive(),
  commit: z.string().min(1),
  login: z.string().min(1),
  /** A branch do pull request, quando ela mora no mesmo repositório (não num fork). */
  branch: z.string().min(1).optional(),
});

/**
 * Onde um chat novo da pessoa trabalha, num projeto, quando não é na pasta dele: uma worktree que já
 * existe ou uma nova (numa branch nova, com o nome tirado da primeira mensagem).
 */
export const worktreeChoiceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('existing'), id: z.string().min(1) }),
  z.strictObject({ kind: z.literal('new'), name: z.string() }),
]);

/**
 * As partes da janela de contexto, como o provedor as separa: as instruções e as ferramentas do
 * sistema, as ferramentas e as instruções dos MCPs, os agentes, os arquivos de memória, as skills, a
 * conversa e a reserva para compactar (o que sobra é livre).
 */
export const CONTEXT_PARTS = [
  'system',
  'mcp',
  'agents',
  'memory',
  'skills',
  'messages',
  'buffer',
] as const;
export type ContextPart = (typeof CONTEXT_PARTS)[number];

const tokenCount = z.number().int().nonnegative();
const contextPartsSchema = z.array(
  z.strictObject({ part: z.enum(CONTEXT_PARTS), tokens: tokenCount }),
);

/**
 * O uso da janela de contexto no fim do último turno: os tokens em uso, o tamanho da janela (quando o
 * provedor diz) e, quando ele separa, as partes.
 */
const contextSchema = z.strictObject({
  at: z.string().min(1),
  used: tokenCount,
  limit: z.number().int().positive().optional(),
  parts: contextPartsSchema.optional(),
  /** Lido no meio do turno: só o total da última resposta (as partes chegam no fim do turno). */
  live: z.literal(true).optional(),
});
export type ChatContext = z.infer<typeof contextSchema>;

/**
 * O frontmatter de `chats/<id>/chat.md`. Diz como o chat roda (o `runtime`, igual ao de um agente:
 * provedor, modelo, esforço e permissões), nunca a conta: a conta é uma escolha de cada máquina
 * (`chats.yaml`, na pasta privada), e o arquivo continua portátil.
 */
const chatFrontmatterSchema = z.strictObject({
  title: z.string(),
  runtime: runtimeSchema,
  /** Quando o chat nasceu (ISO 8601). */
  createdAt: z.string().min(1),
  /** A sessão do provedor (o `session_id` do Claude Code, a thread do Codex), para continuar a conversa. */
  session: z.string().min(1).optional(),
  /** Com quem o chat conversa (sem ele, um chat livre com o modelo). */
  subject: subjectSchema.optional(),
  /** O chat que delegou a tarefa a este (sem ele, um chat da pessoa). */
  parent: chatIdSchema.optional(),
  /**
   * Um subagente: o chat que o chamou (com a `run_subagents`) para fazer uma parte do trabalho dele,
   * na mesma pasta, e o rótulo que ele deu à parte. Ele aparece dentro da conversa de quem chamou,
   * não na barra, e não chama subagentes nem delega.
   */
  subagent: z.strictObject({ caller: chatIdSchema, label: z.string().min(1) }).optional(),
  /**
   * O projeto do chat (a raiz dele): o chat trabalha nessa pasta, e o agente ou a sala é o da
   * `.verbo` dele. Sem ele, os da pasta de configuração, na pasta de trabalho da conta.
   */
  project: projectPathSchema.optional(),
  /**
   * A cópia de trabalho da tarefa (num projeto, a tarefa que a pessoa delega ganha uma, e os agentes
   * que trabalham nela também usam essa): o chat trabalha nela, no lugar da raiz do projeto; os
   * agentes e as salas continuam os da `.verbo` do projeto.
   */
  worktree: worktreeSchema.optional(),
  /** O pull request que o chat revisa (o gatilho da fila dos pull requests o abriu para isso). */
  review: reviewSchema.optional(),
  /**
   * Quando a última mensagem foi mandada ou respondida (ISO 8601): a barra ordena os chats por ela.
   * Sem ela (um chat de antes), vale o `createdAt`.
   */
  lastAt: z.string().min(1).optional(),
  /** Quando a pessoa arquivou o chat: some da barra, sem mexer nas métricas. */
  archivedAt: z.string().min(1).optional(),
  /** Quando a pessoa abandonou a tarefa: ela conta como encerrada sem seguir adiante. */
  abandonedAt: z.string().min(1).optional(),
  /**
   * Quando a pessoa marcou a tarefa de iteração como concluída: a próxima mensagem começa outra
   * tarefa (e tira a marca).
   */
  concludedAt: z.string().min(1).optional(),
  /** O uso da janela de contexto no fim do último turno (a seção lateral mostra). */
  context: contextSchema.optional(),
});

/**
 * O frontmatter como fica no `chat.md`: com a versão do arquivo. Um chat de antes dela (versão 0)
 * não muda nada além de ganhar o campo.
 */
const chatFileSchema = chatFrontmatterSchema.extend({ version: z.literal(1) });

/** Um chat: o frontmatter e o id (a pasta). */
export const chatSchema = chatFrontmatterSchema.extend({ id: chatIdSchema });

const at = z.string().min(1);

/** Uma pergunta que o assistente faz no meio do turno: o texto, um rótulo curto e as opções. */
const questionSchema = z.strictObject({
  question: z.string().min(1),
  header: z.string(),
  options: z.array(z.strictObject({ label: z.string().min(1), description: z.string() })),
  /** Se dá para escolher mais de uma opção. */
  multiSelect: z.boolean(),
});

/**
 * O que o assistente pede à pessoa no meio de um turno, e o turno espera a resposta: permissão para
 * usar uma ferramenta (o nome, um resumo da entrada e o porquê), respostas para perguntas ou a
 * aprovação de itens que um eval apontou numa branch (a `request_approval`).
 */
const askSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('permission'),
    tool: z.string().min(1),
    input: z.string(),
    reason: z.string().optional(),
  }),
  z.strictObject({ kind: z.literal('questions'), questions: z.array(questionSchema).min(1) }),
  z.strictObject({
    kind: z.literal('approval'),
    branch: branchSchema,
    items: z.array(approvalItemSchema).min(1),
    reason: z.string().optional(),
  }),
]);

/**
 * A resposta da pessoa: permitir uma vez, permitir sempre neste chat ou negar; para perguntas, a
 * resposta de cada uma (pelo texto da pergunta; várias opções, separadas por vírgula); para uma
 * aprovação, os itens que ela aprovou (nenhum: negou).
 */
export const answerSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('permission'), decision: z.enum(['allow', 'always', 'deny']) }),
  z.strictObject({ kind: z.literal('questions'), answers: z.record(z.string(), z.string()) }),
  z.strictObject({ kind: z.literal('approval'), approved: z.array(approvalItemSchema) }),
]);

/** Um pedido esperando resposta num turno: o id (para responder a ele) e o pedido. */
export const pendingSchema = z.strictObject({ id: z.string().min(1), ask: askSchema });

/**
 * Como um eval terminou: o nome, se passou (código 0), o código de saída (`null` quando nem rodou ou
 * foi parado), o fim da saída e por que não rodou ou não terminou. Uma bateria dos testes do
 * projeto diz também a execução da fila em que rodou (o id e o projeto), onde está a saída inteira.
 */
const evalResultSchema = z.strictObject({
  name: z.string().min(1),
  passed: z.boolean(),
  code: z.number().int().nullable(),
  output: z.string(),
  error: z.string().nullable(),
  run: z.strictObject({ id: z.string().min(1), project: projectPathSchema }).optional(),
});

/**
 * Um evento do histórico, uma linha de `chats/<id>/messages.jsonl`. É o mesmo para todo provedor:
 * cada provedor só traduz o que o SDK dele manda para estes eventos, e quem grava é o chat.
 */
export const chatEventSchema = z.discriminatedUnion('type', [
  /** O que a pessoa mandou: o texto e as imagens (em `attachments/`). */
  z.strictObject({
    type: z.literal('user'),
    at,
    text: z.string(),
    images: z.array(chatPathSchema),
    /** Mandada no meio de um turno que já rodava: ela não abre um turno, entra nele. */
    steered: z.literal(true).optional(),
  }),
  /** Um trecho de texto do assistente. */
  z.strictObject({ type: z.literal('text'), at, text: z.string() }),
  /** O raciocínio que o provedor expõe (quando expõe). */
  z.strictObject({ type: z.literal('reasoning'), at, text: z.string() }),
  /** O assistente chamou uma ferramenta (um comando, uma edição…): o nome e um resumo da entrada. */
  z.strictObject({
    type: z.literal('tool'),
    at,
    call: z.string().min(1),
    name: z.string().min(1),
    input: z.string(),
  }),
  /**
   * O resultado de uma ferramenta: um resumo curto e, quando ela produziu saída, o arquivo com a
   * saída inteira (`outputs/<call>.log`, fora do git).
   */
  z.strictObject({
    type: z.literal('result'),
    at,
    call: z.string().min(1),
    ok: z.boolean(),
    summary: z.string(),
    output: chatPathSchema.optional(),
  }),
  /** Uma imagem que o assistente produziu ou mostrou (em `attachments/`). */
  z.strictObject({ type: z.literal('image'), at, path: chatPathSchema }),
  z.strictObject({ type: z.literal('error'), at, message: z.string() }),
  /**
   * Quanto da janela de contexto a conversa ocupa ao fim de um turno: os tokens usados e, quando o
   * provedor diz, o tamanho da janela e as partes dela. Com `live`, uma leitura do meio do turno: só
   * o total da última resposta do modelo.
   */
  z.strictObject({
    type: z.literal('usage'),
    at,
    used: z.number().int().nonnegative(),
    limit: z.number().int().positive().optional(),
    parts: contextPartsSchema.optional(),
    live: z.literal(true).optional(),
  }),
  /** O chat passou a rodar de outro jeito (outro modelo, esforço, permissões ou provedor) daqui em diante. */
  z.strictObject({ type: z.literal('retarget'), at, from: runtimeSchema, to: runtimeSchema }),
  /** O assistente pediu algo à pessoa no meio do turno, e o que ela respondeu. */
  z.strictObject({ type: z.literal('ask'), at, ask: askSchema, answer: answerSchema }),
  /**
   * O turno foi retomado depois que o servidor parou no meio dele (a máquina reiniciou, o processo
   * caiu): o que vem depois continua o mesmo turno, na mesma sessão do provedor.
   */
  z.strictObject({ type: z.literal('resume'), at }),
  /** O fim de um turno: se ele terminou bem. */
  z.strictObject({ type: z.literal('end'), at, ok: z.boolean() }),
  /** Os evals do agente rodaram depois do turno: a rodada (de quantas) e como cada um terminou. */
  z.strictObject({
    type: z.literal('evals'),
    at,
    round: z.number().int().min(1),
    of: z.number().int().min(1),
    results: z.array(evalResultSchema),
  }),
]);

/** Uma imagem que chega do renderer: o nome original, o tipo e os bytes em base64. */
export const imageInputSchema = z.strictObject({
  name: z.string().min(1),
  mediaType: mediaTypeSchema,
  data: z.base64().max(14_000_000),
});

/** O texto que está chegando num turno, antes de o provedor fechar o bloco: o tipo e o texto até aqui. */
export const partialSchema = z.strictObject({
  kind: z.enum(['text', 'reasoning']),
  text: z.string(),
});

/** `chats.yaml`, na pasta privada: qual conta cada chat usa nesta máquina. */
const chatLinksFileSchema = z.strictObject({
  version: z.literal(1),
  chats: z.record(chatIdSchema, slugSchema),
});

export type Chat = z.infer<typeof chatSchema>;
export type ChatEvent = z.infer<typeof chatEventSchema>;
export type ImageInput = z.infer<typeof imageInputSchema>;
export type MediaType = z.infer<typeof mediaTypeSchema>;
export type Arriving = z.infer<typeof partialSchema>;
export type Ask = z.infer<typeof askSchema>;
export type Answer = z.infer<typeof answerSchema>;

/** Se o evento abre um turno: a mensagem da pessoa, menos a mandada no meio de um que já rodava. */
export function opensTurn(event: ChatEvent): boolean {
  return event.type === 'user' && event.steered !== true;
}

/** A negativa de um pedido: o que o turno recebe quando ele para antes da resposta, ou o prazo passa. */
export function refusalOf(ask: Ask): Answer {
  if (ask.kind === 'permission') return { kind: 'permission', decision: 'deny' };
  return ask.kind === 'approval'
    ? { kind: 'approval', approved: [] }
    : { kind: 'questions', answers: {} };
}
export type Pending = z.infer<typeof pendingSchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type Worktree = z.infer<typeof worktreeSchema>;
export type WorktreeChoice = z.infer<typeof worktreeChoiceSchema>;
export type EvalResult = z.infer<typeof evalResultSchema>;

/** Um agente da sala que o líder pode chamar: o nome (o slug), quando chamá-lo, o prompt e o modelo. */
interface Crewmate {
  readonly name: string;
  readonly description: string;
  readonly prompt: string;
  readonly model: string;
}

/**
 * A entrada da ferramenta `delegate`, que passa uma tarefa a um agente (igual nos dois provedores:
 * o Claude Code a recebe no MCP do turno, o Codex no servidor MCP do Verbo).
 */
export const delegateCallSchema = z.object({
  agent: z.string().min(1).describe('O slug do agente, como na lista.'),
  task: z.string().min(1).describe('A tarefa, com todo o contexto: o agente não vê esta conversa.'),
  name: z
    .string()
    .min(3)
    .max(60)
    .optional()
    .describe(
      'O nome curto da tarefa nova, pelo que ela entrega, em poucas palavras (ex.: "revogar chaves de API"): vira a cópia de trabalho e a branch dela (verbo/<nome>). Obrigatório quando a tarefa ganha uma cópia nova (a primeira delegação num projeto); ignorado ao continuar uma conversa ou dentro de uma tarefa.',
    ),
  conversation: z
    .string()
    .min(1)
    .optional()
    .describe('O id de uma conversa a continuar; sem ele, nova.'),
});

/** Quantos subagentes uma chamada da `run_subagents` roda ao mesmo tempo. */
export const MAX_SUBAGENTS = 4;

/** Uma parte do trabalho passada a um subagente, com o provedor, o modelo e a conta. */
const subagentTaskSchema = z.object({
  label: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .describe('O nome curto da parte, pelo que ela entrega (ex.: "testes da API de leads").'),
  task: z
    .string()
    .min(1)
    .describe(
      'A tarefa, com todo o contexto (arquivos, decisões, o que devolver): o subagente não vê esta conversa.',
    ),
  provider: harnessIdSchema
    .optional()
    .describe(
      'O id do provedor que roda o subagente, um dos da descrição; sem ele, o desta conversa.',
    ),
  model: z
    .string()
    .min(1)
    .optional()
    .describe('O id do modelo, um dos da lista do provedor; sem ele, o padrão do provedor.'),
  effort: effortSchema
    .optional()
    .describe('Quanto o modelo raciocina; sem ele, o desta conversa (ou medium, noutro provedor).'),
  account: z
    .string()
    .min(1)
    .optional()
    .describe('O id da conta do provedor, quando ele tem mais de uma; sem ele, a primeira.'),
  conversation: z
    .string()
    .min(1)
    .optional()
    .describe(
      'O id de um subagente que você já chamou, para mandar mais uma mensagem a ele (ele lembra da conversa); com ele, provedor, modelo, esforço e conta são os que ele já tem.',
    ),
});

/** A entrada da ferramenta `run_subagents`: as partes, que rodam ao mesmo tempo. */
export const subagentsCallSchema = z.object({
  subagents: z
    .array(subagentTaskSchema)
    .min(1)
    .max(MAX_SUBAGENTS)
    .describe(
      `De 1 a ${String(MAX_SUBAGENTS)} partes independentes, que rodam ao mesmo tempo na mesma pasta.`,
    ),
});

/**
 * Os agentes a quem um chat delega tarefas: o que dizer ao modelo (o que a ferramenta faz e a quem
 * ele pode delegar) e como delegar. A tarefa vai para um chat próprio do agente (novo, ou o que o
 * `conversation` diz, para mandar mais uma mensagem); a resposta é o que contar ao modelo.
 */
export interface Calls {
  readonly description: string;
  readonly start: (call: z.infer<typeof delegateCallSchema>) => Promise<string>;
}

/**
 * O que uma ferramenta do app responde ao modelo: o texto, ou o texto e uma imagem (a captura de uma
 * página do navegador embutido).
 */
export type ToolAnswer =
  | string
  | {
      readonly text: string;
      readonly image: { readonly mediaType: MediaType; readonly data: string };
    };

/**
 * Uma ferramenta do app a mais no turno (além da `delegate`): o nome, o que dizer ao modelo, a forma
 * da entrada (o Claude Code recebe a forma, o Codex o JSON Schema) e o que fazer com ela; a resposta
 * é o que volta ao modelo.
 */
export interface AppTool {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodObject<z.ZodRawShape>;
  readonly start: (input: Record<string, unknown>) => Promise<ToolAnswer>;
  /** Fora da lista que o modelo vê: só quem já sabe o nome a chama (os hooks do harness). */
  readonly hidden?: boolean;
}

/** Uma imagem de um turno, já gravada: o caminho absoluto (o Codex lê do disco) e os bytes. */
export interface TurnImage {
  readonly path: string;
  readonly mediaType: MediaType;
  readonly data: string;
}

/** O que a pessoa manda a um turno que está rodando: o texto e as imagens (já gravadas). */
export interface SteerMessage {
  readonly text: string;
  readonly images: readonly TurnImage[];
}

/** Leva a mensagem ao turno que está rodando: o erro quando ele não a aceita (já terminando, por exemplo). */
export type Steer = (message: SteerMessage) => Promise<Result<true, AppError>>;

/** Um turno para o provedor: o que a pessoa mandou, onde ele trabalha e de que conversa continua. */
export interface Turn {
  readonly prompt: string;
  readonly images: readonly TurnImage[];
  readonly cwd: string;
  /**
   * As outras pastas do contexto do projeto (os outros repositórios que ele agrupa): o agente lê e
   * escreve nelas também, além da pasta em que trabalha.
   */
  readonly folders?: readonly string[];
  /** O provedor, o modelo, o esforço e as permissões do chat. */
  readonly runtime: Runtime;
  /** A sessão do provedor a continuar; sem ela, uma conversa nova. */
  readonly session: string | undefined;
  /** Os servidores MCP que o turno pode usar (num chat livre, todos os da conta; com um agente, os dele). */
  readonly mcp: readonly McpServer[];
  /** O que o provedor soma ao prompt de sistema: o do agente, ou o do líder com o fluxo da sala. */
  readonly instructions?: string;
  /** Os agentes da sala que o líder pode chamar (só com um provedor que delega). */
  readonly crew?: readonly Crewmate[];
  /** Os agentes a quem o chat delega tarefas. */
  readonly calls?: Calls;
  /** As outras ferramentas do app no turno (os testes do projeto). */
  readonly tools?: readonly AppTool[];
  /** Uma tarefa delegada: ninguém está olhando este chat para aprovar um plano. */
  readonly delegated?: boolean;
  /** A fila de comandos do projeto (sem projeto, ou sem fila configurada, nenhuma). */
  readonly commands?: CommandGate;
  /**
   * Recebe a sessão do provedor assim que ele a conhece (no começo do turno, não só no fim): com ela
   * gravada, um turno interrompido pode ser retomado na mesma conversa.
   */
  readonly onSession?: (session: string) => void;
  /** Recebe como interromper o turno (o provedor chama logo ao começar). */
  readonly onStop: (stop: () => void) => void;
  /**
   * Recebe como levar ao turno uma mensagem da pessoa sem esperar que ele termine (o provedor que
   * sabe fazer isso chama logo ao começar): ela entra no meio, entre um passo e outro do agente.
   */
  readonly onSteer?: (steer: Steer) => void;
  /** Consumo próprio deste turno, quando o provedor informa. */
  readonly onTokens?: (tokens: Tokens) => void;
  /**
   * Pede algo à pessoa (uma permissão, respostas) e espera: a resposta dela, ou a negativa quando o
   * turno é interrompido antes.
   */
  readonly ask: (ask: Ask) => Promise<Answer>;
}

/**
 * O que o provedor manda durante um turno, antes de ser gravado. É o evento do histórico sem a hora,
 * com a saída da ferramenta inteira (o chat a grava em `outputs/`) e a imagem em bytes.
 */
export type TurnEvent =
  | { readonly type: 'text' | 'reasoning'; readonly text: string }
  | { readonly type: 'tool'; readonly call: string; readonly name: string; readonly input: string }
  | {
      readonly type: 'result';
      readonly call: string;
      readonly ok: boolean;
      readonly summary: string;
      /** A saída inteira (de um comando); vazia quando não houve. */
      readonly output: string;
    }
  | { readonly type: 'image'; readonly mediaType: MediaType; readonly data: string }
  | { readonly type: 'error'; readonly message: string }
  | {
      readonly type: 'usage';
      readonly used: number;
      readonly limit?: number;
      readonly parts?: { part: ContextPart; tokens: number }[];
      /** Lido no meio do turno: só o total da última resposta do modelo. */
      readonly live?: true;
    }
  /** O texto (ou o raciocínio) que está chegando, inteiro até aqui; não é gravado, só mostrado. */
  | { readonly type: 'partial'; readonly kind: Arriving['kind']; readonly text: string }
  /** Um pedido do turno já respondido (o chat o grava ao receber a resposta, por `Turn.ask`). */
  | { readonly type: 'ask'; readonly ask: Ask; readonly answer: Answer };

/** Como um turno terminou: a sessão do provedor (para o próximo turno) e se deu certo. */
export interface TurnOutcome {
  readonly session: string | undefined;
  readonly ok: boolean;
}

/** Como terminou o turno de um chat: se deu certo e o que ele respondeu (ou o erro). */
export interface Reply {
  readonly ok: boolean;
  readonly text: string;
  readonly interrupted?: boolean;
  readonly tokens?: Tokens | undefined;
}

/**
 * Manda a mensagem a um chat: o que impede o turno de começar volta assim que conferido (o git do
 * projeto também é lido); o turno é a promessa de dentro, com a resposta.
 */
export type Launch = (
  id: string,
  text: string,
  before?: (chat: Chat) => void,
) => Promise<Result<Promise<Result<Reply, AppError>>, AppError>>;

/** Os arquivos salvos deste domínio, cada um com as migrações das versões de antes (nenhuma ainda). */
export const chatLinksFileStored = storedFile(chatLinksFileSchema, 1, {});
export const chatFileStored = storedFile(chatFileSchema, 1, { 0: (data) => ({ ...data }) });
/** O uso da janela de contexto ao vivo, ao lado do `chat.md` (`context.json`), regravado a cada leitura. */
const contextFileSchema = z.strictObject({ version: z.literal(1), context: contextSchema });
export const contextFileStored = storedFile(contextFileSchema, 1, {});
