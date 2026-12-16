import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

/** A chave do recurso dos projetos abertos numa máquina (pelo id dela). */
const PREFIX = 'remotes/projects:';

/**
 * Os projetos abertos numa máquina, relidos a cada `remotes:changed`: uma leitura que falha (a
 * máquina sem conexão) deixa a anterior, e nenhum antes da primeira.
 */
function resourceOf(key: string): Resource<readonly Project[]> {
  return {
    load: (current) =>
      window.verbo.remotes
        .projects({ machine: key.slice(PREFIX.length) })
        .then((read) => (read.ok ? read.value.projects : (current ?? []))),
    watch: [{ channel: remotesEvents.changed.channel }],
  };
}

/**
 * Os projetos abertos nas máquinas dadas (as que não estão em foco), para a faixa de contextos mostrar
 * os de cada uma sem trocar o foco: por máquina, `undefined` enquanto a primeira leitura não chega.
 */
export function useElsewhere(
  machines: readonly string[],
): (machine: string) => readonly Project[] | undefined {
  const { values } = useResources(
    machines.map((machine) => `${PREFIX}${machine}`),
    resourceOf,
  );
  return (machine) => values.get(`${PREFIX}${machine}`);
}
