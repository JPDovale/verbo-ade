import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { isScheduled } from '../../../../../shared/schemas/trigger.schema';
import { useLibrary } from '../hooks/use-library.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';

export interface PullsProps {
  /** O projeto (a raiz): a fila é a dos pull requests do repositório dele. */
  readonly project: string;
  /** Os agentes do projeto que podem revisar. */
  readonly agents: readonly Agent[];
  /** Abre o chat de uma execução. */
  readonly onOpen: (chat: string, project: string) => void;
}

/**
 * A revisão dos pull requests do projeto, nas configurações dele: os gatilhos da fila dos pull
 * requests (o agente de cada um revisa o da vez, um de cada vez, do mais antigo para o mais novo),
 * cada um com o liga/desliga da pessoa, disparar agora, editar e apagar, e criar um novo, já na fila.
 * São os mesmos gatilhos da página das automações.
 */
export function PullsComponent({ project, agents, onOpen }: PullsProps): ReactElement {
  const wording = useWording();
  const library = useLibrary(project);
  return (
    <Field title={wording.pullsTitle}>
      <Text size="small" tone="muted">
        {wording.pullsHint}
      </Text>
      <ListComponent
        agents={agents}
        faces
        library={library}
        onOpen={onOpen}
        project={project}
        pulls
        triggers={library.triggers.filter((trigger) => !isScheduled(trigger))}
      />
    </Field>
  );
}
