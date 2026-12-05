import type { Provider } from '../../../../shared/schemas/connection.schema';
import type { HarnessProvider } from '../../../shared/providers/harness/harness.provider';

/** O harness de agentes de uma conta, pelo provedor dela: todos cumprem o mesmo contrato. */
export class RuntimeService {
  private readonly harnesses: Readonly<Record<Provider, HarnessProvider>>;

  constructor(claude: HarnessProvider, codex: HarnessProvider) {
    this.harnesses = { 'claude-code': claude, codex };
  }

  execute(provider: Provider): HarnessProvider {
    return this.harnesses[provider];
  }
}
