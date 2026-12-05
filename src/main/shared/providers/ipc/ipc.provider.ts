import type { Operation } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { DataOf, Event } from '../../../../shared/kernel/events';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';

export interface Served {
  readonly channels: readonly string[];
}

/**
 * As operações que este processo não atende e repassa (ao servidor): a entrada e a saída são
 * conferidas contra o contrato aqui também, dos dois lados.
 */
export interface Relay {
  readonly operations: readonly Operation[];
  forward(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
}

/**
 * O transporte do IPC: registra cada handler no canal da sua operação, repassa o resto e empurra os
 * eventos às janelas.
 */
export abstract class IpcProvider {
  abstract serve(handlers: readonly Handler[], relay?: Relay): Result<Served, AppError>;
  /** Avisa as janelas de um evento deste processo (validado pelo schema dele); quantas receberam. */
  abstract publish<E extends Event>(event: E, data: DataOf<E>): Result<number, AppError>;
  /** Passa às janelas um evento que veio do servidor (a janela o confere contra o catálogo). */
  abstract forward(channel: string, data: unknown): Result<number, AppError>;
}
