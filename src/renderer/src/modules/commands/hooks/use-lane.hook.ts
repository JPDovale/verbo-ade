import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import type { CommandLane } from '../../../../../shared/schemas/command.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** A fila do projeto (`null`: não deu para ler), relida a cada `commands:changed` dele. */
function resourceOf(project: string): Resource<CommandLane | null> {
  return {
    load: () =>
      window.verbo.commands.state({ project }).then((state) => (state.ok ? state.value : null)),
    watch: [{ channel: commandsEvents.changed.channel, when: (data) => data.project === project }],
  };
}

/**
 * A fila de comandos de um projeto (a raiz dela) agora, relida quando o servidor avisa que ela andou:
 * o que roda e o que espera. `undefined` enquanto não veio (ou quando não deu para ler).
 */
export function useLane(project: string): CommandLane | undefined {
  const key = `commands/lane/${project}`;
  return useResources([key], () => resourceOf(project)).values.get(key) ?? undefined;
}
