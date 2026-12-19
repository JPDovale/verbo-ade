/**
 * O que o servidor sabe da GPU da máquina: nada ainda (`unknown`), a primeira leitura em andamento
 * (`checking`), que ela tem (`present`) ou que não tem (`absent`, até o servidor reiniciar).
 */
export type GpuState = 'unknown' | 'checking' | 'present' | 'absent';

/**
 * O que se sabe da GPU da máquina, só na memória: a primeira leitura de uso decide, e a ausência fica
 * lembrada para a ferramenta da GPU não rodar de novo a cada amostra.
 */
export class GpuRepository {
  private state: GpuState = 'unknown';

  read(): GpuState {
    return this.state;
  }

  /** Troca o que se sabe pelo dado. */
  write(state: GpuState): void {
    this.state = state;
  }
}
