import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { GithubAccount } from '../../../../shared/schemas/github.schema';
import type {
  Check,
  Checkout,
  GithubProvider,
} from '../../../shared/providers/github/github.provider';
import type { RenameService } from '../../sandboxes/services/rename.service';
import type { LinkService } from '../../metrics/services/link.service';
import type { AccountsRepository } from '../repositories/accounts.repository';

const pushInput = z.object({});

const openInput = z.object({
  title: z.string().min(1).describe('O título do pull request.'),
  body: z
    .string()
    .describe('O texto do pull request, em Markdown: o que mudou, por quê e como foi testado.'),
  draft: z.boolean().optional().describe('Abrir como rascunho (o padrão é não).'),
});

const waitInput = z.object({
  timeoutMinutes: z
    .number()
    .int()
    .min(1)
    .max(120)
    .optional()
    .describe('Quanto esperar, no máximo, em minutos (o padrão é 30).'),
});

const renameInput = z.object({
  name: z
    .string()
    .min(1)
    .describe(
      'O nome novo da branch, como a regra de nomes do projeto pede (ex.: hunter/delete-vehicle).',
    ),
});

const readInput = z.object({
  args: z
    .array(z.string().min(1))
    .min(1)
    .describe('Os argumentos do gh, como na linha de comando: ["pr", "view", "12", "--comments"].'),
});

/** Entre uma olhada nos checks e outra. */
const POLL_MS = 30_000;
/** Quantas olhadas sem check nenhum antes de desistir (o CI pode demorar a começar). */
const QUIET_LOOKS = 4;
/** O tanto do log de cada execução que falhou que volta ao modelo. */
const LOG_TAIL = 4000;
/** Quantas execuções que falharam têm o log trazido. */
const LOGS = 3;
/** O tanto da saída de um comando de leitura que volta ao modelo. */
const OUTPUT = 20_000;

/** Branches em que ninguém manda direto (além da base da tarefa). */
const PROTECTED = new Set(['main', 'master']);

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

/** O repositório (`dono/nome`) de uma URL do GitHub, por HTTPS ou SSH; `null` fora do GitHub. */
function repositoryOf(origin: string | null): string | null {
  if (origin === null) return null;
  return /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origin)?.[1] ?? null;
}

/** O fim de um texto longo, com o aviso do corte. */
function tailOf(text: string, size: number): string {
  return text.length <= size ? text : `[…cortado…]\n${text.slice(-size)}`;
}

