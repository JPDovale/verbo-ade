import type { CommandOutput, RunningCommand } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessesProvider } from '../processes.provider';

/** Os recursos da cota do GitHub. */
type Pool = 'graphql' | 'core' | 'search';

/** Um pull request do repositório de mentira, como a api REST o lista. */
export interface QuotaPull {
  readonly number: number;
  readonly branch: string;
  /** Quando ele mudou por último (ISO 8601). */
  readonly updated: string;
  readonly state?: 'open' | 'closed';
}

/** Como a conta de mentira está no começo. */
export interface QuotaScript {
  /** O limite de cada recurso (sem ele, 5000 no GraphQL e no REST, 30 na busca). */
  readonly limits?: Partial<Record<Pool, number>>;
  /** Quanto resta de cada recurso no começo (sem ele, o limite). */
  readonly remaining?: Partial<Record<Pool, number>>;
  /** O `gh api rate_limit` não responde. */
  readonly unreadable?: boolean;
  /** O GitHub responde um rate limit em cada recurso dado, mesmo com saldo (o secundário, por rajada). */
  readonly limited?: Partial<Record<Pool, 'primary' | 'secondary'>>;
  /** Quantos pontos cada query GraphQL custa (sem ele, 1). */
  readonly cost?: number;
  /** O nó GraphQL do PR mais novo de cada branch (as outras não têm PR). */
  readonly nodes?: Readonly<Record<string, unknown>>;
  /** Os pull requests do repositório, na ordem em que a api os lista. */
  readonly pulls?: readonly QuotaPull[];
}

/** Quando a janela da cota volta: uma hora depois do começo (ms). */
const HOUR = 60 * 60_000;
const START = Date.parse('2026-12-10T22:00:00.000Z');

/**
 * Uma conta do GitHub de mentira atrás do `gh`: a cota de cada recurso (o restante, o limite e a
 * janela de uma hora), o custo de cada comando (uma query GraphQL, `cost`; uma leitura REST, 1; uma
 * busca, 1; o `rate_limit` e um 304, nada), as respostas condicionais (o `ETag` de cada lista muda
 * com `touch`), o rate limit quando um recurso acaba, e o gasto de fora (`outside`). O relógio é o
 * dela (`now`, que anda com `advance` e `during`); `lowest` guarda o menor restante visto e `calls`
 * os argumentos de cada `gh`.
 */
export class QuotaMock extends ProcessesProvider {
  readonly calls: (readonly string[])[] = [];
  readonly lowest: Record<Pool, number>;
  private readonly limits: Record<Pool, number>;
  private readonly left: Record<Pool, number>;
  private reset = START + HOUR;
  private version = 1;
  now = START;

  constructor(private readonly script: QuotaScript = {}) {
    super();
    this.limits = { graphql: 5000, core: 5000, search: 30, ...script.limits };
    this.left = { ...this.limits, ...script.remaining };
    this.lowest = { ...this.left };
  }

  /** Quanto resta agora de um recurso. */
  remaining(pool: Pool): number {
    return this.left[pool];
  }

  /** O relógio anda (e a janela volta, quando passa do reset). */
  advance(ms: number): void {
    this.now += ms;
    if (this.now < this.reset) return;
    this.reset += HOUR;
    Object.assign(this.left, this.limits);
  }

  /** Alguém de fora (o shell, outro app) gasta da mesma conta. */
  outside(pool: Pool, points: number): void {
    this.spend(pool, points);
  }

  /** Os pull requests mudaram: as listas têm um `ETag` novo. */
  touch(): void {
    this.version += 1;
  }

  /** Roda `step` a cada `every` ms, por `total` ms: o relógio anda antes de cada passo. */
  async during(total: number, every: number, step: () => Promise<unknown>): Promise<void> {
    for (let elapsed = every; elapsed <= total; elapsed += every) {
      this.advance(every);
      await step();
    }
  }

  override run(
    _command: string,
    args: readonly string[],
  ): Promise<Result<CommandOutput, AppError>> {
    this.calls.push([...args]);
    return Promise.resolve(ok(this.answer(args)));
  }

  override attach(command: string): Promise<Result<number, AppError>> {
    return Promise.resolve(fail({ code: 'command-failed', message: `${command} não rodou` }));
  }

  override start(command: string): Result<RunningCommand, AppError> {
    return fail({ code: 'command-failed', message: `${command} não rodou` });
  }

