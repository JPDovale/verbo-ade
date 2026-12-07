import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { TriggerFile, TriggerRun } from '../../../../shared/schemas/trigger.schema';
import type { StateRepository } from '../repositories/state.repository';
import type { RunsService } from './runs.service';
import type { CreatePort } from '../../chats/public.port';
import type { AssignPort } from '../../sandboxes/public.port';

/**
 * O começo de uma execução: o gatilho, o arquivo dele e o disparo (o horário, quando começou e o
 * pull request, se ele revisa um). Com `ref` (a referência do origin com o código do pull request),
 * a cópia de trabalho sai do commit dela; com `review`, o chat sabe o pull request que revisa e a
 * conta com que publica a revisão.
 */
interface Start {
  readonly project: string;
  readonly slug: string;
  readonly file: TriggerFile;
  readonly run: Omit<TriggerRun, 'chat' | 'error'>;
  readonly ref?: string | undefined;
  readonly review?: Chat['review'];
}

/** O nome da cópia de trabalho: o do gatilho, mais o número do pull request quando há um. */
function nameOf(file: TriggerFile, run: Start['run']): string {
  return run.pull === undefined ? file.name : `${file.name} ${String(run.pull.number)}`;
}

/** Uma execução que começou: o chat dela existe. */
type Launched = TriggerRun & { readonly chat: string };

/**
 * Abre a execução de um disparo: o agente do gatilho ganha um chat novo no projeto, com o contexto
 * limpo, numa cópia de trabalho só desta execução (uma branch nova, saída da base, ou do código do
 * pull request que ela revisa). Uma execução que ainda roda não ganha outra por cima. Cada disparo,
 * começado ou não, fica nas execuções do gatilho nesta máquina (o que não começou, com o motivo).
 */
export class LaunchService {
  constructor(
    private readonly runs: RunsService,
    private readonly assign: AssignPort,
    private readonly create: CreatePort,
    private readonly state: StateRepository,
  ) {}

  async execute({
    project,
    slug,
    file,
    run,
    ref,
    review,
  }: Start): Promise<Result<Launched, AppError>> {
    const refuse = (error: string) => this.refused(project, slug, { ...run, chat: null, error });
    const previous = this.runs.execute(project, slug);
    if (!previous.ok) return previous;
    if (previous.value.running) return refuse('A execução anterior ainda está rodando.');
    const name = nameOf(file, run);
    const copy = await this.assign.execute(project, name, 'synchronized', { ref });
    if (!copy.ok) return refuse(`A cópia de trabalho não foi criada: ${copy.error.message}`);
    const chat = await this.create.execute({
      subject: { kind: 'agent', slug: file.agent },
      project,
      worktree: copy.value,
      ...(review === undefined ? {} : { review }),
    });
    if (!chat.ok) return refuse(chat.error.message);
    const started = { ...run, chat: chat.value.id };
    const recorded = this.state.record(project, slug, started);
    return recorded.ok ? ok(started) : recorded;
  }

  /** O disparo que não começou fica nas execuções, com o motivo. */
  private refused(project: string, slug: string, run: TriggerRun): Result<never, AppError> {
    const recorded = this.state.record(project, slug, run);
    if (!recorded.ok) return recorded;
    return fail({ code: 'not-fired', message: run.error ?? 'O gatilho não disparou.' });
  }
}
