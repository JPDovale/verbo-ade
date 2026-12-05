import type { ReactElement, ReactNode } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useLane } from '../hooks/use-lane.hook';
import { useSettings } from '../hooks/use-settings.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';
import { SettingsComponent } from './settings.component';

export interface WindowProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Os botões de maximizar e fechar, no canto do cabeçalho. */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
}

/**
 * A fila de comandos de um projeto: a configuração (quantos rodam juntos e o que espera a vez) e, ao
 * vivo, os comandos dos agentes que rodam e os que esperam.
 */
export function WindowComponent({ project, close, moves }: WindowProps): ReactElement {
  const wording = useWording();
  const settings = useSettings(project);
  const lane = useLane(project);
  const name = project.split(/[\\/]/).filter(Boolean).at(-1);
  const { state } = settings;
  return (
    <Window
      header={
        <>
          <Icon name="queued" size="small" tone="faint" />
          <Text inline>{name === undefined ? wording.title : wording.of(name)}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <Text size="small" tone="muted">
        {wording.hint}
      </Text>
      {state.status === 'ready' && (
        <SettingsComponent key={project} onSave={settings.save} queue={state.queue} />
      )}
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.message}
        </Text>
      )}
      {lane !== undefined && (
        <Field title={wording.line(lane)}>
          <ListComponent lane={lane} />
        </Field>
      )}
    </Window>
  );
}
