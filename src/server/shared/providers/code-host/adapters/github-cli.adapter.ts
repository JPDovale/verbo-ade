import {
  isolatedEnv,
  type CommandOutput,
  type CommandRunner,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { CodeHost } from '../../../../../shared/schemas/code-host.schema';
import {
  chatPullSchema,
  type ChatPull,
  type PullDetails,
} from '../../../../../shared/schemas/pull.schema';
import { CodeHostProvider } from '../code-host.provider';
import type * as Host from '../code-host.provider';

/** Como o adapter roda o `gh`: quem roda programas, o ambiente do app e o binário. */
export interface GithubCliOptions {
  readonly runner: CommandRunner;
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  /** O `gh` a rodar (sem ele, o do PATH). */
  readonly binary?: string;
  /** O `git` a rodar (sem ele, o do PATH). */
  readonly git?: string;
  /** Como esperar entre uma olhada nos checks e outra (sem ele, o relógio de verdade). */
  readonly pause?: (ms: number) => Promise<void>;
  /** A hora de agora, em milissegundos (sem ele, o relógio de verdade): o orçamento conta por ela. */
  readonly now?: () => number;
}

/**
 * O GitHub como a interface o mostra: o id nomeia o `github.yaml` e as pastas `github/<conta>` da
 * pasta privada (os de sempre) e o começo do id de cada conta nova (`github-…`).
 */
const GITHUB: CodeHost = {
  id: 'github',
  label: 'GitHub',
  mcp: 'https://api.githubcopilot.com/mcp/',
};

/** A ferramenta de leitura dos agentes: o `gh`, com o nome que eles já conhecem. */
const READER: Host.Reader = {
  tool: 'github',
  program: 'gh',
  accepts:
    'gh pr (view, list, diff, checks, status), gh issue (view, list, status), gh run (view, list), gh workflow (view, list), gh release (view, list), gh repo view, gh search e gh api (só GET)',
};

/**
 * Os comandos do `gh` que só leem: o comando e os subcomandos aceitos (`null`: todos, como a busca).
 * A `api` só lê também: sem método, campos ou corpo (fica no GET).
 */
const READ_ONLY: Readonly<Record<string, ReadonlySet<string> | null>> = {
  pr: new Set(['view', 'list', 'diff', 'checks', 'status']),
  issue: new Set(['view', 'list', 'status']),
  run: new Set(['view', 'list']),
  workflow: new Set(['view', 'list']),
  release: new Set(['view', 'list']),
  repo: new Set(['view']),
  search: null,
  api: null,
};

/** Os comandos que recebem o repositório por `--repo`. */
const SCOPED = new Set(['pr', 'issue', 'run', 'workflow', 'release']);

/** As opções da `api` que mudariam alguma coisa (um método, campos, um corpo). */
const WRITES = /^(?:-X|--method|-f|-F|--field|--raw-field|--input)(?:=|$)|^-[XfF]./;

/** O maior `--limit` que a ferramenta aceita, nas duas formas (`--limit 200`, `-L=200`). */
const MOST = 100;
const LIMIT = /(?:^| )(?:--limit|-L)[= ]?(\d+)/g;

/** Por que um comando de leitura é recusado (`null`: ele só lê, e cabe na cota). */
function refusalOf(args: readonly string[]): string | null {
  const [command, sub] = args;
  if (command === undefined || !(command in READ_ONLY))
    return `O comando gh ${command ?? ''} não está entre os de leitura: ${Object.keys(READ_ONLY).join(', ')}.`;
  const allowed = READ_ONLY[command];
  if (allowed && (sub === undefined || !allowed.has(sub)))
    return `gh ${command} só aceita, aqui, ${[...allowed].join(', ')}.`;
  if (command === 'api' && args.some((arg) => WRITES.test(arg)))
    return 'A api do gh, aqui, só lê: sem método, campos (-f, -F) ou corpo.';
  return costlyOf(args);
}

/** Por que um comando de leitura gastaria a cota demais (`null`: ele cabe). */
function costlyOf(args: readonly string[]): string | null {
  if (args[0] === 'api' && args[1] === 'graphql')
    return 'gh api graphql não roda aqui: use os comandos do gh (pr, issue, run…) ou a api REST.';
  if (args.includes('--paginate'))
    return `--paginate não roda aqui: peça uma página (até ${String(MOST)} itens) de cada vez.`;
  const limits = [...args.join(' ').matchAll(LIMIT)].map((found) => Number(found[1]));
  if (limits.some((limit) => limit > MOST))
    return `--limit vai até ${String(MOST)} aqui: peça menos itens de cada vez.`;
  return null;
}

/** Os argumentos com o repositório da pasta, quando o comando o recebe e não diz outro. */
function scoped(args: readonly string[], repository: string): string[] {
  const [command] = args;
  const named = args.some((arg) => arg === '-R' || arg.startsWith('--repo'));
  if (command !== undefined && SCOPED.has(command) && !named)
    return [...args, '--repo', repository];
  if (command === 'repo' && args.length === 2) return [...args, repository];
  return [...args];
}

type Item = Record<string, unknown>;

/** Um objeto da resposta (vazio, se não for um objeto). */
function itemOf(value: unknown): Item {
  return typeof value === 'object' && value !== null ? (value as Item) : {};
}

/** A lista `nodes` de uma conexão da resposta. */
function nodesOf(connection: unknown): Item[] {
  const { nodes } = itemOf(connection);
  return Array.isArray(nodes) ? nodes.map(itemOf) : [];
}

/** O JSON de um texto (nada, se não for JSON). */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** O texto de um campo (vazio, se não for texto). */
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Os campos dos checks que o adapter pede ao `gh`. */
const CHECK_FIELDS = 'name,workflow,bucket,link';

const BUCKETS = new Set(['pass', 'fail', 'pending', 'skipping', 'cancel']);

/** Os checks que o `gh` escreveu em JSON (os que não têm a forma esperada ficam de fora). */
function checksOf(stdout: string): Host.Check[] | undefined {
  const list = jsonOf(stdout);
  if (!Array.isArray(list)) return undefined;
  return list.map(itemOf).flatMap(({ name, workflow, bucket, link }) =>
    typeof name === 'string' && typeof bucket === 'string' && BUCKETS.has(bucket)
      ? [
          {
            name,
            workflow: textOf(workflow),
            bucket: bucket as Host.Check['bucket'],
            link: textOf(link),
          },
        ]
      : [],
  );
}

/** Os pull requests abertos vêm em páginas de 100, até 2 (a fila nunca chega perto disso). */
const PAGE = 100;
const PAGES = 2;

/** Um item da lista REST dos pull requests com a forma esperada (os outros ficam de fora). */
function openPullOf(item: Item): Host.OpenPull[] {
  const [head, base] = [itemOf(item.head), itemOf(item.base)];
  const { number, html_url: url, created_at: created } = item;
  if (typeof number !== 'number' || typeof head.sha !== 'string') return [];
  if (typeof created !== 'string' || typeof head.ref !== 'string') return [];
  const from = itemOf(head.repo).full_name;
  const fork = typeof from !== 'string' || from !== itemOf(base.repo).full_name;
  const [title, branch, commit] = [textOf(item.title), head.ref, head.sha];
  const ref = `refs/pull/${String(number)}/head`;
  return [
    {
      number,
      title,
      url: textOf(url),
      draft: item.draft === true,
      created,
      branch,
      base: textOf(base.ref),
      commit,
      ref,
      fork,
    },
  ];
}

/** Quantas branches vão em cada consulta agrupada (uma query GraphQL por lote). */
const LOT = 50;

/**
 * O que a consulta agrupada lê de cada PR: o mínimo para o selo, as contagens pelo `totalCount` e os
 * checks contados por estado (nenhuma lista longa: 1 ponto por lote de 1, 2 por lote de 50).
 */
const PULL_FRAGMENT = `fragment pull on PullRequest { url title state isDraft author { login } headRefName
  baseRefName additions deletions changedFiles createdAt reviewDecision commits { totalCount }
  comments { totalCount } latestReviews(first: 20) { nodes { state } } tip: commits(last: 1) { nodes {
  commit { statusCheckRollup { contexts(first: 1) { checkRunCountsByState { state count }
  statusContextCountsByState { state count } } } } } } }`;

/** A query de um lote: o PR mais novo de cada branch (`$h0`, `$h1`…) e o custo dela. */
function lotQuery(count: number): string {
  const indexes = Array.from({ length: count }, (_, index) => String(index));
  const heads = indexes.map((index) => `, $h${index}: String!`).join('');
  const order = 'first: 1, orderBy: {field: CREATED_AT, direction: DESC}';
  const pulls = indexes.map(
    (at) => `b${at}: pullRequests(headRefName: $h${at}, ${order}) { nodes { ...pull } }`,
  );
  return `query($owner: String!, $name: String!${heads}) { rateLimit { cost }
  repository(owner: $owner, name: $name) {\n${pulls.join('\n')}\n} }\n${PULL_FRAGMENT}`;
}

/** Os estados de um check que ainda roda e os que contam como passou. */
const RUNNING = new Set(['PENDING', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED', 'EXPECTED']);
const PASSED = new Set(['SUCCESS', 'NEUTRAL', 'COMPLETED']);

/** Onde um estado de check (de um CheckRun ou de um status de commit) entra na conta. */
function bucketOf(state: unknown): keyof PullDetails['checks'] {
  if (typeof state !== 'string' || RUNNING.has(state)) return 'pending';
  if (PASSED.has(state)) return 'passed';
  return state === 'SKIPPED' ? 'skipped' : 'failed';
}

/** A revisão: a decisão do GitHub, ou só comentários quando ninguém decidiu. */
function reviewOf(decision: unknown, latest: readonly Item[]): PullDetails['review'] {
  if (decision === 'APPROVED') return 'approved';
  if (decision === 'CHANGES_REQUESTED') return 'changes-requested';
  return latest.some((review) => review.state === 'COMMENTED') ? 'commented' : 'none';
}

/** Os checks da ponta do PR, contados por estado. */
function checksCounted(pull: Item): PullDetails['checks'] {
  const checks = { passed: 0, failed: 0, pending: 0, skipped: 0 };
  const [tip] = nodesOf(pull.tip);
  const contexts = itemOf(itemOf(itemOf(tip?.commit).statusCheckRollup).contexts);
  for (const count of [
    contexts.checkRunCountsByState,
    contexts.statusContextCountsByState,
  ].flat()) {
    const { state, count: many } = itemOf(count);
    checks[bucketOf(state)] += typeof many === 'number' ? many : 0;
  }
  return checks;
}

/** O PR que a consulta agrupada trouxe (nada, se ele não tem a forma esperada). */
function lotPull(pull: Item): ChatPull | undefined {
  const { url, title, state, additions, deletions, changedFiles, createdAt } = pull;
  const login = itemOf(pull.author).login;
  const read = chatPullSchema.safeParse({
    url,
    details: {
      title,
      state: typeof state === 'string' ? state.toLowerCase() : state,
      draft: pull.isDraft === true,
      author: typeof login === 'string' ? login : null,
      head: pull.headRefName,
      base: pull.baseRefName,
      additions,
      deletions,
      changedFiles,
      commits: itemOf(pull.commits).totalCount,
      comments: itemOf(pull.comments).totalCount,
      createdAt,
      checks: checksCounted(pull),
      review: reviewOf(pull.reviewDecision, nodesOf(pull.latestReviews)),
    },
  });
  return read.success ? read.data : undefined;
}

/** O PR de cada branch do lote (`null`: sem PR) e o custo real (nada, fora da forma). */
function lotAnswer(stdout: string, lot: readonly string[]) {
  const data = itemOf(itemOf(jsonOf(stdout)).data);
  const repository = itemOf(data.repository);
  const pulls = lot.flatMap((branch, index) => {
    const [pull] = nodesOf(repository[`b${String(index)}`]);
    const read = pull === undefined ? null : lotPull(pull);
    return read === undefined ? [] : [[branch, read] as const];
  });
  const seen = typeof data.repository === 'object' && data.repository !== null;
  const { cost } = itemOf(data.rateLimit);
  const read = { pulls: new Map(pulls), cost: typeof cost === 'number' ? cost : undefined };
  return seen && pulls.length === lot.length ? read : undefined;
}

/** O que o `gh` diz quando a conta não vê o repositório. */
const UNSEEN = /Could not resolve to a Repository|HTTP 404/i;

/**
 * As marcas da lista do detector: por branch, o número e a hora da última mudança do PR mais novo
 * dela (nada, se a lista não tem a forma esperada).
 */
function stampsOf(body: string): Map<string, string> | undefined {
  const list = jsonOf(body);
  if (!Array.isArray(list)) return undefined;
  const pulls = list.map(itemOf).flatMap(({ head, number, updated_at: updated }) => {
    const { ref } = itemOf(head);
    const stamp = `${String(number)}@${textOf(updated)}`;
    return typeof ref === 'string' && typeof number === 'number' ? [{ ref, number, stamp }] : [];
  });
  const newest = pulls.toSorted((one, other) => one.number - other.number);
  return new Map(newest.map(({ ref, stamp }) => [ref, stamp]));
}

/** Uma resposta do `gh api -i`: o status, o `ETag` e o corpo. */
function responseOf(stdout: string): { status: number; etag: string | null; body: string } {
  const split = /\r?\n\r?\n/.exec(stdout);
  const head = split === null ? stdout : stdout.slice(0, split.index);
  const body = split === null ? '' : stdout.slice(split.index + split[0].length);
  const status = Number(/^HTTP\/[\d.]+ (\d{3})/.exec(head)?.[1] ?? 0);
  return { status, etag: /^etag:\s*(.+?)\s*$/im.exec(head)?.[1] ?? null, body };
}

/** O veredito da revisão como a api do GitHub o escreve. */
const EVENTS: Readonly<Record<Host.Review['event'], string>> = {
  approve: 'APPROVE',
  'request-changes': 'REQUEST_CHANGES',
  comment: 'COMMENT',
};

/**
 * Os campos da revisão para a api do `gh`: os textos crus (`-f`, nada de ler arquivo com `@`) e, de
 * cada comentário de linha, um objeto da lista `comments` (o número da linha tipado, com `-F`).
 */
function reviewFields(review: Host.Review): string[] {
  const comments = review.comments.flatMap(({ path, line, body }) => [
    ['-f', `comments[][path]=${path}`],
    ['-F', `comments[][line]=${String(line)}`],
    ['-f', `comments[][body]=${body}`],
  ]);
  const fields = [
    `event=${EVENTS[review.event]}`,
    `body=${review.body}`,
    `commit_id=${review.commit}`,
  ];
  return [...fields.flatMap((value) => ['-f', value]), ...comments.flat()];
}

/**
 * O que nunca passa do app para o `gh` de uma conta: o token e a pasta de outra conta (`GH_TOKEN`,
 * `GH_CONFIG_DIR`, `GITHUB_TOKEN`…), que tomariam o lugar do login da conta.
 */
const BLOCKED = /^(?:GH_|GITHUB_)/;

/**
 * O login pelo navegador, sem perguntas: no github.com, com o git por HTTPS, sem chave SSH, com o
 * escopo de mexer nos workflows além dos de sempre (repo, read:org, gist).
 */
const LOGIN =
  'auth login --hostname github.com --git-protocol https --web --skip-ssh-key --scopes workflow'.split(
    ' ',
  );

/** A página e o código do login, quando o `gh` já mostrou os dois (a URL só conta inteira). */
function deviceOf(output: string): { url: string; code: string } | undefined {
  const code = /one-time code:\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i.exec(output)?.[1];
  const url = /https:\/\/\S+(?=\s)/.exec(output)?.[0];
  return code === undefined || url === undefined ? undefined : { url, code: code.toUpperCase() };
}

/** A última coisa que o `gh` disse (o motivo, quando ele falha). */
function lastLine(output: CommandOutput): string {
  const said = (output.stderr || output.stdout).trim();
  return said.slice(said.lastIndexOf('\n') + 1);
}

/** O que o `gh` diz quando a pasta não tem login (ou o token não vale mais). */
const SIGNED_OUT = /gh auth login|not logged in|bad credentials|HTTP 401/i;

/** Os recursos da cota do GitHub, cada um com o seu limite e a sua janela, pelo nome que a api dá. */
type Pool = 'graphql' | 'core' | 'search';

const POOLS: Readonly<Record<Pool, string>> = { graphql: 'GraphQL', core: 'REST', search: 'busca' };

/**
 * De quem é a chamada: uma leitura de fundo (ninguém pediu: o selo, a fila, o detector), uma ação
 * pedida (abrir, revisar, os checks) ou a ferramenta de leitura dos agentes (relê o restante depois).
 */
type Use = 'background' | 'action' | 'tool';

/** O que um comando custa: o recurso e os pontos (a estimativa; o custo real acerta depois). */
type Cost = { readonly pool: Pool; readonly points: number };

const costOf = (pool: Pool, points: number): Cost => ({ pool, points });

/**
 * A tabela `comando → recurso, pontos`, medida com `GH_DEBUG=api`, `rateLimit(dryRun: true)` e o
 * `rate_limit` antes e depois (os números estão no pull request desta mudança). `pullsOf` é por lote
 * (o `rateLimit { cost }` da resposta acerta); `changes` e `pulls`, por página REST condicional (um
 * 304 não custa); `checks`, o PR da branch e os checks; `open`, o repositório, o PR que já existe e
 * a criação; `draft`, `ready` e `merge`, os três passos do merge; `failedLog`, a execução, os jobs e
 * os logs.
 */
const COSTS = {
  pullsOf: costOf('graphql', 2),
  changes: costOf('core', 1),
  pulls: costOf('core', 1),
  checks: costOf('graphql', 2),
  open: costOf('graphql', 3),
  review: costOf('core', 1),
  draft: costOf('graphql', 1),
  ready: costOf('graphql', 2),
  merge: costOf('graphql', 3),
  hasBranch: costOf('core', 1),
  failedLog: costOf('core', 4),
};

/** O pior caso de um comando da ferramenta de leitura (fora da tabela; a releitura acerta). */
function readCost([command = '']: readonly string[]): Cost {
  if (command === 'search') return costOf('search', 1);
  if (command === 'api') return costOf('core', 1);
  return ['run', 'workflow', 'release'].includes(command)
    ? costOf('core', 5)
    : costOf('graphql', 40);
}

/** O teto do app em cada recurso, por janela da cota: tudo junto, e só as leituras de fundo. */
const CEILING = 0.4;
const BACKGROUND_CEILING = 0.2;
/** Os pisos sobre o restante real: abaixo de 30% as leituras de fundo param; abaixo de 10%, tudo. */
const BACKGROUND_FLOOR = 0.3;
const FLOOR = 0.1;
/** Depois de quanto tempo o restante é lido de novo (só quando há chamada a fazer). */
const REREAD_MS = 60_000;
/** O bloqueio de um rate limit sem o reset conhecido (15 min) e o do secundário (60 s). */
const BLOCK_MS = 15 * 60_000;
const SECONDARY_MS = 60_000;
/** Com o restante ilegível: o teto das ações (conservador: 10% do limite padrão) e a janela dele. */
const BLIND: Readonly<Record<Pool, number>> = { graphql: 500, core: 500, search: 3 };
const BLIND_MS = 60 * 60_000;

/** O que o GitHub diz num rate limit: o secundário (por rajada) e o primário (a cota acabou). */
const SECONDARY = /secondary rate limit|abuse detection/i;
const PRIMARY = /rate limit (?:already )?exceeded|API rate limit/i;

/** O que um método do adapter devolve. */
type Of<T> = Promise<Result<T, AppError>>;

/** O PR mais novo de cada branch (`null`: sem PR). */
type Pulls = ReadonlyMap<string, ChatPull | null>;

/** Os erros de cota que o adapter devolve (passam adiante como vieram). */
const QUOTA = new Set(['quota-low', 'rate-limited']);

/** As falhas do merge: o código e o começo da mensagem. */
const UNMERGED = ['merge-failed', 'O merge não foi feito'] as const;
const DRAFT = ['merge-failed', 'O pull request não saiu do rascunho'] as const;

/**
 * Um recurso da cota de uma conta: o restante lido (o limite, o que resta e quando volta, em ms;
 * `undefined`: ilegível), o debitado desde a leitura (as em voo inclusive) e o que está em voo, o
 * gasto do app na janela que termina em `until` (tudo, e só o de fundo) e até quando um rate limit
 * o bloqueia.
 */
interface Gauge {
  window:
    { readonly limit: number; readonly remaining: number; readonly reset: number } | undefined;
  spent: number;
  flying: number;
  until: number;
  all: number;
  background: number;
  blocked: number;
}

/**
 * O orçamento de uma conta (pela pasta dela): os recursos, quando o restante foi lido (e se a
 * ferramenta pediu outra leitura) e as respostas condicionais guardadas.
 */
interface Ledger {
  readonly gauges: Readonly<Record<Pool, Gauge>>;
  read: number;
  stale: boolean;
  reading: Promise<void> | undefined;
  readonly tags: Map<string, { readonly etag: string; readonly body: string }>;
}

const IDLE: Gauge = {
  window: undefined,
  spent: 0,
  flying: 0,
  until: 0,
  all: 0,
  background: 0,
  blocked: 0,
};

function ledger(): Ledger {
  const gauges = { graphql: { ...IDLE }, core: { ...IDLE }, search: { ...IDLE } };
  return { gauges, read: -Infinity, stale: false, reading: undefined, tags: new Map() };
}

/** O restante de um recurso que o `gh api rate_limit` escreveu (nada, fora da forma). */
function windowOf(stdout: string, pool: string): Gauge['window'] {
  const { limit, remaining, reset } = itemOf(itemOf(itemOf(jsonOf(stdout)).resources)[pool]);
  if (typeof limit !== 'number' || typeof remaining !== 'number') return undefined;
  return typeof reset === 'number' && limit > 0
    ? { limit, remaining, reset: reset * 1000 }
    : undefined;
}

/**
 * O recurso relido: o restante novo, o debitado zerado (menos o que está em voo) e o gasto do app na
 * janela acertado. O debitado desde a leitura anterior é uma estimativa (o da ferramenta de leitura,
 * o pior caso); na mesma janela, o que o restante caiu de verdade é o teto do que o app gastou, e o
 * que a estimativa passou disso sai do gasto. O gasto de fora (o shell, outro app) nunca entra.
 */
function settled(gauge: Gauge, now: Gauge['window']): Partial<Gauge> {
  const was = gauge.window?.reset === now?.reset ? (gauge.window?.remaining ?? Infinity) : Infinity;
  const over = Math.max(0, gauge.spent - gauge.flying - Math.max(0, was - (now?.remaining ?? 0)));
  return { window: now, spent: gauge.flying, all: Math.max(0, gauge.all - over) };
}

/** A hora de um instante, para dizer quando a cota volta. */
function hourOf(ms: number): string {
  return `${new Date(ms).toISOString().slice(11, 16)} UTC`;
}

/**
 * O GitHub pelo `gh`, cada conta na sua pasta (`GH_CONFIG_DIR`), sem nada do ambiente do app que
 * troque de conta. O login é o fluxo de dispositivo: sem terminal, o `gh` mostra o código e a página
 * e espera a pessoa entrar, sem abrir navegador nenhum (quem abre é a interface).
 *
 * Todo `gh` que gasta a cota passa pelo orçamento da conta, por recurso (GraphQL, REST, busca): o
 * restante real (`gh api rate_limit`, que não gasta, lido antes da primeira chamada da conta e de
 * novo depois de 60 s, quando há chamada a fazer, ou depois da ferramenta de leitura) menos o
 * debitado desde a leitura. O app gasta no máximo 40% do limite por janela (as leituras de fundo,
 * 20%); as leituras de fundo só rodam com 30% ou mais restando, e nada roda abaixo de 10%. Sem saldo,
 * a chamada é recusada sem rodar o `gh` (`quota-low`); um rate limit dito pelo GitHub bloqueia o
 * recurso da conta até o reset dele (`rate-limited`). As leituras REST de fundo são condicionais
 * (`ETag`): um 304 não custa e devolve o corpo guardado.
 */
export class GithubCliAdapter extends CodeHostProvider {
  override readonly descriptor = GITHUB;
  override readonly reader = READER;
  private readonly binary: string;
  private readonly ledgers = new Map<string, Ledger>();

  constructor(private readonly options: GithubCliOptions) {
    super();
    this.binary = options.binary ?? 'gh';
  }

  override repository(origin: string | null): Result<string, AppError> {
    const found = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origin ?? '')?.[1];
    if (found !== undefined) return ok(found);
    return fail({
      code: 'not-code-host',
      message: `O origin desta pasta (${origin ?? 'nenhum'}) não é um repositório do GitHub.`,
    });
  }

  override runOf(check: Host.Check): Result<string | null, AppError> {
    return ok(/\/actions\/runs\/(\d+)/.exec(check.link)?.[1] ?? null);
  }

  override readable(
    args: readonly string[],
    repository: string,
  ): Result<readonly string[], AppError> {
    const refused = refusalOf(args);
    if (refused !== null) return fail({ code: 'not-read-only', message: refused });
    return ok(scoped(args, repository));
  }

  override async login(home: string): Of<Host.DeviceLogin> {
    const started = this.options.runner.start(this.binary, LOGIN, this.environment(home));
    if (!started.ok) return started;
    const running = started.value;
    const done = running.exit.then((exit): Result<void, AppError> => {
      if (!exit.ok) return exit;
      if (exit.value.code === 0) return { ok: true, value: undefined };
      const why = `O login no GitHub não terminou: ${lastLine(exit.value)}`;
      return fail({ code: 'login-failed', message: why });
    });
    const shown = await new Promise<{ url: string; code: string } | undefined>((resolve) => {
      let seen = '';
      running.onOutput((text) => {
        seen += text;
        const found = deviceOf(seen);
        if (found) resolve(found);
      });
      const ended = (): void => resolve(deviceOf(`${seen}\n`));
      void running.exit.then(ended, ended);
    });
    if (shown === undefined) {
      const ended = await done;
      if (!ended.ok) return ended;
      return fail({
        code: 'login-failed',
        message: 'O gh terminou sem mostrar o código do login.',
      });
    }
    const cancel = (): void => {
      running.kill();
    };
    return ok({ ...shown, cancel, done });
  }

  override async whoami(home: string): Of<string | null> {
    const args = ['api', 'user', '--jq', '.login'];
    const output = await this.options.runner.run(this.binary, args, this.environment(home));
    if (!output.ok) return output;
    const { code, stdout, stderr } = output.value;
    if (code === 0) return ok(stdout.trim() === '' ? null : stdout.trim());
    if (SIGNED_OUT.test(`${stderr}\n${stdout}`)) return ok(null);
    const why = `O gh não disse quem está conectado: ${lastLine(output.value)}`;
    return fail({ code: 'github-failed', message: why });
  }

  override async checkout(folder: string): Of<Host.Checkout> {
    const env = isolatedEnv(this.options.baseEnv, BLOCKED, {});
    const git = (...args: string[]) =>
      this.options.runner.run(this.options.git ?? 'git', ['-C', folder, ...args], env);
    const branch = await git('symbolic-ref', '--quiet', '--short', 'HEAD');
    if (!branch.ok) return branch;
    const origin = await git('remote', 'get-url', 'origin');
    if (!origin.ok) return origin;
    const status = await git('status', '--porcelain');
    if (!status.ok) return status;
    const why = `${folder} não é uma pasta do git: ${lastLine(status.value)}`;
    if (status.value.code !== 0) return fail({ code: 'not-a-repository', message: why });
    return ok({
      branch: branch.value.code === 0 ? branch.value.stdout.trim() : null,
      origin: origin.value.code === 0 ? origin.value.stdout.trim() : null,
      dirty: status.value.stdout.split('\n').filter((line) => line.trim() !== ''),
    });
  }

  override async push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Of<string> {
    const url = `https://github.com/${target.repository}.git`;
    const helper = `credential.helper=!${this.binary} auth git-credential`;
    const args = ['-C', folder, '-c', 'credential.helper=', '-c', helper, 'push', url];
    const env = { ...this.environment(home), GIT_TERMINAL_PROMPT: '0' };
    const git = this.options.git ?? 'git';
    const output = await this.options.runner.run(
      git,
      [...args, `HEAD:refs/heads/${target.branch}`],
      env,
    );
    if (!output.ok) return output;
    const { code, stdout, stderr } = output.value;
    if (code === 0) return ok(`${stderr}${stdout}`.trim());
    return fail({ code: 'push-failed', message: `O push não foi: ${(stderr || stdout).trim()}` });
  }

  override async hasBranch(home: string, repository: string, branch: string): Of<boolean> {
    const path = `repos/${repository}/branches/${encodeURIComponent(branch)}`;
    const output = await this.gh(home, ['api', path], 'action', COSTS.hasBranch);
    if (!output.ok) return QUOTA.has(output.error.code) ? output : ok(false);
    return ok(output.value.code === 0);
  }

  override async open(home: string, pull: Host.PullRequest): Of<Host.OpenedPullRequest> {
    const base = pull.base === null ? [] : ['--base', pull.base];
    const args = [
      'pr',
      'create',
      '--repo',
      pull.repository,
      '--head',
      pull.head,
      '--title',
      pull.title,
    ];
    const rest = ['--body', pull.body, ...base, ...(pull.draft ? ['--draft'] : [])];
    const output = await this.gh(home, [...args, ...rest], 'action', COSTS.open);
    if (!output.ok) return output;
    const said = `${output.value.stdout}\n${output.value.stderr}`;
    const url = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/[1-9]\d*/.exec(said)?.[0];
    if (url !== undefined && (output.value.code === 0 || /already exists/i.test(said)))
      return ok({ url, created: output.value.code === 0 });
    const why = `O pull request não abriu: ${lastLine(output.value)}`;
    return fail({ code: 'pull-request-failed', message: why });
  }

  override async pullsOf(home: string, repository: string, branches: readonly string[]): Of<Pulls> {
    const found = new Map<string, ChatPull | null>();
    for (let start = 0; start < branches.length; start += LOT) {
      const lot = await this.lotOf(home, repository, branches.slice(start, start + LOT));
      if (!lot.ok) return lot;
      lot.value.forEach((pull, branch) => found.set(branch, pull));
    }
    return ok(found);
  }

  /** Um lote da consulta agrupada: uma query GraphQL, com o custo real acertado pela resposta. */
  private async lotOf(home: string, repository: string, lot: readonly string[]): Of<Pulls> {
    const [owner = '', name = ''] = repository.split('/');
    const fields = [`query=${lotQuery(lot.length)}`, `owner=${owner}`, `name=${name}`];
    const heads = lot.map((branch, index) => `h${String(index)}=${branch}`);
    const args = [...fields, ...heads].flatMap((value) => ['-f', value]);
    const output = await this.gh(home, ['api', 'graphql', ...args], 'background', COSTS.pullsOf);
    if (!output.ok) return output;
    const answer = output.value.code === 0 ? lotAnswer(output.value.stdout, lot) : undefined;
    const { graphql } = this.ledgerOf(home).gauges;
    const estimate = COSTS.pullsOf.points;
    if (answer !== undefined)
      this.debit(graphql, 'background', (answer.cost ?? estimate) - estimate);
    if (answer !== undefined) return ok(answer.pulls);
    const said = `${output.value.stderr}\n${output.value.stdout}`;
    return fail({
      code: UNSEEN.test(said) ? 'not-found' : 'pull-failed',
      message: `O gh não disse os pull requests de ${repository}: ${lastLine(output.value)}`,
    });
  }

  override async changes(home: string, repository: string): Of<Host.PullChanges> {
    const path = `repos/${repository}/pulls?state=all&sort=updated&direction=desc&per_page=${String(PAGE)}`;
    const read = await this.conditional(home, path, COSTS.changes);
    const stamps = read.ok ? stampsOf(read.value.body) : undefined;
    if (read.ok && stamps !== undefined) return ok({ changed: read.value.changed, stamps });
    if (!read.ok && QUOTA.has(read.error.code)) return read;
    const why = read.ok ? 'a lista veio fora da forma' : read.error.message;
    return fail({
      code: read.ok || !UNSEEN.test(why) ? 'changes-failed' : 'not-found',
      message: `O gh não disse o que mudou nos pull requests de ${repository}: ${why}`,
    });
  }

  override async pulls(home: string, repository: string): Of<readonly Host.OpenPull[]> {
    const pulls: Host.OpenPull[] = [];
    for (let page = 1; page <= PAGES; page += 1) {
      const path = `repos/${repository}/pulls?state=open&per_page=${String(PAGE)}&page=${String(page)}`;
      const read = await this.conditional(home, path, COSTS.pulls);
      if (!read.ok && QUOTA.has(read.error.code)) return read;
      const listed = read.ok ? jsonOf(read.value.body) : undefined;
      const why = read.ok ? 'a lista veio fora da forma' : read.error.message;
      if (!Array.isArray(listed))
        return fail({
          code: 'pulls-failed',
          message: `O gh não disse os pull requests abertos: ${why}`,
        });
      pulls.push(...listed.flatMap((item) => openPullOf(itemOf(item))));
      if (listed.length < PAGE) break;
    }
    return ok(pulls.toSorted((a, b) => a.created.localeCompare(b.created) || a.number - b.number));
  }

  override async review(
    home: string,
    repository: string,
    number: number,
    review: Host.Review,
  ): Of<string> {
    const path = `repos/${repository}/pulls/${String(number)}/reviews`;
    const args = ['api', '--method', 'POST', path, ...reviewFields(review), '--jq', '.html_url'];
    const url = await this.did(home, args, COSTS.review, [
      'review-failed',
      'A revisão não foi publicada',
    ]);
    return url.ok ? ok(url.value.trim()) : url;
  }

  override async merge(
    home: string,
    repository: string,
    number: number,
    merge: Host.Merge,
  ): Of<string> {
    // Um rascunho não entra: ele sai do rascunho antes (os pull requests da fábrica abrem assim).
    const which = [String(number), '--repo', repository];
    const view = ['pr', 'view', ...which, '--json', 'isDraft', '--jq', '.isDraft'];
    const draft = await this.did(home, view, COSTS.draft, UNMERGED);
    if (!draft.ok) return draft;
    const ready = ['pr', 'ready', ...which];
    const marked =
      draft.value.trim() === 'true' ? await this.did(home, ready, COSTS.ready, DRAFT) : draft;
    if (!marked.ok) return marked;
    const how = [`--${merge.method}`, '--match-head-commit', merge.commit];
    const merged = await this.did(home, ['pr', 'merge', ...which, ...how], COSTS.merge, UNMERGED);
    return merged.ok ? ok(merged.value.trim()) : merged;
  }

  override async checks(home: string, repo: string, branch: string): Of<readonly Host.Check[]> {
    const args = ['pr', 'checks', branch, '--repo', repo, '--json', CHECK_FIELDS];
    const output = await this.gh(home, args, 'action', COSTS.checks);
    if (!output.ok) return output;
    const checks = checksOf(output.value.stdout);
    if (checks !== undefined) return ok(checks);
    if (/no checks reported/i.test(`${output.value.stderr}${output.value.stdout}`)) return ok([]);
    return fail({
      code: 'checks-failed',
      message: `O gh não disse os checks: ${lastLine(output.value)}`,
    });
  }

  override failedLog(home: string, repository: string, run: string): Of<string> {
    const args = ['run', 'view', run, '--repo', repository, '--log-failed'];
    return this.did(home, args, COSTS.failedLog, ['log-failed', 'O gh não deu o log']);
  }

  override async read(home: string, args: readonly string[]): Of<string> {
    const output = await this.gh(home, args, 'tool', readCost(args));
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout);
    return fail({
      code: 'gh-failed',
      message: (output.value.stderr || output.value.stdout).trim(),
    });
  }

  override async pause(ms: number): Of<void> {
    await (this.options.pause?.(ms) ??
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
    return { ok: true, value: undefined };
  }

  /** Uma ação do `gh` pelo orçamento: o que ele escreveu, ou o motivo (o código e o começo dele). */
  private async did(
    home: string,
    args: readonly string[],
    cost: Cost,
    [code, why]: readonly [string, string],
  ): Of<string> {
    const output = await this.gh(home, args, 'action', cost);
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout || output.value.stderr);
    return fail({ code, message: `${why}: ${lastLine(output.value)}` });
  }

  /**
   * Roda o `gh` da conta pelo orçamento: confere o bloqueio e o saldo do recurso (lendo o restante
   * quando precisa), debita a estimativa, roda e, num rate limit, bloqueia o recurso até o reset.
   */
  private async gh(
    home: string,
    args: readonly string[],
    use: Use,
    { pool, points }: Cost,
  ): Of<CommandOutput> {
    const account = this.ledgerOf(home);
    const gauge = account.gauges[pool];
    if (gauge.blocked > this.now()) return this.blocked(pool, gauge.blocked);
    await this.measure(home, account);
    const refused = this.refusal(account, use, { pool, points });
    if (refused !== null) return refused;
    this.debit(gauge, use, points);
    gauge.flying += points;
    const output = await this.options.runner.run(this.binary, args, this.environment(home));
    gauge.flying -= points;
    account.stale ||= use === 'tool';
    if (!output.ok || output.value.code === 0) return output;
    return this.limited(gauge, pool, output.value) ?? output;
  }

  /**
   * Uma leitura REST de fundo condicional: com o `ETag` da anterior, um 304 devolve o corpo guardado
   * sem custo (`changed: false`); um 200 guarda o corpo novo.
   */
  private async conditional(
    home: string,
    path: string,
    cost: Cost,
  ): Of<{ changed: boolean; body: string }> {
    const { tags, gauges } = this.ledgerOf(home);
    const known = tags.get(path);
    const asked = known === undefined ? [] : ['-H', `If-None-Match: ${known.etag}`];
    const output = await this.gh(home, ['api', '-i', ...asked, path], 'background', cost);
    if (!output.ok) return output;
    const { status, etag, body } = responseOf(output.value.stdout);
    if (status === 304 && known !== undefined) {
      this.debit(gauges[cost.pool], 'background', -cost.points);
      return ok({ changed: false, body: known.body });
    }
    if (output.value.code !== 0 || status !== 200)
      return fail({ code: 'gh-failed', message: lastLine(output.value) });
    if (etag !== null) tags.set(path, { etag, body });
    return ok({ changed: true, body });
  }

  private debit(gauge: Gauge, use: Use, points: number): void {
    const spend = this.spendOf(gauge);
    spend.spent += points;
    spend.all += points;
    if (use === 'background') spend.background += points;
  }

  private ledgerOf(home: string): Ledger {
    const known = this.ledgers.get(home) ?? ledger();
    this.ledgers.set(home, known);
    return known;
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  /** O recurso com o gasto do app na janela de agora (uma janela nova zera a conta). */
  private spendOf(gauge: Gauge): Gauge {
    const now = this.now();
    if (now < gauge.until) return gauge;
    const reset = gauge.window?.reset ?? 0;
    return Object.assign(gauge, {
      until: reset > now ? reset : now + BLIND_MS,
      all: 0,
      background: 0,
    });
  }

  private blocked(pool: Pool, until: number): Result<never, AppError> {
    const why = `O GitHub limitou a cota de ${POOLS[pool]} desta conta: volta às ${hourOf(until)}.`;
    return fail({ code: 'rate-limited', message: why });
  }

  /** Lê o restante da conta quando precisa (nunca lido, velho, depois da ferramenta ou do reset). */
  private async measure(home: string, account: Ledger): Promise<void> {
    const now = this.now();
    const gauges = Object.entries(account.gauges);
    const reset = gauges.some(([, gauge]) => (gauge.window?.reset ?? Infinity) <= now);
    if (!account.stale && !reset && now - account.read < REREAD_MS) return;
    const env = this.environment(home);
    account.reading ??= this.options.runner
      .run(this.binary, ['api', 'rate_limit'], env)
      .then((read) => {
        const stdout = read.ok && read.value.code === 0 ? read.value.stdout : '';
        for (const [pool, gauge] of gauges)
          Object.assign(gauge, settled(gauge, windowOf(stdout, pool)));
        Object.assign(account, { read: this.now(), stale: false, reading: undefined });
      });
    await account.reading;
  }

  /** Por que a chamada não cabe (`null`: cabe no teto do app e acima do piso do recurso). */
  private refusal(
    account: Ledger,
    use: Use,
    { pool, points }: Cost,
  ): Result<never, AppError> | null {
    const gauge = this.spendOf(account.gauges[pool]);
    const { window } = gauge;
    const background = use === 'background';
    const blind = `não pôde ser lida: as leituras automáticas esperam a próxima leitura (às ${hourOf(account.read + REREAD_MS)}), e as pedidas param no teto do app até ${hourOf(gauge.until)}`;
    if (window === undefined && !background && gauge.all + points <= BLIND[pool]) return null;
    if (window === undefined)
      return fail({
        code: 'quota-low',
        message: `A cota de ${POOLS[pool]} do GitHub desta conta ${blind}.`,
      });
    const effective = window.remaining - gauge.spent;
    const floor = effective - points >= (background ? BACKGROUND_FLOOR : FLOOR) * window.limit;
    const ceiling = gauge.all + points <= CEILING * window.limit;
    const own = !background || gauge.background + points <= BACKGROUND_CEILING * window.limit;
    if (floor && ceiling && own) return null;
    const left = `restam ${String(Math.max(0, effective))} de ${String(window.limit)}`;
    const why = `A cota de ${POOLS[pool]} do GitHub desta conta está no limite do app (${left}): volta às ${hourOf(window.reset)}.`;
    return fail({ code: 'quota-low', message: why });
  }

  /** Um rate limit dito pelo GitHub: bloqueia o recurso da conta até o reset dele (`null`: não foi). */
  private limited(gauge: Gauge, pool: Pool, output: CommandOutput): Result<never, AppError> | null {
    const said = `${output.stderr}\n${output.stdout}`;
    if (!SECONDARY.test(said) && !PRIMARY.test(said)) return null;
    const now = this.now();
    const reset = gauge.window?.reset ?? 0;
    const primary = reset > now ? reset : now + BLOCK_MS;
    gauge.blocked = SECONDARY.test(said) ? now + SECONDARY_MS : primary;
    return this.blocked(pool, gauge.blocked);
  }

  /** O ambiente do `gh` de uma conta: o do app sem o que troca de conta, mais a pasta dela. */
  private environment(home: string): Record<string, string> {
    return isolatedEnv(this.options.baseEnv, BLOCKED, {
      GH_CONFIG_DIR: home,
      GH_NO_UPDATE_NOTIFIER: '1',
    });
  }
}
