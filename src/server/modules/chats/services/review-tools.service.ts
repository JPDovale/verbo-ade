import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type {
  CodeHostProvider,
  Merge,
  Review,
} from '../../../shared/providers/code-host/code-host.provider';
import type { LogProvider } from '../../../shared/providers/log/log.provider';
import type { AdvanceService } from './advance.service';
import type { PullToolsService } from './pull-tools.service';
import type { AccountsPort, PullsPort } from '../../code-host/public.port';

const reviewInput = z.object({
  event: z
    .enum(['approve', 'request-changes', 'comment'])
    .describe(
      'O veredito: approve (aprova), request-changes (pede mudanças) ou comment (só comenta).',
    ),
  body: z.string().min(1).describe('O texto da revisão, em Markdown.'),
  comments: z
    .array(
      z.object({
        path: z.string().min(1).describe('O arquivo, como no diff (ex.: src/app.ts).'),
        line: z.number().int().min(1).describe('A linha do arquivo novo, que está no diff.'),
        body: z.string().min(1).describe('O comentário dessa linha.'),
      }),
    )
    .optional()
    .describe('Comentários em linhas do diff (opcional).'),
});

const pushInput = z.object({});

const mergeInput = z.object({
  method: z
    .enum(['merge', 'squash', 'rebase'])
    .describe('Como entra: merge (commit de merge), squash ou rebase.'),
});

/** Os erros de cota da hospedagem: a resposta diz o recurso e a hora, e o log fica com o aviso. */
const QUOTA = new Set(['quota-low', 'rate-limited']);

/**
 * O que as ferramentas da revisão usam além da hospedagem: o commit revisado que anda (o
 * `AdvanceService`), o estado dos PRs (mandar, revisar e o merge vencem o PR da branch) e o log dos
 * avisos de cota.
 */
export interface ReviewPort {
  readonly advance: AdvanceService;
  readonly known: PullsPort;
  readonly log: LogProvider;
}

/** A revisão que o chat faz: o pull request e a conta. */
type Reviewing = NonNullable<Chat['review']>;

/**
 * O que as ferramentas de uma revisão dividem: o chat, a conta e o commit revisado, que anda quando o
 * agente manda commits seus para a branch do pull request.
 */
interface Session {
  readonly chat: string;
  readonly account: string;
  readonly review: Reviewing;
  commit: string;
}

/**
 * As ferramentas da hospedagem de um chat (as do `PullToolsService`) e, no chat que revisa um pull
 * request (aberto pelo gatilho da fila dos pull requests), as da revisão, com a conta que revisa
 * (o login que o gatilho escolheu entre os que revisam): `review_pull_request` publica a revisão do
 * commit revisado (o veredito, o texto e os comentários de linha), `merge_pull_request` faz o merge,
 * só se a ponta do pull request ainda é esse commit, e `push_pull_request_branch` (com a branch do
 * pull request no mesmo repositório) manda os commits da cópia para ela, sem forçar (depois de
 * resolver um conflito com a base ou de corrigir um check): a ponta nova passa a ser o commit
 * revisado (o `AdvanceService`), e o merge vale para ela. Sem a conta nesta máquina, nenhuma delas.
 * Mandar, revisar e fazer o merge vencem o PR da branch no estado dos PRs (o selo relê uma vez); sem
 * cota na hospedagem, a resposta diz o recurso e a hora, o log fica com o aviso, nada se repete
 * sozinho e a conversa segue aberta para chamar de novo.
 */
export class ReviewToolsService {
  constructor(
    private readonly pulls: PullToolsService,
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
    private readonly context: ReviewPort,
  ) {}

  execute(chat: Chat): AppTool[] {
    const tools = this.pulls.execute(chat);
    if (chat.review === undefined) return tools;
    const all = this.accounts.all();
    if (!all.ok) return tools;
    const { login } = chat.review;
    const account = all.value.find((one) => one.login.toLowerCase() === login.toLowerCase());
    if (account === undefined) return tools;
    const session = {
      chat: chat.id,
      account: account.id,
      review: chat.review,
      commit: chat.review.commit,
    };
    const folder = chat.worktree?.path ?? chat.project;
    const pushing = folder === undefined ? [] : this.pushing(session, folder);
    return [...tools, ...this.reviewing(session), ...pushing];
  }

