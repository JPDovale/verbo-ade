import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useLibrary } from '../hooks/use-library.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';

export interface SectionProps {
  readonly agent: Agent;
  /** O projeto do agente (a raiz): os gatilhos são de um projeto. */
  readonly project: string;
  /** Abre o chat de uma execução. */
  readonly onOpen: (chat: string, project: string) => void;
}

/**
 * Os gatilhos de um agente do projeto, na janela dele: o que eles são, os que chamam o agente (cada
 * um com o liga/desliga da pessoa, disparar agora, editar e apagar) e criar um novo para ele.
 */
export function SectionComponent({ agent, project, onOpen }: SectionProps): ReactElement {
  const wording = useWording();
  const library = useLibrary(project);
  return (
    <Field title={wording.triggers}>
      <Text size="small" tone="muted">
        {wording.triggersHint}
      </Text>
      <ListComponent
        agents={[agent]}
        library={library}
        onOpen={onOpen}
        project={project}
        triggers={library.triggers.filter((trigger) => trigger.agent === agent.slug)}
      />
    </Field>
  );
}
