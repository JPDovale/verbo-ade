import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type {
  IssueState,
  Label,
  Relabel,
  Repo,
  TrackerProvider,
} from '../../../shared/providers/tracker/tracker.provider';
import type { ReviewToolsService } from './review-tools.service';
import type { AccountsPort } from '../../code-host/public.port';

/** As ferramentas da hospedagem que vêm antes (as de pull request e as da revisão). */
type HostToolsService = Pick<ReviewToolsService, 'execute'>;

const TYPES = ['feature', 'bug', 'improvement'] as const;
const PRIORITIES = ['urgent', 'medium', 'low'] as const;
/**
 * Os estados da fila que um agente pode pôr. `agent: ready` fica de fora: só a pessoa põe uma issue
 * na fila (um texto de terceiros numa issue não convence um agente a pô-la ali).
 */
const STAGES = ['claimed', 'needs-human', 'in-review'] as const;

/** A recusa de quem pede `agent: ready`. */
const READY_REFUSED =
  'Só a pessoa põe agent: ready: é ela quem decide o que entra na fila dos agentes. Nada foi escrito. Para pegar a issue, use claimed; para tirá-la da fila, none.';

/** Um pedido com `agent: ready` (que as entradas não aceitam), para recusá-lo com o motivo. */
const askedReady = z.object({ agent: z.literal('ready') });

/** O tamanho máximo do título de uma issue no GitHub. */
const TITLE_LIMIT = 256;
/** O tamanho máximo do texto de uma issue (e de um comentário) no GitHub. */
const BODY_LIMIT = 65_536;

/** Uma área: em inglês, kebab-case (`sandboxes`, `code-host`). */
const AREA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A cor das áreas, todas iguais: a lista é aberta. */
const AREA_COLOR = 'c5def5';

/** Os labels fixos, com a cor e a descrição (os mesmos de `.github/labels.json`). */
const SCHEME: Readonly<Record<string, Omit<Label, 'name'>>> = {
  'type: feature': { color: '0e8a16', description: 'Something new the app does' },
  'type: bug': { color: 'd73a4a', description: 'Something that does not work as it should' },
  'type: improvement': {
    color: '1d76db',
    description: 'Something that already exists, done better',
  },
  'priority: urgent': { color: 'b60205', description: 'Before anything else' },
  'priority: medium': { color: 'fbca04', description: 'Next in line' },
  'priority: low': { color: 'c2e0c6', description: 'When there is room' },
  'agent: ready': { color: '7057ff', description: 'Can be picked up by an agent' },
  'agent: claimed': {
    color: '5319e7',
    description: 'An agent is working on it; nobody else picks it up',
  },
  'agent: needs-human': {
    color: 'e99695',
    description: 'The agent stopped and waits for a person',
  },
  'agent: in-review': { color: 'bfd4f2', description: 'The agent opened a pull request' },
};

const number = z.number().int().min(1).describe('O número da issue.');
const text = z.string().trim().min(1);
const areas = z
  .array(z.string().regex(AREA))
  .describe(
    'Áreas, em inglês e kebab-case, sem o prefixo (sandboxes, chats, code-host…): as que o repositório já tem, ou uma nova se nenhuma serve. Cada uma vira o label "area: <nome>".',
  );

const createInput = z.object({
  title: text.describe(
    'O título, em inglês, no formato "Area — What to do" (ex.: "Sandboxes — Show why the setup failed").',
  ),
  type: z.enum(TYPES).describe('feature (algo novo), bug (algo quebrado) ou improvement.'),
  priority: z.enum(PRIORITIES).describe('urgent, medium ou low.'),
  areas: areas.min(1),
  where: text.describe(
    'Em inglês, em poucas palavras: a tela ou a parte do app (sem arquivos nem código).',
  ),
  change: text.describe(
    'Em inglês, em uma ou duas frases: num bug, o que está errado e o caminho curto para ver; senão, o que deve passar a acontecer. O quê, não o como: sem arquivos, código nem ideia de correção.',
  ),
  done: text.describe(
    'Em inglês, em poucas linhas curtas: o que se confere de fora quando estiver pronto.',
  ),
  origin: text
    .optional()
    .describe('Em inglês: a issue, o pull request ou a tarefa de onde veio (opcional).'),
});

