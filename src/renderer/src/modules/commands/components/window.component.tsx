import type { ReactElement, ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Grid } from '../../../design-system/primitives/grid.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Stat } from '../../../design-system/primitives/stat.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { CommandLane } from '../../../../../shared/schemas/command.schema';
import { useLane } from '../hooks/use-lane.hook';
import { useSettings } from '../hooks/use-settings.hook';
import { useWording } from '../hooks/use-wording.hook';
import { SettingsComponent } from './settings.component';

export interface WindowProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Os botões de maximizar e fechar, no canto do cabeçalho. */
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
}

/**
 * O que roda e o que espera agora: os dois números em cima e cada comando num cartão, na ordem da
 * vez (o comando e a pasta cortados, inteiros ao passar o mouse; da pasta, o fim à vista).
 */
function Now({ lane }: { readonly lane: CommandLane }): ReactElement {
  const wording = useWording();
  const each = [
    ...lane.running.map((command) => ({ command, running: true })),
    ...lane.waiting.map((command) => ({ command, running: false })),
  ];
  return (
    <Stack align="stretch" gap="small">
      <Grid>
        <Stat
          accent={lane.running.length > 0}
          label={wording.running}
          value={String(lane.running.length)}
        />
        <Stat label={wording.waiting} value={String(lane.waiting.length)} />
      </Grid>
      {each.map(({ command, running }) => (
        <ItemCard
          detail={
            <Text inline size="small" tail tone="faint" whole>
              {command.cwd}
            </Text>
          }
          key={command.id}
          leading={<IconTile accent={running} name={running ? 'test' : 'queued'} />}
          title={
            <Text inline mono size="small" whole>
              {command.command}
            </Text>
          }
        />
      ))}
    </Stack>
  );
}

/**
 * A fila de comandos de um projeto: em cima, ao vivo, quantos rodam e quantos esperam e cada
 * comando; embaixo, a configuração (quantos rodam juntos e o que espera a vez).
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
          <Text inline whole>
            {name === undefined ? wording.title : wording.of(name)}
          </Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      {lane !== undefined && <Now lane={lane} />}
      {state.status === 'ready' && (
        <SettingsComponent key={project} onSave={settings.save} queue={state.queue} />
      )}
      {state.status === 'failed' && (
        <Text size="small" tone="danger">
          {state.message}
        </Text>
      )}
    </Window>
  );
}
