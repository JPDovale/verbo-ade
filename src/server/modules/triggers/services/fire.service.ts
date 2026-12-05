import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TriggerFile, TriggerRun } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { FilesRepository } from '../repositories/files.repository';
import type { CallService } from './call.service';
import type { LaunchService } from './launch.service';

/** O disparo: o horário do cron (ou o do clique), se ele saiu atrasado e se a pessoa o pediu. */
interface Firing {
  readonly scheduled: string;
  readonly late: boolean;
  readonly manual: boolean;
}

/** O que o agente recebe a cada disparo: de onde veio a chamada. O que fazer está nas instruções dele. */
function messageOf(file: TriggerFile, firing: Firing, at: string): string {
  const origin = firing.manual
    ? `Disparo manual do gatilho "${file.name}" (${file.cron}, ${file.timezone}), em ${at}.`
    : `Disparo do gatilho "${file.name}" (${file.cron}, ${file.timezone}), horário ${firing.scheduled}.`;
  const late = firing.late
    ? ` A máquina estava desligada nesse horário: a execução começou atrasada, em ${at}.`
    : '';
  return `${origin}${late}\n\nFaça agora o seu trabalho, como as suas instruções dizem. Ninguém acompanha esta execução: não espere respostas e termine com um resumo do que fez.`;
}

/**
 * Dispara um gatilho (num horário do cron, ou agora, pela pessoa): a execução abre (o
 * `LaunchService`: um chat novo do agente numa cópia de trabalho só dela, ou o motivo de não abrir)
 * e o agente recebe a chamada, sem esperar o turno (o `CallService`). Uma execução que ainda roda não
 * ganha outra por cima: o horário é pulado.
 */
export class FireService {
  constructor(
    private readonly files: FilesRepository,
    private readonly clock: ClockProvider,
    private readonly launch: LaunchService,
    private readonly call: CallService,
  ) {}

  async execute(
    project: string,
    slug: string,
    scheduled?: Firing,
  ): Promise<Result<TriggerRun, AppError>> {
    const file = this.files.read(project, slug);
    if (!file.ok) return file;
    const now = this.clock.now();
    if (!now.ok) return now;
    // Sem horário do cron, é a pessoa disparando agora.
    const firing = scheduled ?? { scheduled: now.value, late: false, manual: true };
    const run = { ...firing, at: now.value };
    const started = await this.launch.execute({ project, slug, file: file.value, run });
    if (!started.ok) return started;
    const text = messageOf(file.value, firing, now.value);
    const chat = started.value.chat;
    background(
      () => this.call.execute(project, slug, chat, text),
      () => {
        // O CallService não rejeita: uma exceção vira o erro da chamada, no estado do gatilho.
      },
    );
    return started;
  }
}
