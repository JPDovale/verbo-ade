import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TriggerFile, TriggerRun } from '../../../../shared/schemas/trigger.schema';
import type { CreateService } from '../../chats/services/create.service';
import type { AssignService } from '../../sandboxes/services/assign.service';
import type { StateRepository } from '../repositories/state.repository';
import type { RunsService } from './runs.service';

/** O começo de uma execução: o gatilho, o arquivo dele e o disparo (o horário e quando começou). */
interface Start {
  readonly project: string;
  readonly slug: string;
  readonly file: TriggerFile;
  readonly run: Omit<TriggerRun, 'chat' | 'error'>;
}

/** Uma execução que começou: o chat dela existe. */
type Launched = TriggerRun & { readonly chat: string };

/**
 * Abre a execução de um disparo: o agente do gatilho ganha um chat novo no projeto, com o contexto
 * limpo, numa cópia de trabalho só desta execução (uma branch nova, saída da base). Uma execução que
 * ainda roda não ganha outra por cima. Cada disparo, começado ou não, fica nas execuções do gatilho
 * nesta máquina (o que não começou, com o motivo).
 */
export class LaunchService {
  constructor(
    private readonly runs: RunsService,
    private readonly assign: AssignService,
    private readonly create: CreateService,
    private readonly state: StateRepository,
  ) {}

  async execute({ project, slug, file, run }: Start): Promise<Result<Launched, AppError>> {
    const refuse = (error: string) => this.refused(project, slug, { ...run, chat: null, error });
    const previous = this.runs.execute(project, slug);
    if (!previous.ok) return previous;
    if (previous.value.running) return refuse('A execução anterior ainda está rodando.');
    const copy = await this.assign.execute(project, file.name, 'synchronized');
    if (!copy.ok) return refuse(`A cópia de trabalho não foi criada: ${copy.error.message}`);
    const chat = await this.create.execute({
      subject: { kind: 'agent', slug: file.agent },
      project,
      worktree: copy.value,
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
