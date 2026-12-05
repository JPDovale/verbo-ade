import { useEffect, useState } from 'react';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';

/**
 * Os harnesses de agentes que o servidor tem, como cada adapter se declara (o id, o nome, os
 * modelos, o esforço, as permissões e as ferramentas), na ordem do servidor: o primeiro é o padrão.
 * Nenhum enquanto chegam (ou se o servidor não responde).
 */
export function useHarnesses(): readonly HarnessDescriptor[] {
  const [harnesses, setHarnesses] = useState<readonly HarnessDescriptor[]>([]);
  useEffect(() => {
    let live = true;
    void window.verbo.connections.harnesses({}).then((result) => {
      if (live && result.ok) setHarnesses(result.value.harnesses);
    });
    return () => {
      live = false;
    };
  }, []);
  return harnesses;
}
