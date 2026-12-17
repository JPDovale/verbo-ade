import {
  isolatedEnv,
  type CommandOutput,
  type CommandRunner,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { TrackerProvider } from '../tracker.provider';
import type * as Tracker from '../tracker.provider';

/** Como o adapter roda o `gh`: quem roda programas, o ambiente do app e o binário. */
export interface GhOptions {
  readonly runner: CommandRunner;
  readonly baseEnv: Readonly<Record<string, string | undefined>>;
  /** O `gh` a rodar (sem ele, o do PATH). */
  readonly binary?: string;
}

/** O que um método do adapter devolve. */
type Of<T> = Promise<Result<T, AppError>>;

/** O que nunca passa do app para o `gh` de uma conta: o token e a pasta de outra conta. */
const BLOCKED = /^(?:GH_|GITHUB_)/;

/** O que o GitHub diz quando a cota acabou. */
const LIMITED = /rate limit|abuse detection/i;

/** O label que já existe, quando se tenta criá-lo de novo. */
const EXISTS = /already_exists/;

/** O estado da issue como a api REST o escreve. */
const STATES: Readonly<Record<NonNullable<Tracker.IssueChange['state']>, readonly string[]>> = {
  open: ['state=open'],
  completed: ['state=closed', 'state_reason=completed'],
  'not-planned': ['state=closed', 'state_reason=not_planned'],
};

/** O código da falha pelo que o GitHub disse: sem cota, o que já existe, ou outra. */
function codeOf(said: string): string {
  if (LIMITED.test(said)) return 'rate-limited';
  return EXISTS.test(said) ? 'exists' : 'issue-failed';
}

/** Os campos de texto para a api do `gh`, crus (`-f`: nada de ler arquivo com `@`). */
function fields(values: readonly string[]): string[] {
  return values.flatMap((value) => ['-f', value]);
}

/** As linhas não vazias do que o `gh` escreveu. */
function linesOf(stdout: string): string[] {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** A última coisa que o `gh` disse (o motivo, quando ele falha). */
function lastLine(output: CommandOutput): string {
  const said = (output.stderr || output.stdout).trim();
  return said.slice(said.lastIndexOf('\n') + 1);
}

/** A falha de um relabel que parou no meio, dizendo o que já tinha mudado (se algo mudou). */
function partly(error: AppError, added: readonly string[], removed: readonly string[]): AppError {
  const done = [
    ...(added.length === 0 ? [] : [`pôs ${added.join(', ')}`]),
    ...(removed.length === 0 ? [] : [`tirou ${removed.join(', ')}`]),
  ];
  if (done.length === 0) return error;
  return { ...error, message: `${error.message} (antes disso, já ${done.join(' e ')})` };
}

/** Os campos da mudança de uma issue (título, texto e estado), só os que vieram. */
function changeFields(change: Tracker.IssueChange): string[] {
  const title = change.title === undefined ? [] : [`title=${change.title}`];
  const body = change.body === undefined ? [] : [`body=${change.body}`];
  const state = change.state === undefined ? [] : STATES[change.state];
  return fields([...title, ...body, ...state]);
}

/**
 * As issues do GitHub pelo `gh` (a api REST), com o login de cada conta (a pasta dela como
 * `GH_CONFIG_DIR`, sem nada do ambiente do app que mude de conta). Cada escrita custa um ponto da
 * cota REST da conta; uma cota esgotada volta como `rate-limited`, com o que o GitHub disse.
 */
export class GhAdapter extends TrackerProvider {
  private readonly binary: string;

  constructor(private readonly options: GhOptions) {
    super();
    this.binary = options.binary ?? 'gh';
  }

  override async labels(at: Tracker.Repo): Of<readonly string[]> {
    const path = `repos/${at.repository}/labels?per_page=100`;
    const said = await this.api(at.home, ['--paginate', path, '--jq', '.[].name'], 'labels');
    return said.ok ? ok(linesOf(said.value)) : said;
  }

  override async createLabel(at: Tracker.Repo, label: Tracker.Label): Of<void> {
    const { name, color, description } = label;
    const values = [`name=${name}`, `color=${color}`, `description=${description}`];
    const args = ['--method', 'POST', `repos/${at.repository}/labels`, ...fields(values)];
    const said = await this.api(at.home, args, `label ${name}`);
    if (said.ok || said.error.code === 'exists') return { ok: true, value: undefined };
    return said;
  }

  override async open(at: Tracker.Repo, issue: Tracker.NewIssue): Of<Tracker.OpenedIssue> {
    const labels = issue.labels.map((label) => `labels[]=${label}`);
    const values = fields([`title=${issue.title}`, `body=${issue.body}`, ...labels]);
    const path = `repos/${at.repository}/issues`;
    const args = ['--method', 'POST', path, ...values, '--jq', '.number, .html_url'];
    const said = await this.api(at.home, args, 'issue');
    if (!said.ok) return said;
    const [number = '', url = ''] = linesOf(said.value);
    if (/^[1-9]\d*$/.test(number) && url.startsWith('https://'))
      return ok({ number: Number(number), url });
    return fail({ code: 'issue-failed', message: `O gh não disse a issue: ${said.value.trim()}` });
  }

  override async issue(at: Tracker.Repo, number: number): Of<Tracker.IssueState> {
    const path = `repos/${at.repository}/issues/${String(number)}`;
    const args = [path, '--jq', '(.pull_request != null), .labels[].name'];
    const said = await this.api(at.home, args, `issue #${String(number)}`);
    if (!said.ok) return said;
    const [kind = '', ...labels] = linesOf(said.value);
    if (kind === 'true' || kind === 'false') return ok({ labels, pullRequest: kind === 'true' });
    return fail({ code: 'issue-failed', message: `O gh não disse a issue: ${said.value.trim()}` });
  }

  override async relabel(at: Tracker.Repo, number: number, change: Tracker.Relabel): Of<void> {
    const path = `repos/${at.repository}/issues/${String(number)}/labels`;
    const which = `issue #${String(number)}`;
    if (change.add.length > 0) {
      const values = fields(change.add.map((label) => `labels[]=${label}`));
      const added = await this.api(at.home, ['--method', 'POST', path, ...values], which);
      if (!added.ok) return added;
    }
    const gone: string[] = [];
    for (const label of change.remove) {
      const url = `${path}/${encodeURIComponent(label)}`;
      const removed = await this.api(at.home, ['--method', 'DELETE', url], which);
      if (!removed.ok) return fail(partly(removed.error, change.add, gone));
      gone.push(label);
    }
    return { ok: true, value: undefined };
  }

  override async edit(at: Tracker.Repo, number: number, change: Tracker.IssueChange): Of<string> {
    const path = `repos/${at.repository}/issues/${String(number)}`;
    const args = ['--method', 'PATCH', path, ...changeFields(change), '--jq', '.html_url'];
    const said = await this.api(at.home, args, `issue #${String(number)}`);
    return said.ok ? ok(said.value.trim()) : said;
  }

  override async comment(at: Tracker.Repo, number: number, body: string): Of<string> {
    const path = `repos/${at.repository}/issues/${String(number)}/comments`;
    const args = ['--method', 'POST', path, ...fields([`body=${body}`]), '--jq', '.html_url'];
    const said = await this.api(at.home, args, `issue #${String(number)}`);
    return said.ok ? ok(said.value.trim()) : said;
  }

  /** Um `gh api` com o login da conta: o que ele escreveu, ou o motivo (cota ou falha). */
  private async api(home: string, args: readonly string[], what: string): Of<string> {
    const env = isolatedEnv(this.options.baseEnv, BLOCKED, {
      GH_CONFIG_DIR: home,
      GH_NO_UPDATE_NOTIFIER: '1',
    });
    const output = await this.options.runner.run(this.binary, ['api', ...args], env);
    if (!output.ok) return output;
    if (output.value.code === 0) return ok(output.value.stdout);
    const said = `${output.value.stderr}\n${output.value.stdout}`;
    const code = codeOf(said);
    return fail({ code, message: `O GitHub recusou (${what}): ${lastLine(output.value)}` });
  }
}
