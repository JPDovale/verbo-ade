import type { Provider } from '../../../../shared/schemas/connection.schema';
import type { ClaudeCodeProvider } from '../../../shared/providers/claude-code/claude-code.provider';
import type { CodexProvider } from '../../../shared/providers/codex/codex.provider';

/** O provedor de agentes de uma conta. */
export class RuntimeService {
  constructor(
    private readonly claude: ClaudeCodeProvider,
    private readonly codex: CodexProvider,
  ) {}

  execute(provider: Provider): ClaudeCodeProvider | CodexProvider {
    return provider === 'codex' ? this.codex : this.claude;
  }
}
