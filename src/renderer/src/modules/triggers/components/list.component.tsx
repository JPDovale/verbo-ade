import { useState, type ReactElement } from 'react';
import { AddCard } from '../../../design-system/primitives/add-card.primitive';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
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
  /** Mostra o rosto do agente de cada gatilho. */
  readonly faces?: boolean;
  /** Ao lado do novo gatilho, o de uma revisão de pull requests (na página das automações). */
  readonly reviews?: boolean;
}

/** Os cartões de um novo: um gatilho e, nas automações, ao lado, uma revisão de pull requests. */
function Adders({
  reviews,
  onAdd,
}: {
  readonly reviews: boolean;
  readonly onAdd: (kind: 'new' | 'pulls') => void;
}): ReactElement {
  const wording = useWording();
  const fresh = <AddCard label={wording.newTrigger} onPress={() => onAdd('new')} />;
  if (!reviews) return fresh;
  return (
    <Grid>
      {fresh}
      <AddCard label={wording.pullsTitle} onPress={() => onAdd('pulls')} />
    </Grid>
  );
}

/** O erro de uma ação numa frase, ou nada. */
type Failure = string | null;

/**
 * Os gatilhos de um projeto em cartões, cada um que se edita no próprio lugar, e o cartão de um novo
 * (que abre o formulário no fim da lista; nas automações, também o de uma revisão de pull requests).
 * O erro da última ação fica embaixo.
 */
export function ListComponent({
  project,
  triggers,
  agents,
  library,
  onOpen,
  faces = false,
  reviews = false,
}: ListProps): ReactElement {
  /** O gatilho em edição (`new`, um novo; `pulls`, uma revisão nova; `null`, nenhum). */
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
  const adding = editing === 'new' || editing === 'pulls';
  return (
    <Stack align="stretch" gap="small">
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
            onArm={(on, scope) => run(library.arm(project, trigger.slug, on, scope))}
            onEdit={() => setEditing(trigger.slug)}
            onFire={() => run(library.fire(project, trigger.slug))}
            onOpen={(chat) => onOpen(chat, project)}
            onRemove={() => run(library.remove(project, trigger.slug))}
            trigger={trigger}
          />
        ),
      )}
      {adding && (
        <EditorComponent
          agents={agents}
          onCancel={() => setEditing(null)}
          onSave={(file) => save(file)}
          pulls={editing === 'pulls'}
        />
      )}
      {!adding && agents.length > 0 && <Adders onAdd={setEditing} reviews={reviews} />}
      {failure !== null && (
        <Text size="small" tone="danger">
          {failure}
        </Text>
      )}
    </Stack>
  );
}
