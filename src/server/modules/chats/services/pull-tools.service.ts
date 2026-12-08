import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { folderOf } from '../../../../shared/kernel/folder';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { CodeHostAccount } from '../../../../shared/schemas/code-host.schema';
import type {
  Check,
  Checkout,
  CodeHostProvider,
} from '../../../shared/providers/code-host/code-host.provider';
import type { RenameService } from './rename.service';
import type { AccountsPort } from '../../code-host/public.port';
import type { RecordsPort } from '../../sandboxes/public.port';
import type { LinkPort } from '../../metrics/public.port';

const pathField = z
  .string()
  .trim()
  .min(1)
  .optional()
  .describe(
    'A pasta do trabalho, quando não é a deste chat: a raiz de outra worktree do mesmo projeto (o sandbox que você subiu com path, por exemplo), absoluta ou relativa à pasta do chat. Sem ele, a pasta do chat.',
  );

const pushInput = z.object({ path: pathField });

const openInput = z.object({
  title: z.string().min(1).describe('O título do pull request.'),
  body: z
    .string()
    .describe('O texto do pull request, em Markdown: o que mudou, por quê e como foi testado.'),
  draft: z.boolean().optional().describe('Abrir como rascunho (o padrão é não).'),
  path: pathField,
});

const waitInput = z.object({
  timeoutMinutes: z
    .number()
    .int()
    .min(1)
    .max(120)
    .optional()
    .describe('Quanto esperar, no máximo, em minutos (o padrão é 30).'),
  path: pathField,
});

const renameInput = z.object({
  name: z
    .string()
    .min(1)
    .describe(
      'O nome novo da branch, como a regra de nomes do projeto pede (ex.: hunter/delete-vehicle).',
    ),
  path: pathField,
});

/** A entrada da ferramenta de leitura, com o programa da hospedagem (o `gh`, por exemplo). */
function readInputOf(program: string) {
  return z.object({
    args: z
      .array(z.string().min(1))
      .min(1)
      .describe(
        `Os argumentos do ${program}, como na linha de comando: ["pr", "view", "12", "--comments"].`,
      ),
  });
}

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