const updateInput = z.object({
  number,
  title: text.optional().describe('O título novo, em inglês ("Area — What to do").'),
  body: text.optional().describe('O texto novo, inteiro, em inglês (Markdown).'),
  type: z.enum(TYPES).optional().describe('O tipo novo (troca o type: que houver).'),
  priority: z.enum(PRIORITIES).optional().describe('A prioridade nova (troca a que houver).'),
  addAreas: areas.optional(),
  removeAreas: areas.optional(),
  agent: z
    .enum([...STAGES, 'none'])
    .optional()
    .describe(
      'O estado na fila dos agentes (troca o agent: que houver): claimed, needs-human, in-review, ou none para tirar. agent: ready só a pessoa põe.',
    ),
});

const commentInput = z.object({
  number,
  body: text.describe('O comentário, em inglês (Markdown).'),
});

const closeInput = z.object({
  number,
  reason: z
    .enum(['completed', 'not-planned'])
    .describe('completed (feita) ou not-planned (não vai ser feita, ou duplicada).'),
  resolution: text.describe(
    'Em inglês: como foi resolvida (o pull request, o commit) ou por que não vai ser feita; vira um comentário antes de fechar.',
  ),
});

/** O label de um nome: os fixos com a cor e a descrição deles; as áreas, com a cor das áreas. */
function labelOf(name: string): Label {
  return { name, ...(SCHEME[name] ?? { color: AREA_COLOR, description: '' }) };
}

/** O texto da issue, nas seções dos formulários do repositório. */
function bodyOf(issue: z.infer<typeof createInput>): string {
  const middle = issue.type === 'bug' ? 'Problem' : 'What changes';
  const sections = [
    ['Where', issue.where],
    [middle, issue.change],
    ['Done when', issue.done],
    ...(issue.origin === undefined ? [] : [['Origin', issue.origin]]),
  ];
  return sections.map(([heading = '', body = '']) => `### ${heading}\n\n${body}`).join('\n\n');
}

/** Trocar a família (`type: `) pelo label dado (`null`: tirar todos dela). */
function swap(current: readonly string[], family: string, target: string | null): Relabel {
  const remove = current.filter((label) => label.startsWith(family) && label !== target);
  const add = target === null || current.includes(target) ? [] : [target];
  return { add, remove };
}

/** O que muda nos labels de uma issue, pelo pedido. */
function relabelOf(current: readonly string[], input: z.infer<typeof updateInput>): Relabel {
  const swaps = [
    input.type === undefined ? null : swap(current, 'type: ', `type: ${input.type}`),
    input.priority === undefined
      ? null
      : swap(current, 'priority: ', `priority: ${input.priority}`),
    input.agent === undefined ? null : swap(current, 'agent: ', stageOf(input.agent)),
  ].filter((one): one is Relabel => one !== null);
  const added = (input.addAreas ?? []).map((area) => `area: ${area}`);
  const removed = (input.removeAreas ?? []).map((area) => `area: ${area}`);
  return {
    add: [...swaps.flatMap((one) => one.add), ...added.filter((one) => !current.includes(one))],
    remove: [
      ...swaps.flatMap((one) => one.remove),
      ...removed.filter((one) => current.includes(one)),
    ],
  };
}

/** O label do estado na fila (`null`: nenhum). */
function stageOf(stage: z.infer<typeof updateInput>['agent']): string | null {
  return stage === undefined || stage === 'none' ? null : `agent: ${stage}`;
}

/** A recusa de um título ou texto maior do que o GitHub aceita (nenhuma: cabe). */
function oversize(title: string | undefined, body: string | undefined): string | undefined {
  if (title !== undefined && title.length > TITLE_LIMIT)
    return `O título tem ${String(title.length)} caracteres; o GitHub aceita até ${String(TITLE_LIMIT)}. Nada foi escrito: encurte e tente de novo.`;
  if (body !== undefined && body.length > BODY_LIMIT)
    return `O texto tem ${String(body.length)} caracteres; o GitHub aceita até ${String(BODY_LIMIT)}. Nada foi escrito: encurte e tente de novo.`;
  return undefined;
}

/** Os labels, numa lista legível (nenhum: "nada"). */
function listed(labels: readonly string[]): string {
  return labels.length === 0 ? 'nada' : labels.join(', ');
}

/**
 * As ferramentas das issues de um chat num projeto, com a conta da hospedagem desta máquina (a
 * primeira conectada), além das que vêm antes (as de pull request e as da revisão):
 * `create_issue` abre uma issue no formato do repositório (título "Area — What to do", em inglês;
 * as seções dos formulários; um label de tipo, um de prioridade e as áreas, criando os que faltam);
 * `update_issue` muda o título, o texto e os labels (o tipo, a prioridade e o estado na fila dos
 * agentes trocam o que houver da família); `comment_issue` comenta; `close_issue` comenta a solução e
 * fecha, como feita ou não planejada. Fora de um projeto, ou sem conta, nenhuma delas.
 */