/** Por que um comando de leitura é recusado (`null`: ele só lê). */
function refusalOf(args: readonly string[]): string | null {
  const [command, sub] = args;
  if (command === undefined || !(command in READ_ONLY))
    return `O comando gh ${command ?? ''} não está entre os de leitura: ${Object.keys(READ_ONLY).join(', ')}.`;
  const allowed = READ_ONLY[command];
  if (allowed && (sub === undefined || !allowed.has(sub)))
    return `gh ${command} só aceita, aqui, ${[...allowed].join(', ')}.`;
  if (command === 'api' && args.some((arg) => WRITES.test(arg)))
    return 'A api do gh, aqui, só lê: sem método, campos (-f, -F) ou corpo.';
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

/** Os checks, uma linha cada. */
function describeChecks(checks: readonly Check[]): string {
  return checks
    .map((check) => {
      const where = check.workflow === '' ? '' : ` (${check.workflow})`;
      return `- ${check.name}${where}: ${check.bucket}${check.link === '' ? '' : ` — ${check.link}`}`;
    })
    .join('\n');
}

/** As execuções de workflow dos checks que falharam (pelo link), sem repetir. */
function failedRuns(checks: readonly Check[]): string[] {
  const runs = checks
    .filter((check) => check.bucket === 'fail')
    .flatMap((check) => /\/actions\/runs\/(\d+)/.exec(check.link)?.[1] ?? []);
  return [...new Set(runs)].slice(0, LOGS);
}

/** Onde o chat trabalha no GitHub: a pasta da conta, o repositório e a pasta no git. */
interface Place {
  readonly home: string;
  readonly repository: string;
  readonly checkout: Checkout;
}

/**
 * As ferramentas do GitHub de um chat num projeto, com a conta do GitHub desta máquina (a primeira
 * conectada): `push_branch` manda os commits da branch em que ele trabalha; `open_pull_request`
 * manda e abre o pull request dela (para a base da tarefa, ou a padrão do repositório);
 * `wait_pull_request_checks` espera o CI do pull request e traz o log do que falhou; `github` roda
 * os comandos do `gh` que só leem (pull requests, issues, execuções, a api no GET); e, na cópia de
 * uma tarefa, `rename_branch` dá à branch o nome definitivo antes do pull request (recusando um nome
 * que já existe no GitHub). Nada vai para a base nem para `main`/`master` direto, nada é forçado, e
 * o merge fica com a pessoa. Fora de um projeto, ou sem conta do GitHub, nenhuma.
 */
export class ToolsService {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly github: GithubProvider,
    private readonly rename: RenameService,
    private readonly links?: LinkService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const folder = chat.worktree?.path ?? chat.project;
    if (folder === undefined) return [];
    const all = this.accounts.all();
    if (!all.ok) return [];
    const [account] = all.value;
    if (account === undefined) return [];
    const base = chat.worktree === undefined ? null : chat.worktree.from.replace(/^origin\//, '');
    const as = `com a conta ${account.login} do GitHub`;
    return [
      {
        name: 'push_branch',
        description: `Manda os commits da branch em que você trabalha para o GitHub (o repositório do origin desta pasta), ${as}. Só o que está commitado vai; nada é forçado, e a base${base === null ? '' : ` (${base})`}, main e master não recebem push direto.`,
        input: pushInput,
        start: () => this.pushed(account, folder, base),
      },
      {
        name: 'open_pull_request',
        description: `Manda a branch em que você trabalha e abre o pull request dela${base === null ? ' para a branch padrão do repositório' : ` para ${base}`}, ${as}. Commite tudo antes: com mudanças sem commit, ele recusa. Se a branch já tem um pull request, devolve o que existe. O merge fica com a pessoa.`,
        input: openInput,
        start: (input) => {
          const parsed = openInput.safeParse(input);
          if (!parsed.success)
            return Promise.resolve('Diga o título (title) e o texto (body) do pull request.');
          return this.opened(account, { chat, folder }, base, parsed.data);
        },
      },
      {
        name: 'wait_pull_request_checks',
        description: `Espera os checks (o CI) do pull request da branch em que você trabalha terminarem e devolve cada um, com o log dos passos que falharam, para você corrigir, commitar e mandar de novo. Olha a cada ${String(POLL_MS / 1000)} segundos, por até timeoutMinutes (30, sem ele).`,
        input: waitInput,
        start: (input) => {
          const parsed = waitInput.safeParse(input);
          const minutes = (parsed.success ? parsed.data.timeoutMinutes : undefined) ?? 30;
          return this.waited(account, folder, base, minutes);
        },
      },
      {
        name: 'github',
        description: `Roda um comando do gh que só lê, ${as}, no repositório desta pasta: gh pr (view, list, diff, checks, status), gh issue (view, list, status), gh run (view, list), gh workflow (view, list), gh release (view, list), gh repo view, gh search e gh api (só GET). Para ler comentários, issues, logs de CI e o que mais o GitHub souber.`,
        input: readInput,
        start: (input) => {
          const parsed = readInput.safeParse(input);
          if (!parsed.success) return Promise.resolve('Diga os argumentos do gh em args.');
          return this.read(account, folder, parsed.data.args);
        },
      },
      ...(chat.worktree === undefined ? [] : [this.renaming(account, chat.worktree.path)]),
    ];
  }

  /** A `rename_branch` da cópia de uma tarefa. */
  private renaming(account: GithubAccount, folder: string): AppTool {
    return {
      name: 'rename_branch',
      description: `Dá o nome definitivo à branch desta cópia de trabalho, sem trocar de branch: no git, no sandbox da cópia e para todos os agentes que trabalham nela. Use antes de mandar a branch ou abrir o pull request. Um nome que já existe no GitHub (${account.login} confere) ou no repositório é recusado: acrescente -2, -3… e tente de novo.`,
      input: renameInput,
      start: (input) => {
        const parsed = renameInput.safeParse(input);
        if (!parsed.success) return Promise.resolve('Diga o nome novo da branch (name).');
        return this.renamed(account, folder, parsed.data.name);
      },
    };
  }

  /** Renomeia a branch, se o nome ainda não existe no GitHub. */
  private async renamed(account: GithubAccount, folder: string, name: string): Promise<string> {
    const place = await this.placeOf(account, folder);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    const remote = await this.github.read(home, [
      'api',
      `repos/${repository}/branches/${encodeURIComponent(name)}`,
    ]);
    if (remote.ok) return `A branch ${name} já existe em ${repository}: escolha outro nome.`;
    const renamed = this.rename.execute(folder, name);
    if (!renamed.ok) return renamed.error.message;
    return `Branch ${checkout.branch ?? '(solta)'} renomeada para ${name}.`;
  }

  /** Manda a branch: o que o git disse, e o que ficou de fora por não estar commitado. */
  private async pushed(
    account: GithubAccount,
    folder: string,
    base: string | null,
  ): Promise<string> {
    const place = await this.branchOf(account, folder, base);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    const branch = checkout.branch ?? '';
    const pushed = await this.github.push(home, folder, { repository, branch });
    if (!pushed.ok) return pushed.error.message;
    const left = checkout.dirty.length;
    const note = left === 0 ? '' : ` ${String(left)} mudança(s) sem commit ficaram de fora.`;
    return `Branch ${branch} enviada para ${repository}, como ${account.login}.${note}`;
  }

  /** Manda a branch e abre o pull request dela. */
  private async opened(
    account: GithubAccount,
    task: { readonly chat: Chat; readonly folder: string },
    base: string | null,
    pull: z.infer<typeof openInput>,
  ): Promise<string> {
    const { folder } = task;
    const place = await this.branchOf(account, folder, base);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    if (checkout.dirty.length > 0)
      return `Há mudanças sem commit: commite (ou descarte) antes de abrir o pull request.\n${checkout.dirty.slice(0, 20).join('\n')}`;
    const head = checkout.branch ?? '';
    const pushed = await this.github.push(home, folder, { repository, branch: head });
    if (!pushed.ok) return pushed.error.message;
    const url = await this.github.open(home, {
      repository,
      head,
      base,
      title: pull.title,
      body: pull.body,
      draft: pull.draft === true,
    });
    if (!url.ok) return url.error.message;
    const { chat } = task;
    if (chat.project !== undefined)
      this.links?.execute({
        chat: chat.id,
        project: chat.project,
        url: url.value.url,
        openedByAgent: url.value.created,
      });
    return `Pull request de ${head}${base === null ? '' : ` para ${base}`}: ${url.value.url}`;
  }

  /** Espera os checks do pull request da branch terminarem (ou o tempo acabar). */
  private async waited(
    account: GithubAccount,
    folder: string,
    base: string | null,
    minutes: number,
  ): Promise<string> {
    const place = await this.branchOf(account, folder, base);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    const branch = checkout.branch ?? '';
    const looks = Math.max(1, Math.ceil((minutes * 60_000) / POLL_MS));
    let last: readonly Check[] = [];
    for (let look = 1; look <= looks; look += 1) {
      const checks = await this.github.checks(home, repository, branch);
      if (!checks.ok) return checks.error.message;
      last = checks.value;
      const quiet = last.length === 0 && look >= QUIET_LOOKS;
      const done = last.length > 0 && last.every((check) => check.bucket !== 'pending');
      if (quiet)
        return `Nenhum check apareceu no pull request de ${branch} em ${repository}: o repositório pode não ter CI para ele.`;
      if (done) return this.reported(home, repository, branch, last);
      if (look < looks) await this.github.pause(POLL_MS);
    }
    return `Os checks de ${branch} ainda rodam depois de ${String(minutes)} min:\n${describeChecks(last)}`;
  }

  /** Os checks que terminaram e, dos que falharam, o log. */
  private async reported(
    home: string,
    repository: string,
    branch: string,
    checks: readonly Check[],
  ): Promise<string> {
    const failed = checks.some((check) => check.bucket === 'fail' || check.bucket === 'cancel');
    const head = failed
      ? `Os checks de ${branch} terminaram com falha:`
      : `Os checks de ${branch} passaram:`;
    const logs: string[] = [];
    for (const run of failedRuns(checks)) {
      const log = await this.github.failedLog(home, repository, run);
      logs.push(
        log.ok
          ? `Log da execução ${run} (os passos que falharam):\n\`\`\`\n${tailOf(log.value.trim(), LOG_TAIL)}\n\`\`\``
          : `O log da execução ${run} não veio: ${log.error.message}`,
      );
    }
    return [head, describeChecks(checks), ...logs].join('\n\n');
  }

  /** Roda um comando de leitura do gh, no repositório da pasta. */
  private async read(
    account: GithubAccount,
    folder: string,
    args: readonly string[],
  ): Promise<string> {
    const refused = refusalOf(args);
    if (refused !== null) return refused;
    const place = await this.placeOf(account, folder);
    if (!place.ok) return place.error.message;
    const output = await this.github.read(place.value.home, scoped(args, place.value.repository));
    if (!output.ok) return `O gh falhou: ${output.error.message}`;
    const text = output.value.trim();
    return text === '' ? 'O gh não escreveu nada.' : tailOf(text, OUTPUT);
  }

  /** Onde o chat trabalha, numa branch própria (nem solta, nem a base, nem main/master). */
  private async branchOf(
    account: GithubAccount,
    folder: string,
    base: string | null,
  ): Promise<Result<Place, AppError>> {
    const place = await this.placeOf(account, folder);
    if (!place.ok) return place;
    const { branch } = place.value.checkout;
    if (branch === null)
      return fail({
        code: 'detached',
        message: 'A pasta está com o HEAD solto: crie uma branch para o trabalho antes.',
      });
    if (branch === base || PROTECTED.has(branch))
      return fail({
        code: 'protected-branch',
        message: `A branch ${branch} é a base: trabalhe numa branch própria antes de mandar.`,
      });
    return place;
  }

  /** A pasta da conta, o repositório do origin da pasta e o estado dela no git. */
  private async placeOf(account: GithubAccount, folder: string): Promise<Result<Place, AppError>> {
    const home = this.accounts.home(account.id);
    if (!home.ok) return home;
    const checkout = await this.github.checkout(folder);
    if (!checkout.ok) return checkout;
    const repository = repositoryOf(checkout.value.origin);
    if (repository === null)
      return fail({
        code: 'not-github',
        message: `O origin desta pasta (${checkout.value.origin ?? 'nenhum'}) não é um repositório do GitHub.`,
      });
    return ok({ home: home.value, repository, checkout: checkout.value });
  }
}