/** O fim de um texto longo, com o aviso do corte. */
function tailOf(text: string, size: number): string {
  return text.length <= size ? text : `[…cortado…]\n${text.slice(-size)}`;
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

/** A porta das cópias de trabalho: renomear a branch de uma e achar o registro dela (de onde saiu). */
export interface CopiesPort {
  readonly rename: RenameService;
  readonly records: RecordsPort;
}

/** A pasta em que a ferramenta age e a base da branch dela (sem base conhecida, a padrão). */
interface Where {
  readonly folder: string;
  readonly base: string | null;
}

/** Uma base sem o remoto (`origin/develop` é `develop`). */
function bareOf(from: string): string {
  return from.replace(/^origin\//, '');
}

/** O `path` que a ferramenta recebeu (nenhum, se a entrada não traz). */
function pathOf(input: unknown): unknown {
  return typeof input === 'object' && input !== null && 'path' in input ? input.path : undefined;
}

/** Onde o chat trabalha na hospedagem: a pasta da conta, o repositório e a pasta no git. */
interface Place {
  readonly home: string;
  readonly repository: string;
  readonly checkout: Checkout;
}

/**
 * As ferramentas da hospedagem do código de um chat num projeto, com a conta dela desta máquina (a
 * primeira conectada): `push_branch` manda os commits da branch em que ele trabalha;
 * `open_pull_request` manda e abre o pull request dela (para a base da tarefa, ou a padrão do
 * repositório); `wait_pull_request_checks` espera o CI do pull request e traz o log do que falhou;
 * a ferramenta de leitura da hospedagem (com o nome e o programa que o adapter declara) roda os
 * comandos que só leem; e `rename_branch` dá à branch de uma cópia de trabalho o nome definitivo
 * antes do pull request (recusando um nome que já existe na hospedagem). Nada vai para a base nem
 * para `main`/`master` direto, nada é forçado, e o merge fica com a pessoa. Todas, menos a de
 * leitura, aceitam `path`: a worktree em que agir quando não é a do chat (o sandbox que um chat na
 * pasta do projeto subiu), com a base do registro dela. Fora de um projeto, ou
 * sem conta, nenhuma.
 */
export class PullToolsService {
  constructor(
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
    private readonly copies: CopiesPort,
    private readonly links?: LinkPort,
  ) {}

  execute(chat: Chat): AppTool[] {
    const folder = chat.worktree?.path ?? chat.project;
    if (folder === undefined) return [];
    const all = this.accounts.all();
    if (!all.ok) return [];
    const [account] = all.value;
    if (account === undefined) return [];
    const base = chat.worktree === undefined ? null : bareOf(chat.worktree.from);
    const where = (input: unknown): Where => this.whereOf(chat, folder, input);
    const { label } = this.host.descriptor;
    const as = `com a conta ${account.login} do ${label}`;
    return [
      {
        name: 'push_branch',
        description: `Manda os commits da branch em que você trabalha para o ${label} (o repositório do origin desta pasta), ${as}. Só o que está commitado vai; nada é forçado, e a base${base === null ? '' : ` (${base})`}, main e master não recebem push direto.`,
        input: pushInput,
        start: (input) => {
          const at = where(input);
          return this.pushed(account, at.folder, at.base);
        },
      },
      {
        name: 'open_pull_request',
        description: `Manda a branch em que você trabalha e abre o pull request dela${base === null ? ' para a branch padrão do repositório' : ` para ${base}`}, ${as}. Commite tudo antes: com mudanças sem commit, ele recusa. Se a branch já tem um pull request, devolve o que existe. O merge fica com a pessoa.`,
        input: openInput,
        start: (input) => {
          const parsed = openInput.safeParse(input);
          if (!parsed.success)
            return Promise.resolve('Diga o título (title) e o texto (body) do pull request.');
          const at = where(input);
          return this.opened(account, { chat, folder: at.folder }, at.base, parsed.data);
        },
      },
      {
        name: 'wait_pull_request_checks',
        description: `Espera os checks (o CI) do pull request da branch em que você trabalha terminarem e devolve cada um, com o log dos passos que falharam, para você corrigir, commitar e mandar de novo. Olha a cada ${String(POLL_MS / 1000)} segundos, por até timeoutMinutes (30, sem ele).`,
        input: waitInput,
        start: (input) => {
          const parsed = waitInput.safeParse(input);
          const minutes = (parsed.success ? parsed.data.timeoutMinutes : undefined) ?? 30;
          const at = where(input);
          return this.waited(account, at.folder, at.base, minutes);
        },
      },
      this.reading(account, folder, as),
      this.renaming(account, where),
    ];
  }

  /**
   * A pasta da ferramenta (a do chat, ou a worktree dada em `path`) e a base dela: a da cópia do chat,
   * a do sandbox registrado nessa pasta ou, sem nenhum, a padrão do repositório.
   */
  private whereOf(chat: Chat, home: string, input: unknown): Where {
    const folder = folderOf(home, pathOf(input));
    if (chat.worktree?.path === folder) return { folder, base: bareOf(chat.worktree.from) };
    const all = this.copies.records.all();
    const record = all.ok ? all.value.find((candidate) => candidate.path === folder) : undefined;
    return { folder, base: record === undefined ? null : bareOf(record.from) };
  }

  /** A ferramenta de leitura da hospedagem, com o nome e o programa que o adapter declara. */
  private reading(account: CodeHostAccount, folder: string, as: string): AppTool {
    const { tool, program, accepts } = this.host.reader;
    const input = readInputOf(program);
    return {
      name: tool,
      description: `Roda um comando do ${program} que só lê, ${as}, no repositório desta pasta: ${accepts}. Para ler comentários, issues, logs de CI e o que mais o ${this.host.descriptor.label} souber.`,
      input,
      start: (given) => {
        const parsed = input.safeParse(given);
        if (!parsed.success) return Promise.resolve(`Diga os argumentos do ${program} em args.`);
        return this.read(account, folder, parsed.data.args);
      },
    };
  }

  /** A `rename_branch` de uma cópia de trabalho: a do chat, ou o sandbox dado em `path`. */
  private renaming(account: CodeHostAccount, where: (input: unknown) => Where): AppTool {
    return {
      name: 'rename_branch',
      description: `Dá o nome definitivo à branch de uma cópia de trabalho (a deste chat, ou o sandbox em \`path\`), sem trocar de branch: no git, no sandbox da cópia e para todos os agentes que trabalham nela. Use antes de mandar a branch ou abrir o pull request. Um nome que já existe no ${this.host.descriptor.label} (${account.login} confere) ou no repositório é recusado: acrescente -2, -3… e tente de novo.`,
      input: renameInput,
      start: (input) => {
        const parsed = renameInput.safeParse(input);
        if (!parsed.success) return Promise.resolve('Diga o nome novo da branch (name).');
        return this.renamed(account, where(input).folder, parsed.data.name);
      },
    };
  }

  /** Renomeia a branch, se o nome ainda não existe na hospedagem. */
  private async renamed(account: CodeHostAccount, folder: string, name: string): Promise<string> {
    const place = await this.placeOf(account, folder);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    const remote = await this.host.hasBranch(home, repository, name);
    if (!remote.ok) return remote.error.message;
    if (remote.value) return `A branch ${name} já existe em ${repository}: escolha outro nome.`;
    const renamed = await this.copies.rename.execute(folder, name);
    if (!renamed.ok) return renamed.error.message;
    return `Branch ${checkout.branch ?? '(solta)'} renomeada para ${name}.`;
  }

  /** Manda a branch: o que o git disse, e o que ficou de fora por não estar commitado. */
  private async pushed(
    account: CodeHostAccount,
    folder: string,
    base: string | null,
  ): Promise<string> {
    const place = await this.branchOf(account, folder, base);
    if (!place.ok) return place.error.message;
    const { home, repository, checkout } = place.value;
    const branch = checkout.branch ?? '';
    const pushed = await this.host.push(home, folder, { repository, branch });
    if (!pushed.ok) return pushed.error.message;
    const left = checkout.dirty.length;
    const note = left === 0 ? '' : ` ${String(left)} mudança(s) sem commit ficaram de fora.`;
    return `Branch ${branch} enviada para ${repository}, como ${account.login}.${note}`;
  }

  /** Manda a branch e abre o pull request dela. */
  private async opened(
    account: CodeHostAccount,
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
    const pushed = await this.host.push(home, folder, { repository, branch: head });
    if (!pushed.ok) return pushed.error.message;
    const url = await this.host.open(home, {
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
    account: CodeHostAccount,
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
      const checks = await this.host.checks(home, repository, branch);
      if (!checks.ok) return checks.error.message;
      last = checks.value;
      const quiet = last.length === 0 && look >= QUIET_LOOKS;
      const done = last.length > 0 && last.every((check) => check.bucket !== 'pending');
      if (quiet)
        return `Nenhum check apareceu no pull request de ${branch} em ${repository}: o repositório pode não ter CI para ele.`;
      if (done) return this.reported(home, repository, branch, last);
      if (look < looks) await this.host.pause(POLL_MS);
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
    const runs = checks
      .filter((check) => check.bucket === 'fail')
      .flatMap((check) => {
        const run = this.host.runOf(check);
        return run.ok && run.value !== null ? [run.value] : [];
      });
    for (const run of [...new Set(runs)].slice(0, LOGS)) {
      const log = await this.host.failedLog(home, repository, run);
      logs.push(
        log.ok
          ? `Log da execução ${run} (os passos que falharam):\n\`\`\`\n${tailOf(log.value.trim(), LOG_TAIL)}\n\`\`\``
          : `O log da execução ${run} não veio: ${log.error.message}`,
      );
    }
    return [head, describeChecks(checks), ...logs].join('\n\n');
  }

  /** Roda um comando da ferramenta de leitura, no repositório da pasta. */
  private async read(
    account: CodeHostAccount,
    folder: string,
    args: readonly string[],
  ): Promise<string> {
    const place = await this.placeOf(account, folder);
    if (!place.ok) return place.error.message;
    const command = this.host.readable(args, place.value.repository);
    if (!command.ok) return command.error.message;
    const { program } = this.host.reader;
    const output = await this.host.read(place.value.home, command.value);
    if (!output.ok) return `O ${program} falhou: ${output.error.message}`;
    const text = output.value.trim();
    return text === '' ? `O ${program} não escreveu nada.` : tailOf(text, OUTPUT);
  }

  /** Onde o chat trabalha, numa branch própria (nem solta, nem a base, nem main/master). */
  private async branchOf(
    account: CodeHostAccount,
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
  private async placeOf(
    account: CodeHostAccount,
    folder: string,
  ): Promise<Result<Place, AppError>> {
    const home = this.accounts.home(account.id);
    if (!home.ok) return home;
    const checkout = await this.host.checkout(folder);
    if (!checkout.ok) return checkout;
    const repository = this.host.repository(checkout.value.origin);
    if (!repository.ok) return repository;
    return ok({ home: home.value, repository: repository.value, checkout: checkout.value });
  }
}