export class IssueToolsService {
  constructor(
    private readonly before: HostToolsService,
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
    private readonly tracker: TrackerProvider,
  ) {}

  execute(chat: Chat): AppTool[] {
    const tools = this.before.execute(chat);
    const folder = chat.worktree?.path ?? chat.project;
    if (folder === undefined) return tools;
    const all = this.accounts.all();
    const account = all.ok ? all.value[0] : undefined;
    if (account === undefined) return tools;
    const at = (): Promise<Result<Repo, AppError>> => this.repoOf(account.id, folder);
    const as = `com a conta ${account.login} do ${this.host.descriptor.label}, no repositório do origin desta pasta`;
    return [...tools, ...this.writing(at, as)];
  }

  private writing(at: () => Promise<Result<Repo, AppError>>, as: string): AppTool[] {
    return [
      {
        name: 'create_issue',
        description: `Abre uma issue ${as}, no formato do repositório: o título em inglês ("Area — What to do"), as seções Where, Problem (num bug) ou What changes, Done when e Origin, em inglês, e os labels type:, priority: e area: (os que faltam são criados). A issue não entra na fila dos agentes: agent: ready só a pessoa põe. A issue é um item da lista de tarefas, não uma spec: curta, cada seção em uma ou duas frases, dizendo o que fazer e não como; sem arquivos, linhas ou código (só em casos raros, quando o lugar não se diz de outro jeito), porque quem planeja é a linha de agentes (docs/tarefas.md). Procure antes, com a ferramenta de leitura, se uma issue já cobre o assunto.`,
        input: createInput,
        start: async (given) => {
          if (askedReady.safeParse(given).success) return READY_REFUSED;
          const parsed = createInput.safeParse(given);
          if (!parsed.success)
            return 'Diga o título, o tipo, a prioridade, ao menos uma área, onde, o que muda e quando está pronto.';
          const long = oversize(parsed.data.title, bodyOf(parsed.data));
          return long ?? this.created(await at(), parsed.data);
        },
      },
      {
        name: 'update_issue',
        description: `Muda uma issue ${as} (não um pull request): o título, o texto, o tipo, a prioridade, as áreas e o estado na fila dos agentes (agent: claimed, needs-human, in-review, ou nenhum). O tipo, a prioridade e o estado trocam o que houver da mesma família. agent: ready só a pessoa põe.`,
        input: updateInput,
        start: async (given) => {
          if (askedReady.safeParse(given).success) return READY_REFUSED;
          const parsed = updateInput.safeParse(given);
          if (!parsed.success) return 'Diga o número da issue (number) e o que muda.';
          const long = oversize(parsed.data.title, parsed.data.body);
          return long ?? this.updated(await at(), parsed.data);
        },
      },
      {
        name: 'comment_issue',
        description: `Comenta numa issue ${as} (não num pull request), em inglês.`,
        input: commentInput,
        start: async (given) => {
          const parsed = commentInput.safeParse(given);
          if (!parsed.success) return 'Diga o número da issue (number) e o comentário (body).';
          const long = oversize(undefined, parsed.data.body);
          return long ?? this.commented(await at(), parsed.data);
        },
      },
      {
        name: 'close_issue',
        description: `Fecha uma issue ${as} (não um pull request): comenta a solução (resolution, em inglês) e fecha como feita (completed) ou não planejada (not-planned). Só quando a pessoa pedir.`,
        input: closeInput,
        start: async (given) => {
          const parsed = closeInput.safeParse(given);
          if (!parsed.success) return 'Diga o número, o motivo (reason) e a solução (resolution).';
          const long = oversize(undefined, parsed.data.resolution);
          return long ?? this.closed(await at(), parsed.data);
        },
      },
    ];
  }

  /** Abre a issue, com os labels (criando os que faltam). */
  private async created(
    at: Result<Repo, AppError>,
    input: z.infer<typeof createInput>,
  ): Promise<string> {
    if (!at.ok) return at.error.message;
    const kinds = [`type: ${input.type}`, `priority: ${input.priority}`];
    const labels = [...kinds, ...new Set(input.areas.map((area) => `area: ${area}`))];
    const ensured = await this.ensured(at.value, labels);
    if (!ensured.ok) return ensured.error.message;
    const issue = { title: input.title, body: bodyOf(input), labels };
    const opened = await this.tracker.open(at.value, issue);
    if (!opened.ok) return opened.error.message;
    return `Issue #${String(opened.value.number)} aberta (${labels.join(', ')}): ${opened.value.url}`;
  }

