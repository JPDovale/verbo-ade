import { useEffect, useRef } from 'react';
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
 * Além de a cada `remotes:changed`, os de uma máquina são relidos quando ela passa a estar entre as
 * conectadas (`connected`, como a última leitura das máquinas diz): a volta dela não depende de o
 * aviso chegar na ordem certa.
 */
export function useElsewhere(
  machines: readonly string[],
  connected: readonly string[] = [],
): (machine: string) => readonly Project[] | undefined {
  const { values, reload } = useResources(
    machines.map((machine) => `${PREFIX}${machine}`),
    resourceOf,
  );
  const now = connected.join('\n');
  const before = useRef(now);
  useEffect(() => {
    const known = before.current.split('\n');
    before.current = now;
    now
      .split('\n')
      .filter((machine) => machine !== '' && !known.includes(machine))
      .forEach((machine) => void reload(`${PREFIX}${machine}`));
  }, [now, reload]);
  return (machine) => values.get(`${PREFIX}${machine}`);
}
