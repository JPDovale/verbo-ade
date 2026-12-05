/**
 * Dispara uma tarefa sem esperar por ela (um turno que segue sozinho, um aviso): o que ela lançar ou
 * rejeitar vai para `failed`, em vez de virar uma rejeição solta. Ela começa na hora, antes de
 * `background` voltar (como uma chamada sem `await`); uma exceção síncrona dela também chega a `failed`.
 */
export function background(task: () => Promise<unknown>, failed: (error: unknown) => void): void {
  void started(task).catch((error: unknown) => {
    failed(error);
  });
}

/** Chama a tarefa; uma exceção síncrona vira uma promessa rejeitada. */
function started(task: () => Promise<unknown>): Promise<unknown> {
  try {
    return task();
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

/** Um laço de fundo: o passo, a espera depois de um passo que falhou, o fim e para onde vão os erros. */
export interface Cycle {
  /** Um passo; o próximo começa quando ele termina (a espera entre os passos é dele). */
  readonly step: () => Promise<unknown>;
  /** A pausa depois de um passo que lançou, para um erro que se repete não virar um laço quente. */
  readonly rest: () => Promise<unknown>;
  /** Abortado, o laço para depois do passo em curso. */
  readonly stop: AbortSignal;
  readonly failed: (error: unknown) => void;
}

/**
 * Roda o laço em segundo plano até `stop` abortar: um passo que lança vai para `failed`, descansa e o
 * laço segue (um erro num passo não mata o trabalho de fundo inteiro).
 */
export function cycle({ step, rest, stop, failed }: Cycle): void {
  background(async () => {
    while (!stop.aborted) {
      const crashed = await Promise.resolve()
        .then(step)
        .then(
          () => false,
          (error: unknown) => {
            failed(error);
            return true;
          },
        );
      if (crashed && !stop.aborted) await rest();
    }
  }, failed);
}
