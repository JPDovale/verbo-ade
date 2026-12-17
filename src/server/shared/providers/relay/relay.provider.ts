import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * A ponte de um cliente de fora até o servidor desta máquina: a entrada e a saída de um processo (o
 * `pipe`, que o `ssh` de outra máquina roda aqui) ligadas ao socket local, byte a byte. O servidor
 * continua atendendo só no socket, que só o dono abre: quem chega pela ponte já entrou na máquina
 * como ele.
 */
export abstract class RelayProvider {
  /**
   * O código com que o `pipe` sai quando ninguém atende no socket (o `EX_UNAVAILABLE` do sysexits):
   * o servidor está instalado nesta máquina, mas parado. Quem chamou distingue disso o comando que
   * nem existe (127, do shell).
   */
  static readonly UNAVAILABLE_EXIT_CODE = 69;

  /**
   * O código com que o `pipe` sai quando o que está no caminho do socket não é um socket deste
   * usuário (o `EX_NOPERM` do sysexits): ele não se liga a um servidor que outro usuário da máquina
   * pôs ali. Não é o de "parado": quem chamou não tenta de novo sozinho.
   */
  static readonly UNTRUSTED_EXIT_CODE = 77;

  /**
   * Liga a entrada e a saída ao socket local até um dos lados fechar, e só volta depois de a saída
   * levar tudo o que o servidor mandou. `unavailable` quando ninguém atende no socket, e
   * `untrusted-socket` quando o que está no caminho não é um socket do próprio usuário (nada é
   * ligado nem escrito na saída).
   */
  abstract bridge(local: string): Promise<Result<boolean, AppError>>;
}
