import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { CodeHost } from '../../../../../shared/schemas/code-host.schema';
import {
  CodeHostProvider,
  type Check,
  type Checkout,
  type DeviceLogin,
  type OpenedPullRequest,
  type OpenPull,
  type PullChanges,
  type Merge,
  type Review,
  type PullRequest,
  type Reader,
} from '../code-host.provider';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';

/** O roteiro do dublê: como o login começa, como ele termina e quem está conectado depois. */
export interface CodeHostScript {
  readonly login?: Result<{ url: string; code: string }, AppError>;
  readonly done?: Result<void, AppError>;
  readonly whoami?: Result<string | null, AppError>;
  readonly checkout?: Result<Checkout, AppError>;
  readonly push?: Result<string, AppError>;
  readonly open?: Result<OpenedPullRequest, AppError>;
  /** Os pull requests abertos de cada olhada, na ordem (a última se repete). */
  readonly pulls?: readonly Result<readonly OpenPull[], AppError>[];
  /** O PR de cada branch (sem ele, a branch não tem PR). */
  readonly pull?: Result<ChatPull | null, AppError>;
  /** O PR de cada branch em cada consulta agrupada, na ordem (a última se repete); vence `pull`. */
  readonly looks?: readonly Result<ChatPull | null, AppError>[];
  /** O PR de algumas branches, em toda consulta agrupada (vence `looks` e `pull`). */
  readonly branches?: Readonly<Record<string, ChatPull | null>>;
  /** O que o detector diz em cada olhada, na ordem (a última se repete; sem ele, nada mudou). */
  readonly changes?: readonly Result<PullChanges, AppError>[];
  /** As contas (pela pasta) cujas leituras de fundo (`pullsOf`, `changes`) falham com o erro dado. */
  readonly refused?: Readonly<Record<string, AppError>>;
  readonly review?: Result<string, AppError>;
  readonly merge?: Result<string, AppError>;
  /** Os checks de cada olhada, na ordem (a última se repete). */
  readonly checks?: readonly Result<readonly Check[], AppError>[];
  readonly failedLog?: Result<string, AppError>;
  readonly read?: Result<string, AppError>;
  readonly reads?: readonly Result<string, AppError>[];
  /** Como a ferramenta de leitura recebe um comando (sem ele, aceita como veio). */
  readonly readable?: Result<readonly string[], AppError>;
}

/** Uma chamada ao dublê: o método e o que ele recebeu. */
export type CodeHostCall =
  | { readonly method: 'login' | 'whoami'; readonly home: string }
  | { readonly method: 'checkout'; readonly folder: string }
  | {
      readonly method: 'push';
      readonly home: string;
      readonly folder: string;
      readonly repository: string;
      readonly branch: string;
    }
  | { readonly method: 'open'; readonly home: string; readonly pull: PullRequest }
  | { readonly method: 'pulls'; readonly home: string; readonly repository: string }
  | {
      readonly method: 'pullsOf';
      readonly home: string;
      readonly repository: string;
      readonly branches: readonly string[];
    }
  | { readonly method: 'changes'; readonly home: string; readonly repository: string }
  | {
      readonly method: 'review';
      readonly home: string;
      readonly repository: string;
      readonly number: number;
      readonly review: Review;
    }
  | {
      readonly method: 'merge';
      readonly home: string;
      readonly repository: string;
      readonly number: number;
      readonly merge: Merge;
    }
  | { readonly method: 'checks'; readonly repository: string; readonly branch: string }
  | { readonly method: 'failedLog'; readonly repository: string; readonly run: string }
  | { readonly method: 'read'; readonly args: readonly string[] }
  | { readonly method: 'pause'; readonly ms: number };

const UNSCRIPTED = { code: 'unscripted', message: 'Fora do roteiro.' };

/** A hospedagem do dublê: o GitHub, com os arquivos de sempre na pasta privada. */
const HOST: CodeHost = { id: 'github', label: 'GitHub', mcp: 'https://api.githubcopilot.com/mcp/' };

const READER: Reader = { tool: 'github', program: 'gh', accepts: 'gh pr view e gh api (só GET)' };

/**
 * Uma hospedagem (o GitHub) que segue o roteiro dado: o login mostra a página e o código e termina como o roteiro
 * manda (sem `done`, só termina quando cancelado, com erro). Anota cada chamada (`calls`, com a
 * pasta) e os cancelamentos (`cancelled`).
 */
export class ScriptedMock extends CodeHostProvider {
  readonly calls: CodeHostCall[] = [];
  private looked = 0;
  private listed = 0;
  private grouped = 0;
  private detected = 0;
  private readCount = 0;
  cancelled = 0;

  override readonly descriptor = HOST;
  override readonly reader = READER;

  constructor(private readonly script: CodeHostScript = {}) {
    super();
  }

