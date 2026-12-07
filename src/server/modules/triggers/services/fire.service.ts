import { background } from '../../../../shared/kernel/background';
import type { Chat } from '../../../../shared/schemas/chat.schema';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import {
  isScheduled,
  type TriggerFile,
  type TriggerRun,
} from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { FilesRepository } from '../repositories/files.repository';
import type { CallService } from './call.service';
import type { LaunchService } from './launch.service';
import type { Turn } from './queue.service';

/**
 * O disparo: o horário do cron (ou o do clique, ou o da olhada na fila), se ele saiu atrasado, se a
 * pessoa o pediu e, num gatilho dos pull requests, a vez (o pull request e a conta que o revisa).
 */
export interface Firing {
  readonly scheduled: string;
  readonly late: boolean;
  readonly manual: boolean;
  readonly turn?: Turn | undefined;
}

/** O que acompanha toda chamada: o agente segue as instruções dele, sem ninguém do outro lado. */
const CLOSING =
  'Faça agora o seu trabalho, como as suas instruções dizem. Ninguém acompanha esta execução: não espere respostas e termine com um resumo do que fez.';

/** De onde veio a chamada de um gatilho de horário. */
function scheduleOrigin(file: TriggerFile, firing: Firing, at: string): string {
  const when = isScheduled(file) ? ` (${file.cron}, ${file.timezone})` : '';
  const origin = firing.manual
    ? `Disparo manual do gatilho "${file.name}"${when}, em ${at}.`
    : `Disparo do gatilho "${file.name}"${when}, horário ${firing.scheduled}.`;
  const late = firing.late
    ? ` A máquina estava desligada nesse horário: a execução começou atrasada, em ${at}.`
    : '';
  return `${origin}${late}`;
}

/**
 * De onde veio a chamada de um gatilho dos pull requests: o pull request, onde está o código dele e a
 * conta com que a revisão sai.
 */
function pullOrigin(file: TriggerFile, firing: Firing, turn: Turn): string {
  const how = firing.manual ? 'Disparo manual do' : 'Chamada do';
  const { pull, login } = turn;
  return [
    `${how} gatilho "${file.name}": o pull request da vez é o #${String(pull.number)} "${pull.title}" (${pull.url}), o mais antigo aberto no repositório.`,
    `Ele leva a branch ${pull.branch} para ${pull.base}. Esta cópia de trabalho está no commit ${pull.commit} dele, numa branch nova só desta execução.`,
    'Os pull requests são tratados um de cada vez, na ordem em que foram abertos. Se este ficar esperando uma pessoa, a fila segue para o seguinte, e esta conversa continua aberta: quando a pessoa escrever aqui, siga com ela. Um commit novo de outra pessoa chama uma revisão nova.',
    `A revisão (review_pull_request), o envio de commits para a branch dele (push_pull_request_branch) e o merge (merge_pull_request) saem com a conta ${login}.`,
  ].join('\n');
}

/** O que o agente recebe a cada disparo: de onde veio a chamada. O que fazer está nas instruções dele. */
function messageOf(file: TriggerFile, firing: Firing, at: string): string {
  const origin =
    firing.turn === undefined
      ? scheduleOrigin(file, firing, at)
      : pullOrigin(file, firing, firing.turn);
  return `${origin}\n\n${CLOSING}`;
}

/** O que a execução guarda do pull request. */
function pullOf(turn: Turn | undefined): Pick<TriggerRun, 'pull'> {
  if (turn === undefined) return {};
  const { number, title, url, commit } = turn.pull;
  return { pull: { number, title, url, commit } };
}

/**
 * O que o chat da execução sabe da revisão: o repositório, o número, o commit, a conta e a branch do
 * pull request (só fora de um fork, onde dá para mandar commits a ela).
 */
function reviewOf(turn: Turn | undefined): Chat['review'] {
  if (turn === undefined) return undefined;
  const { repository, login, pull } = turn;
  const branch = pull.fork ? {} : { branch: pull.branch };
  return { repository, number: pull.number, commit: pull.commit, login, ...branch };
}

/**
 * Dispara um gatilho (num horário do cron, na vez de um pull request, ou agora, pela pessoa): a
 * execução abre (o `LaunchService`: um chat novo do agente numa cópia de trabalho só dela, ou o motivo
 * de não abrir) e o agente recebe a chamada, sem esperar o turno (o `CallService`). Uma execução que
 * ainda roda não ganha outra por cima. Um gatilho dos pull requests só dispara com a vez dada (o
 * pull request e a conta que revisa, que a olhada na fila ou o disparo à mão acharam).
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
    if (!isScheduled(file.value) && firing.turn === undefined)
      return fail({ code: 'no-pull', message: 'Nenhum pull request aberto no repositório.' });
    const { turn, ...when } = firing;
    const run = { ...when, at: now.value, ...pullOf(turn) };
    const started = await this.launch.execute({
      project,
      slug,
      file: file.value,
      run,
      ref: turn?.pull.ref,
      review: reviewOf(turn),
    });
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
