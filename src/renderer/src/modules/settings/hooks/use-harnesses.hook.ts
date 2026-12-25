import { connectionsEvents } from '../../../../../shared/contracts/connections.contract';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

const KEY = 'connections/harnesses';

/** Nenhum harness: enquanto chegam, ou quando o servidor não responde. */
const NONE: readonly HarnessDescriptor[] = [];

/**
 * Os harnesses do servidor, lidos uma vez para todos: de novo quando a conexão volta, quando um
 * harness lista outros modelos e quando uma conta entra ou sai (a conta nova pode listar os dela).
 */
function resourceOf(): Resource<readonly HarnessDescriptor[]> {
  return {
    load: () =>
      window.verbo.connections
        .harnesses({})
        .then((result) => (result.ok ? result.value.harnesses : NONE)),
    watch: [
      { channel: connectionsEvents.harnesses.channel },
      { channel: connectionsEvents.changed.channel },
    ],
  };
}

/**
 * Os harnesses de agentes que o servidor tem, como cada adapter se declara (o id, o nome, os
 * modelos que ele lista, o esforço, as permissões e as ferramentas), na ordem do servidor: o
 * primeiro é o padrão.
 * Nenhum enquanto chegam (ou se o servidor não responde). Divididos no store dos recursos: quem os
 * mostra ao mesmo tempo (a janela de cada chat, a caixa de mensagem, as ferramentas) faz uma leitura
 * só, e quem chega depois já os recebe.
 */
export function useHarnesses(): readonly HarnessDescriptor[] {
  return useResources([KEY], resourceOf).values.get(KEY) ?? NONE;
}
