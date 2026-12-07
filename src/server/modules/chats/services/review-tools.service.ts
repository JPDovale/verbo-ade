import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type {
  CodeHostProvider,
  Merge,
  Review,
} from '../../../shared/providers/code-host/code-host.provider';
import type { PullToolsService } from './pull-tools.service';
import type { AccountsPort } from '../../code-host/public.port';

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

const mergeInput = z.object({
  method: z
    .enum(['merge', 'squash', 'rebase'])
    .describe('Como entra: merge (commit de merge), squash ou rebase.'),
});

/** A revisão que o chat faz: o pull request e a conta. */
type Reviewing = NonNullable<Chat['review']>;

/**
 * As ferramentas da hospedagem de um chat (as do `PullToolsService`) e, no chat que revisa um pull
 * request (aberto pelo gatilho da fila dos pull requests), as da revisão, com a conta que revisa
 * (o login que o gatilho escolheu entre os que revisam): `review_pull_request` publica a revisão do
 * commit revisado (o veredito, o texto e os comentários de linha) e `merge_pull_request` faz o merge,
 * só se a ponta do pull request ainda é esse commit. Sem a conta nesta máquina, nenhuma das duas.
 */
export class ReviewToolsService {
  constructor(
    private readonly pulls: PullToolsService,
    private readonly accounts: AccountsPort,
    private readonly host: CodeHostProvider,
  ) {}

  execute(chat: Chat): AppTool[] {
    const tools = this.pulls.execute(chat);
    if (chat.review === undefined) return tools;
    const all = this.accounts.all();
    if (!all.ok) return tools;
    const { login } = chat.review;
    const account = all.value.find((one) => one.login.toLowerCase() === login.toLowerCase());
    if (account === undefined) return tools;
    return [...tools, ...this.reviewing(chat.review, account.id)];
  }

  private reviewing(review: Reviewing, account: string): AppTool[] {
    const { label } = this.host.descriptor;
    const which = `do pull request #${String(review.number)} de ${review.repository}`;
    const as = `com a conta ${review.login} do ${label}`;
    return [
      {
        name: 'review_pull_request',
        description: `Publica a sua revisão ${which}, ${as}, no commit ${review.commit} que você revisou: o veredito (approve, request-changes ou comment), o texto e, se quiser, comentários em linhas do diff.`,
        input: reviewInput,
        start: (given) => {
          const parsed = reviewInput.safeParse(given);
          if (!parsed.success)
            return Promise.resolve('Diga o veredito (event) e o texto (body) da revisão.');
          const { event, body, comments = [] } = parsed.data;
          return this.published(review, account, { event, body, commit: review.commit, comments });
        },
      },
      {
        name: 'merge_pull_request',
        description: `Faz o merge ${which}, ${as}, só se a ponta dele ainda é o commit ${review.commit} que você revisou (um commit novo chega a você numa revisão nova). As regras do repositório (checks, aprovações) valem: se ele recusar, a resposta diz por quê.`,
        input: mergeInput,
        start: (given) => {
          const parsed = mergeInput.safeParse(given);
          if (!parsed.success)
            return Promise.resolve('Diga como o merge entra (method: merge, squash ou rebase).');
          return this.merged(review, account, {
            method: parsed.data.method,
            commit: review.commit,
          });
        },
      },
    ];
  }

  /** Publica a revisão: o link dela, ou por que não saiu. */
  private async published(review: Reviewing, account: string, content: Review): Promise<string> {
    const done = await this.done(account, (home) =>
      this.host.review(home, review.repository, review.number, content),
    );
    return done.ok
      ? `Revisão publicada no #${String(review.number)} como ${review.login}: ${done.value}`
      : done.error.message;
  }

  /** Faz o merge: o que a hospedagem disse, ou por que não entrou. */
  private async merged(review: Reviewing, account: string, merge: Merge): Promise<string> {
    const done = await this.done(account, (home) =>
      this.host.merge(home, review.repository, review.number, merge),
    );
    return done.ok
      ? `Merge do #${String(review.number)} feito (${merge.method}) como ${review.login}. ${done.value}`.trim()
      : done.error.message;
  }

  /** Roda o pedido na pasta da conta. */
  private async done(
    account: string,
    run: (home: string) => Promise<Result<string, AppError>>,
  ): Promise<Result<string, AppError>> {
    const home = this.accounts.home(account);
    if (!home.ok) return fail(home.error);
    return await run(home.value);
  }
}
