import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Os prazos do servidor, em ms (`null`: sem prazo). */
export interface Limits {
  /** O máximo de um turno de agente: passou disso, ele é interrompido. */
  readonly turn: number | null;
  /** Quanto um pedido (permissão, perguntas) espera num turno sem pessoa olhando antes de ser recusado. */
  readonly unattendedAsk: number | null;
}

/** Os prazos que o servidor dá às esperas (configuráveis na montagem). */
export abstract class DeadlinesProvider {
  abstract limits(): Result<Limits, AppError>;
}
