import type { TranscriptsRepository } from './repositories/transcripts.repository';
import type { TurnsRepository } from './repositories/turns.repository';
import type { CreateService } from './services/create.service';
import type { SendService } from './services/send.service';
import type { TaskService } from './services/task.service';

/** Os turnos em andamento, só para ler: o que os chats fazem agora e se um chat tem turno rodando. */
export type TurnsPort = Pick<TurnsRepository, 'activity' | 'isRunning'>;

/** Criar um chat. */
export type CreatePort = Pick<CreateService, 'execute'>;

/** Mandar uma mensagem a um chat. */
export type SendPort = Pick<SendService, 'execute'>;

/** As tarefas das execuções dos chats (o que o turno de um gatilho leva ao mandar). */
export type TaskPort = TaskService;

/** Ler um chat (o que a fila dos pull requests sabe do commit que a conversa de uma revisão já tem). */
export type ReadPort = Pick<TranscriptsRepository, 'read'>;
