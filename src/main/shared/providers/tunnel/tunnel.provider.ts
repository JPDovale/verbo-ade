import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  RemoteAddress,
  RemoteProbe,
  RemoteState,
} from '../../../../shared/schemas/remote.schema';

/** Por que o fio até uma máquina não ficou de pé, na última tentativa. */
export interface TunnelDiagnosis {
  /** O que faltou, com os nomes dos estados de uma máquina. */
  readonly state: Extract<
    RemoteState,
    'offline' | 'untrusted' | 'unauthorized' | 'missing' | 'stopped'
  >;
  /** O que o `ssh` disse (a última linha dele), para a pessoa. */
  readonly detail: string;
  /** O `ssh` disse que a chave da máquina mudou: nada é aceito pela interface. */
  readonly changed: boolean;
}

/** Se as chaves conferidas passaram a valer. */
export interface Trust {
  readonly trusted: boolean;
}

/**
 * O túnel até o servidor do Verbo de outra máquina: um `ssh` que roda lá um comando fixo, ligando o
 * stdio ao socket local do servidor de lá. Aqui fica o que os services enxergam dele: testar um
 * endereço, confiar nas chaves que a pessoa conferiu e por que o fio de uma máquina não ficou de pé.
 */
export abstract class TunnelProvider {
  /** Testa o endereço sem guardar nada: o servidor de lá respondeu, ou o que falta. */
  abstract probe(address: RemoteAddress): Promise<Result<RemoteProbe, AppError>>;
  /**
   * Lê de novo as chaves que a máquina apresenta e guarda só as que a pessoa conferiu (pelas
   * impressões digitais); `trusted: false` quando nenhuma bate, sem guardar nada.
   */
  abstract trust(
    address: RemoteAddress,
    fingerprints: readonly string[],
  ): Promise<Result<Trust, AppError>>;
  /** O diagnóstico da última tentativa de abrir o fio até o endereço (`null` sem falha a dizer). */
  abstract diagnosis(address: RemoteAddress): Result<TunnelDiagnosis | null, AppError>;
  /**
   * Quanto esperar (em ms) antes de tentar o fio de novo, dadas as falhas seguidas; `null` quando a
   * última falha não se resolve sozinha (a pessoa resolve e pede a reconexão).
   */
  abstract backoff(address: RemoteAddress, attempts: number): Result<number | null, AppError>;
}