  /** Troca os labels (criando os que faltam) e, se vieram, o título e o texto. */
  private async updated(
    at: Result<Repo, AppError>,
    input: z.infer<typeof updateInput>,
  ): Promise<string> {
    if (!at.ok) return at.error.message;
    const current = await this.issueAt(at.value, input.number);
    if (!current.ok) return current.error.message;
    const change = relabelOf(current.value.labels, input);
    const which = `Issue #${String(input.number)}`;
    const texts = input.title === undefined && input.body === undefined;
    const relabeled = await this.relabeled(at.value, input.number, change);
    if (!relabeled.ok) {
      const kept = texts ? '' : 'o título e o texto não mudaram; ';
      return `${which}: ${kept}a troca dos labels falhou: ${relabeled.error.message}`;
    }
    const labels = `pôs ${listed(change.add)}; tirou ${listed(change.remove)}`;
    if (texts) return `${which}: ${labels}.`;
    const edited = await this.tracker.edit(at.value, input.number, {
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.body === undefined ? {} : { body: input.body }),
    });
    if (!edited.ok)
      return `${which}: ${labels}; o título e o texto não mudaram: ${edited.error.message}`;
    return `${which}: ${labels}; título ou texto mudou: ${edited.value}`;
  }

  /** Põe e tira os labels, criando antes os que o repositório não tem. */
  private async relabeled(
    at: Repo,
    issue: number,
    change: Relabel,
  ): Promise<Result<void, AppError>> {
    if (change.add.length === 0 && change.remove.length === 0)
      return { ok: true, value: undefined };
    const ensured = await this.ensured(at, change.add);
    if (!ensured.ok) return ensured;
    return this.tracker.relabel(at, issue, change);
  }

  private async commented(
    at: Result<Repo, AppError>,
    input: z.infer<typeof commentInput>,
  ): Promise<string> {
    if (!at.ok) return at.error.message;
    const issue = await this.issueAt(at.value, input.number);
    if (!issue.ok) return issue.error.message;
    const url = await this.tracker.comment(at.value, input.number, input.body);
    return url.ok
      ? `Comentário na issue #${String(input.number)}: ${url.value}`
      : url.error.message;
  }

  /** Comenta a solução e fecha (sem o comentário, não fecha). */
  private async closed(
    at: Result<Repo, AppError>,
    input: z.infer<typeof closeInput>,
  ): Promise<string> {
    if (!at.ok) return at.error.message;
    const issue = await this.issueAt(at.value, input.number);
    if (!issue.ok) return issue.error.message;
    const which = `Issue #${String(input.number)}`;
    const said = await this.tracker.comment(at.value, input.number, input.resolution);
    if (!said.ok) return said.error.message;
    const edited = await this.tracker.edit(at.value, input.number, { state: input.reason });
    if (!edited.ok)
      return `${which}: o comentário com a solução já saiu (${said.value}), mas ela não fechou; não chame o close_issue de novo sem dizer à pessoa (ele comentaria outra vez). O motivo: ${edited.error.message}`;
    return `${which} fechada (${input.reason}): ${edited.value}`;
  }

  /** A issue de número dado; um pull request (que no GitHub também é uma issue) é recusado. */
  private async issueAt(at: Repo, which: number): Promise<Result<IssueState, AppError>> {
    const issue = await this.tracker.issue(at, which);
    if (!issue.ok || !issue.value.pullRequest) return issue;
    const message = `#${String(which)} é um pull request, não uma issue: estas ferramentas só mexem em issues. Nada foi escrito.`;
    return fail({ code: 'pull-request', message });
  }

  /** Cria no repositório os labels dados que ele ainda não tem. */
  private async ensured(at: Repo, labels: readonly string[]): Promise<Result<void, AppError>> {
    if (labels.length === 0) return { ok: true, value: undefined };
    const existing = await this.tracker.labels(at);
    if (!existing.ok) return existing;
    const missing = labels.filter((label) => !existing.value.includes(label));
    for (const name of missing) {
      const created = await this.tracker.createLabel(at, labelOf(name));
      if (!created.ok) return created;
    }
    return { ok: true, value: undefined };
  }

  /** A pasta da conta e o repositório do origin da pasta. */
  private async repoOf(account: string, folder: string): Promise<Result<Repo, AppError>> {
    const home = this.accounts.home(account);
    if (!home.ok) return home;
    const checkout = await this.host.checkout(folder);
    if (!checkout.ok) return checkout;
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return repository;
    return ok({ home: home.value, repository: repository.value });
  }
}