  private answer(args: readonly string[]): CommandOutput {
    const command = args.slice(0, 2).join(' ');
    if (command === 'api rate_limit') return this.limit();
    const pool = this.poolOf(args);
    const refused = this.refusedFor(pool);
    if (refused !== undefined) return refused;
    if (command === 'api -i') return this.rest(args);
    this.spend(pool, pool === 'graphql' ? (this.script.cost ?? 1) : 1);
    if (command === 'api graphql') return this.graphql(args);
    return { code: 0, stdout: command === 'pr checks' ? '[]' : '', stderr: '' };
  }

  private poolOf(args: readonly string[]): Pool {
    if (args[0] === 'search') return 'search';
    if (args[0] === 'api' && args[1] !== 'graphql') return 'core';
    return args[0] === 'run' ? 'core' : 'graphql';
  }

  private spend(pool: Pool, points: number): void {
    this.left[pool] -= points;
    this.lowest[pool] = Math.min(this.lowest[pool], this.left[pool]);
  }

  private limit(): CommandOutput {
    if (this.script.unreadable === true) return { code: 1, stdout: '', stderr: 'gh: HTTP 502\n' };
    const window = (pool: Pool) => ({
      limit: this.limits[pool],
      remaining: Math.max(0, this.left[pool]),
      reset: Math.floor(this.reset / 1000),
      used: this.limits[pool] - Math.max(0, this.left[pool]),
    });
    const resources = {
      core: window('core'),
      graphql: window('graphql'),
      search: window('search'),
    };
    return { code: 0, stdout: JSON.stringify({ resources }), stderr: '' };
  }

  /** O rate limit do recurso: o do roteiro, ou o primário quando ele acabou (nenhum: `undefined`). */
  private refusedFor(pool: Pool): CommandOutput | undefined {
    const limited = this.script.limited?.[pool] ?? (this.left[pool] <= 0 ? 'primary' : undefined);
    return limited === undefined ? undefined : this.refused(pool, limited);
  }

  private refused(pool: Pool, kind: 'primary' | 'secondary'): CommandOutput {
    const said =
      kind === 'secondary'
        ? 'gh: You have exceeded a secondary rate limit. Please wait a few minutes. (HTTP 403)'
        : `gh: API rate limit exceeded for user ID 1. (${pool === 'graphql' ? 'GraphQL' : 'HTTP 403'})`;
    return { code: 1, stdout: '', stderr: `${said}\n` };
  }

  /** Uma leitura REST condicional de uma lista de PRs: 304 sem custo, ou 200 com o `ETag` dela. */
  private rest(args: readonly string[]): CommandOutput {
    const path = args.at(-1) ?? '';
    const etag = `"v${String(this.version)}"`;
    if (args.includes(`If-None-Match: ${etag}`))
      return {
        code: 1,
        stdout: 'HTTP/2.0 304 Not Modified\nEtag: x\n\n',
        stderr: 'gh: HTTP 304\n',
      };
    this.spend('core', 1);
    const body = JSON.stringify(this.listed(path));
    return { code: 0, stdout: `HTTP/2.0 200 OK\nEtag: ${etag}\n\n${body}`, stderr: '' };
  }

  private listed(path: string): unknown[] {
    const query = new URLSearchParams(path.slice(path.indexOf('?') + 1));
    const all = this.script.pulls ?? [];
    const open = query.get('state') === 'open';
    const chosen = open ? all.filter((pull) => (pull.state ?? 'open') === 'open') : all;
    const page = Number(query.get('page') ?? '1');
    return chosen.slice((page - 1) * 100, page * 100).map((pull) => ({
      number: pull.number,
      title: `PR ${String(pull.number)}`,
      html_url: `https://github.com/ana/loja/pull/${String(pull.number)}`,
      draft: false,
      state: pull.state ?? 'open',
      created_at: pull.updated,
      updated_at: pull.updated,
      head: { ref: pull.branch, sha: `sha${String(pull.number)}`, repo: { full_name: 'ana/loja' } },
      base: { ref: 'main', repo: { full_name: 'ana/loja' } },
    }));
  }

  /** A consulta agrupada: o nó de cada branch (`h0`, `h1`…) e o custo dela. */
  private graphql(args: readonly string[]): CommandOutput {
    const repository = Object.fromEntries(
      args.flatMap((arg) => {
        const head = /^h(\d+)=(.*)$/.exec(arg);
        if (head === null) return [];
        const node = this.script.nodes?.[head[2] ?? ''];
        return [[`b${head[1] ?? ''}`, { nodes: node === undefined ? [] : [node] }]];
      }),
    );
    const data = { rateLimit: { cost: this.script.cost ?? 1 }, repository };
    return { code: 0, stdout: JSON.stringify({ data }), stderr: '' };
  }
}
