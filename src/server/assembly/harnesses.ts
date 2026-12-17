import { query } from '@anthropic-ai/claude-agent-sdk';
import { Codex } from '@openai/codex-sdk';
import { inheritedEnv } from '../shared/config/env';
import { AgentSdkAdapter } from '../shared/providers/harness/adapters/agent-sdk.adapter';
import { OpenaiSdkAdapter } from '../shared/providers/harness/adapters/openai-sdk.adapter';
import type { HarnessProvider } from '../shared/providers/harness/harness.provider';
import { HttpAdapter as McpHttpAdapter } from '../shared/providers/mcp-host/adapters/http.adapter';
import { ChildProcessAdapter } from '../shared/providers/processes/adapters/child-process.adapter';

/** O sistema em que o servidor roda: os adapters dos harnesses acham por ele o binário nativo. */
function hostSystem() {
  return {
    platform: process.platform,
    arch: process.arch,
    executable: process.platform === 'win32' ? '.exe' : '',
  };
}

/**
 * Os harnesses de agentes, cada um pelo adapter dele (o primeiro é o padrão de quem não escolhe). As
 * ferramentas do app chegam ao Codex por um servidor MCP do Verbo, nesta máquina. `longWait` (ms) é
 * quanto uma ferramenta do app ou a vez na fila de comandos pode segurar um turno. `remote`: a
 * interface atendida é de outra máquina, e o login do Codex é por dispositivo.
 */
export function harnesses(
  longWait: number,
  remote: boolean,
): readonly [HarnessProvider, HarnessProvider] {
  const runner = new ChildProcessAdapter();
  const host = new McpHttpAdapter();
  const system = hostSystem();
  return [
    new AgentSdkAdapter({ baseEnv: inheritedEnv(), runner, query, system, longWait }),
    new OpenaiSdkAdapter({
      baseEnv: inheritedEnv(),
      runner,
      system,
      expose: (tools) => host.expose(tools),
      codex: (options) => new Codex(options),
      longWait,
      remote,
    }),
  ];
}
