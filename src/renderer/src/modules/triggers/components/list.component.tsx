import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger, TriggerFile } from '../../../../../shared/schemas/trigger.schema';
import type { Library } from '../hooks/use-library.hook';
import { useWording } from '../hooks/use-wording.hook';
import { EditorComponent } from './editor.component';
import { RowComponent } from './row.component';

export interface ListProps {
  readonly project: string;
  /** Os gatilhos a mostrar. */
  readonly triggers: readonly Trigger[];
  /** Os agentes que podem rodar um gatilho daqui (o formulário escolhe entre eles). */
  readonly agents: readonly Agent[];
  readonly library: Library;
  /** Abre o chat de uma execução. */
  readonly onOpen: (chat: string, project: string) => void;
  /** Mostra o mascote do agente de cada gatilho. */
  readonly faces?: boolean;
  /** Um novo já começa na fila dos pull requests. */
  readonly pulls?: boolean;
}

/** O erro de uma ação numa frase, ou nada. */
type Failure = string | null;

/**
 * Os gatilhos de um projeto numa lista, cada um que se edita no próprio lugar, e o botão de um novo
 * (que abre o formulário no fim da lista). O erro da última ação fica embaixo.
 */
export function ListComponent({
  project,
  triggers,
  agents,
  library,
  onOpen,
  faces = false,
  pulls = false,
}: ListProps): ReactElement {
  const wording = useWording();
  /** O gatilho em edição (`new`, um novo; `null`, nenhum). */
  const [editing, setEditing] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure>(null);
  const run = (action: Promise<{ message: string } | undefined>): void => {
    void action.then((error) => setFailure(error?.message ?? null));
  };
  const save = async (file: TriggerFile, slug?: string): Promise<string | null> => {
    const error = await library.save(project, file, slug);
    if (!error) setEditing(null);
    return error?.message ?? null;
  };
  return (
    <>
      {triggers.length === 0 && editing !== 'new' && (
        <Text size="small" tone="faint">
          {wording.noTriggers}
        </Text>
      )}
      {triggers.map((trigger) =>
        editing === trigger.slug ? (
          <EditorComponent
            agents={agents}
            key={trigger.slug}
            onCancel={() => setEditing(null)}
            onSave={(file) => save(file, trigger.slug)}
            trigger={trigger}
          />
        ) : (
          <RowComponent
            agent={faces ? agents.find((agent) => agent.slug === trigger.agent) : undefined}
            key={trigger.slug}
            onArm={(on) => run(library.arm(project, trigger.slug, on))}
            onEdit={() => setEditing(trigger.slug)}
            onFire={() => run(library.fire(project, trigger.slug))}
            onOpen={(chat) => onOpen(chat, project)}
            onRemove={() => run(library.remove(project, trigger.slug))}
            trigger={trigger}
          />
        ),
      )}
      {editing === 'new' ? (
        <EditorComponent
          agents={agents}
          onCancel={() => setEditing(null)}
          onSave={(file) => save(file)}
          pulls={pulls}
        />
      ) : (
        agents.length > 0 && (
          <Row>
            <Button icon="add" onPress={() => setEditing('new')}>
              {wording.newTrigger}
            </Button>
          </Row>
        )
      )}
      {failure !== null && (
        <Text size="small" tone="danger">
          {failure}
        </Text>
      )}
    </>
  );
}