  override repository(origin: string | null): Result<string, AppError> {
    const found = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origin ?? '')?.[1];
    if (found !== undefined) return ok(found);
    return fail({
      code: 'not-code-host',
      message: `O origin desta pasta (${origin ?? 'nenhum'}) não é um repositório do GitHub.`,
    });
  }

  override runOf(check: Check): Result<string | null, AppError> {
    return ok(/\/actions\/runs\/(\d+)/.exec(check.link)?.[1] ?? null);
  }

  override readable(args: readonly string[]): Result<readonly string[], AppError> {
    return this.script.readable ?? ok([...args]);
  }

  override login(home: string): Promise<Result<DeviceLogin, AppError>> {
    this.calls.push({ method: 'login', home });
    const shown =
      this.script.login ?? ok({ url: 'https://github.com/login/device', code: 'ABCD-1234' });
    if (!shown.ok) return Promise.resolve(shown);
    const { promise: done, resolve: finish } = Promise.withResolvers<Result<void, AppError>>();
    if (this.script.done !== undefined) finish(this.script.done);
    return Promise.resolve(
      ok({
        ...shown.value,
        cancel: () => {
          this.cancelled += 1;
          finish(fail({ code: 'login-cancelled', message: 'O login foi cancelado.' }));
        },
        done,
      }),
    );
  }

  override whoami(home: string): Promise<Result<string | null, AppError>> {
    this.calls.push({ method: 'whoami', home });
    return Promise.resolve(this.script.whoami ?? ok(null));
  }

  override checkout(folder: string): Promise<Result<Checkout, AppError>> {
    this.calls.push({ method: 'checkout', folder });
    return Promise.resolve(
      this.script.checkout ??
        ok({ branch: 'verbo/busca', origin: 'git@github.com:ana/loja.git', dirty: [] }),
    );
  }

  override push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'push', home, folder, ...target });
    return Promise.resolve(this.script.push ?? ok('To https://github.com/ana/loja.git'));
  }

  /** Pergunta como o `gh` perguntaria (uma leitura da api), para o roteiro dos `reads` valer. */
  override async hasBranch(
    home: string,
    repository: string,
    branch: string,
  ): Promise<Result<boolean, AppError>> {
    const path = `repos/${repository}/branches/${encodeURIComponent(branch)}`;
    return ok((await this.read(home, ['api', path])).ok);
  }

  override open(home: string, pull: PullRequest): Promise<Result<OpenedPullRequest, AppError>> {
    this.calls.push({ method: 'open', home, pull });
    return Promise.resolve(
      this.script.open ?? ok({ url: 'https://github.com/ana/loja/pull/7', created: true }),
    );
  }

  override pulls(home: string, repository: string): Promise<Result<readonly OpenPull[], AppError>> {
    this.calls.push({ method: 'pulls', home, repository });
    const all = this.script.pulls ?? [];
    const look = all[Math.min(this.listed, all.length - 1)] ?? fail(UNSCRIPTED);
    this.listed += 1;
    return Promise.resolve(look);
  }

  override pullsOf(
    home: string,
    repository: string,
    branches: readonly string[],
  ): Promise<Result<ReadonlyMap<string, ChatPull | null>, AppError>> {
    this.calls.push({ method: 'pullsOf', home, repository, branches: [...branches] });
    const refused = this.script.refused?.[home];
    if (refused !== undefined) return Promise.resolve(fail(refused));
    const all = this.script.looks ?? [];
    const look = all[Math.min(this.grouped, all.length - 1)] ?? this.script.pull ?? ok(null);
    this.grouped += 1;
    if (!look.ok) return Promise.resolve(look);
    const fixed = this.script.branches ?? {};
    return Promise.resolve(
      ok(
        new Map(
          branches.map((branch) => [
            branch,
            Object.hasOwn(fixed, branch) ? (fixed[branch] ?? null) : look.value,
          ]),
        ),
      ),
    );
  }

  override changes(home: string, repository: string): Promise<Result<PullChanges, AppError>> {
    this.calls.push({ method: 'changes', home, repository });
    const refused = this.script.refused?.[home];
    if (refused !== undefined) return Promise.resolve(fail(refused));
    const all = this.script.changes ?? [];
    const look = all[Math.min(this.detected, all.length - 1)];
    this.detected += 1;
    return Promise.resolve(look ?? ok({ changed: false, stamps: new Map() }));
  }

  override review(
    home: string,
    repository: string,
    number: number,
    review: Review,
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'review', home, repository, number, review });
    const url = `https://github.com/${repository}/pull/${String(number)}#pullrequestreview-1`;
    return Promise.resolve(this.script.review ?? ok(url));
  }

  override merge(
    home: string,
    repository: string,
    number: number,
    merge: Merge,
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'merge', home, repository, number, merge });
    return Promise.resolve(this.script.merge ?? ok(`Merged pull request #${String(number)}`));
  }

  override checks(
    _home: string,
    repository: string,
    branch: string,
  ): Promise<Result<readonly Check[], AppError>> {
    this.calls.push({ method: 'checks', repository, branch });
    const all = this.script.checks ?? [];
    const look = all[Math.min(this.looked, all.length - 1)] ?? fail(UNSCRIPTED);
    this.looked += 1;
    return Promise.resolve(look);
  }

  override failedLog(
    _home: string,
    repository: string,
    run: string,
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'failedLog', repository, run });
    return Promise.resolve(this.script.failedLog ?? fail(UNSCRIPTED));
  }

  override read(_home: string, args: readonly string[]): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'read', args });
    const result = this.script.reads?.[this.readCount];
    this.readCount += 1;
    return Promise.resolve(result ?? this.script.read ?? fail(UNSCRIPTED));
  }

  override pause(ms: number): Promise<Result<void, AppError>> {
    this.calls.push({ method: 'pause', ms });
    return Promise.resolve({ ok: true, value: undefined });
  }
}
