import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** As portas TCP desta máquina: se uma está livre e quando uma aplicação começa a atendê-la. */
export abstract class PortsProvider {
  /**
   * Se ninguém escuta na porta, em nenhum endereço (IPv4 e IPv6): a porta é aberta e fechada na hora,
   * só para conferir.
   */
  abstract free(port: number): Promise<Result<boolean, AppError>>;
  /**
   * Espera a porta começar a responder no `localhost` (IPv4 ou IPv6): `true` quando responde, `false`
   * se `gone` terminar antes (a aplicação caiu, ou foi parada).
   */
  abstract ready(port: number, gone: Promise<unknown>): Promise<Result<boolean, AppError>>;
}
