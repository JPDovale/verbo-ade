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
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { LogProvider } from '../../../shared/providers/log/log.provider';
import type { RenameService } from './rename.service';
import type { AccountsPort, PullsPort } from '../../code-host/public.port';
import type { RecordsPort } from '../../sandboxes/public.port';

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

/**
 * Entre uma olhada nos checks e outra: 30 s, 60 s, 2 min e 4 min, depois a cada 5 min enquanto nada
 * muda; quando um check termina, volta aos 30 s.
 */
const LOOKS_MS = [30_000, 60_000, 120_000, 240_000, 300_000] as const;
/** Por quanto tempo uma leitura dos checks serve às outras esperas da mesma branch e conta. */
const SHARED_MS = 25_000;
/** Os erros de cota da hospedagem: a resposta diz o recurso e a hora, e o log fica com o aviso. */
const QUOTA = new Set(['quota-low', 'rate-limited']);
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

/**
 * O que as ferramentas usam além da hospedagem: o estado dos PRs (mandar e abrir vencem o PR da
 * branch), o relógio das esperas e o log dos avisos de cota.
 */
export interface ToolsPort {
  readonly known: PullsPort;
  readonly clock: ClockProvider;
  readonly log: LogProvider;
}

/** A branch cujos checks uma espera olha: a pasta da conta, o repositório e a branch. */
interface Watching {
  readonly home: string;
  readonly repository: string;
  readonly branch: string;
}

/** O ritmo das olhadas: o passo da sequência, quantos checks rodavam e a próxima espera. */
interface Pace {
  readonly step: number;
  readonly running: number;
  readonly wait: number;
}

/** O próximo ritmo: um check que terminou volta ao começo da sequência; senão, ela anda. */
function paced(pace: Pace, checks: readonly Check[]): Pace {
  const running = checks.filter((check) => check.bucket === 'pending').length;
  const step = running < pace.running ? 0 : pace.step;
  return { step: step + 1, running, wait: LOOKS_MS[Math.min(step, LOOKS_MS.length - 1)] ?? 0 };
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
 * sem conta, nenhuma. Mandar e abrir vencem o PR da branch no estado dos PRs (o selo relê uma vez);
 * as esperas da mesma branch e conta dividem a leitura dos checks; sem cota na hospedagem, a
 * resposta diz o recurso e a hora, na hora, e o log fica com o aviso: nada se repete sozinho.
 */
export class PullToolsService {
  /** As leituras dos checks de cada branch e conta: quando começou cada uma e o que ela deu. */
  private readonly looks = new Map<
    string,
    { readonly at: number; readonly read: Promise<Result<readonly Check[], AppError>> }
  >();

  constructor(
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
    private readonly copies: CopiesPort,
    private readonly context: ToolsPort,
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
        description: `Espera os checks (o CI) do pull request da branch em que você trabalha terminarem e devolve cada um, com o log dos passos que falharam, para você corrigir, commitar e mandar de novo. Olha em 30 segundos, 1, 2 e 4 minutos e depois a cada 5 minutos enquanto nada muda (quando um check termina, volta aos 30 segundos), por até timeoutMinutes (30, sem ele). Sem cota no ${label}, responde na hora com os últimos checks e quando a cota volta.`,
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
    if (!remote.ok) return this.said(remote.error, `rename_branch de ${name}`);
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
    this.context.known.forget(repository, branch);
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
    this.context.known.forget(repository, head);
    if (!url.ok) return this.said(url.error, `open_pull_request de ${head}`);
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
    const now = this.context.clock.now();
    const start = now.ok ? Date.parse(now.value) : 0;
    return this.watched({ home, repository, branch: checkout.branch ?? '' }, start, minutes);
  }

  /** As olhadas nos checks, do começo da espera até eles terminarem ou o tempo acabar. */
  private async watched(at: Watching, start: number, minutes: number): Promise<string> {
    const limit = minutes * 60_000;
    let last: readonly Check[] = [];
    let pace: Pace = { step: 0, running: Number.POSITIVE_INFINITY, wait: 0 };
    for (let look = 1, elapsed = 0; ; look += 1) {
      const checks = await this.looked(at, start + elapsed);
      if (!checks.ok) return this.unchecked(checks.error, at.branch, last);
      last = checks.value;
      const ended = this.ending(at, last, look);
      if (ended !== null) return ended;
      if (elapsed >= limit) break;
      pace = paced(pace, last);
      const wait = Math.min(pace.wait, limit - elapsed);
      await this.host.pause(wait);
      elapsed += wait;
    }
    return `Os checks de ${at.branch} ainda rodam depois de ${String(minutes)} min:\n${describeChecks(last)}`;
  }

  /** O fim da espera nesta olhada: nenhum check depois das primeiras, ou todos terminados (`null`: segue). */
  private ending(at: Watching, checks: readonly Check[], look: number): Promise<string> | null {
    const { home, repository, branch } = at;
    if (checks.length === 0 && look >= QUIET_LOOKS)
      return Promise.resolve(
        `Nenhum check apareceu no pull request de ${branch} em ${repository}: o repositório pode não ter CI para ele.`,
      );
    const done = checks.length > 0 && checks.every((check) => check.bucket !== 'pending');
    return done ? this.reported(home, repository, branch, checks) : null;
  }

  /**
   * Os checks da branch, lidos agora (`at`) ou pela leitura de outra espera da mesma branch e conta
   * que está em andamento ou começou há menos de 25 s.
   */
  private looked(at: Watching, when: number): Promise<Result<readonly Check[], AppError>> {
    const { home, repository, branch } = at;
    const key = `${home}#${repository}#${branch}`;
    const shared = this.looks.get(key);
    if (shared !== undefined && when >= shared.at && when - shared.at < SHARED_MS)
      return shared.read;
    const read = this.host.checks(home, repository, branch);
    this.looks.set(key, { at: when, read });
    return read;
  }

  /** Os checks não vieram: sem cota, o recurso e a hora, com os últimos checks que vieram. */
  private unchecked(error: AppError, branch: string, last: readonly Check[]): string {
    const said = this.said(error, `wait_pull_request_checks de ${branch}`);
    if (!QUOTA.has(error.code) || last.length === 0) return said;
    return `${said}\nOs últimos checks de ${branch}:\n${describeChecks(last)}`;
  }

  /** A mensagem de um erro da hospedagem; o de cota fica também no log, com o que o pediu. */
  private said(error: AppError, what: string): string {
    if (QUOTA.has(error.code))
      this.context.log.write({
        level: 'warn',
        scope: 'chats',
        message: `${what}: ${error.message}`,
      });
    return error.message;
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
    if (!output.ok) return `O ${program} falhou: ${this.said(output.error, this.host.reader.tool)}`;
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
