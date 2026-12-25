import type { HarnessDescriptor } from '../../../../shared/schemas/harness.schema';
import type { HarnessProvider } from '../../../shared/providers/harness/harness.provider';

/**
 * O registro dos harnesses de agentes que a montagem monta, cada um pelo id que o adapter dele
 * declara: todos cumprem o mesmo contrato, e o resto do app conhece cada um só pelo descritor. Quem
 * é cada um não importa aqui: um harness novo é mais um adapter na montagem e mais um lugar aqui.
 */
export class RuntimeService {
  private readonly harnesses: ReadonlyMap<string, HarnessProvider>;

  constructor(first: HarnessProvider, second: HarnessProvider) {
    this.harnesses = new Map([first, second].map((harness) => [harness.descriptor.id, harness]));
  }

  /**
   * O que cada harness declara agora (com os modelos que ele listou por último), na ordem da
   * montagem: o primeiro é o padrão de quem não escolhe.
   */
  get descriptors(): readonly HarnessDescriptor[] {
    return [...this.harnesses.values()].map((harness) => harness.descriptor);
  }

  /** O harness de um provedor; nenhum, quando a montagem não registrou um adapter com esse id. */
  execute(provider: string): HarnessProvider | undefined {
    return this.harnesses.get(provider);
  }
}