  /** A ferramenta que manda os commits da cópia para a branch do pull request (fora de um fork). */
  private pushing(session: Session, folder: string): AppTool[] {
    const { review } = session;
    const { branch } = review;
    if (branch === undefined) return [];
    const { label } = this.host.descriptor;
    const which = `do pull request #${String(review.number)} de ${review.repository}`;
    return [
      {
        name: 'push_pull_request_branch',
        description: `Manda os commits desta cópia (o HEAD) para a branch ${branch} ${which}, com a conta ${review.login} do ${label}, sem forçar: só vai se o HEAD contém a ponta dela, como depois de trazer a base com merge e resolver os conflitos, ou de corrigir um check. O commit novo passa a ser o revisado: o merge_pull_request vale para ele.`,
        input: pushInput,
        start: () => this.pushed(session, folder, branch),
      },
    ];
  }

  private reviewing(session: Session): AppTool[] {
    const { review } = session;
    const { label } = this.host.descriptor;
    const which = `do pull request #${String(review.number)} de ${review.repository}`;
    const as = `com a conta ${review.login} do ${label}`;
    return [
      {
        name: 'review_pull_request',
        description: `Publica a sua revisão ${which}, ${as}, no commit revisado (a ponta dele que você leu, ou a que você mesmo mandou): o veredito (approve, request-changes ou comment), o texto e, se quiser, comentários em linhas do diff.`,
        input: reviewInput,
        start: (given) => {
          const parsed = reviewInput.safeParse(given);
          if (!parsed.success)
            return Promise.resolve('Diga o veredito (event) e o texto (body) da revisão.');
          const { event, body, comments = [] } = parsed.data;
          return this.published(session, { event, body, commit: session.commit, comments });
        },
      },
      {
        name: 'merge_pull_request',
        description: `Faz o merge ${which}, ${as}, só se a ponta dele ainda é o commit revisado (a que você leu, ou a que você mesmo mandou com push_pull_request_branch); um commit de outra pessoa barra o merge. Um rascunho sai do rascunho antes. As regras do repositório (checks, aprovações) valem: se ele recusar, a resposta diz por quê.`,
        input: mergeInput,
        start: (given) => {
          const parsed = mergeInput.safeParse(given);
          if (!parsed.success)
            return Promise.resolve('Diga como o merge entra (method: merge, squash ou rebase).');
          return this.merged(session, { method: parsed.data.method, commit: session.commit });
        },
      },
    ];
  }

  /** Manda os commits e anda o commit revisado: o que a hospedagem disse, ou por que não foi. */
  private async pushed(session: Session, folder: string, branch: string): Promise<string> {
    const { review } = session;
    const done = await this.done(session, 'push_pull_request_branch', (home) =>
      this.host.push(home, folder, { repository: review.repository, branch }),
    );
    if (!done.ok) return done.error.message;
    const advanced = await this.context.advance.execute(session.chat, folder);
    if (!advanced.ok)
      return `${done.value}\nO commit revisado não andou: ${advanced.error.message}`;
    session.commit = advanced.value;
    const number = String(review.number);
    return `Commits mandados para ${branch} (#${number}) como ${review.login}: a ponta agora é ${advanced.value}. ${done.value}`.trim();
  }

  /** Publica a revisão: o link dela, ou por que não saiu. */
  private async published(session: Session, content: Review): Promise<string> {
    const { review } = session;
    const done = await this.done(session, 'review_pull_request', (home) =>
      this.host.review(home, review.repository, review.number, content),
    );
    return done.ok
      ? `Revisão publicada no #${String(review.number)} como ${review.login}: ${done.value}`
      : done.error.message;
  }

  /** Faz o merge: o que a hospedagem disse, ou por que não entrou. */
  private async merged(session: Session, merge: Merge): Promise<string> {
    const { review } = session;
    const done = await this.done(session, 'merge_pull_request', (home) =>
      this.host.merge(home, review.repository, review.number, merge),
    );
    return done.ok
      ? `Merge do #${String(review.number)} feito (${merge.method}) como ${review.login}. ${done.value}`.trim()
      : done.error.message;
  }

  /**
   * Roda o pedido na pasta da conta: feito, vence o PR da branch no estado dos PRs; sem cota, o aviso
   * vai ao log (a resposta já diz o recurso e a hora).
   */
  private async done(
    session: Session,
    what: string,
    run: (home: string) => Promise<Result<string, AppError>>,
  ): Promise<Result<string, AppError>> {
    const home = this.accounts.home(session.account);
    if (!home.ok) return fail(home.error);
    const done = await run(home.value);
    const { repository, branch, number } = session.review;
    if (done.ok && branch !== undefined) this.context.known.forget(repository, branch);
    if (!done.ok && QUOTA.has(done.error.code))
      this.context.log.write({
        level: 'warn',
        scope: 'chats',
        message: `${what} do #${String(number)} de ${repository}: ${done.error.message}`,
      });
    return done;
  }
}
