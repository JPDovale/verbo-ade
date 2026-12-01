import type { ReactElement, ReactNode } from 'react';
import { Window, type WindowMoves } from '../../../design-system/patterns/window.pattern';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useWording } from '../hooks/use-wording.hook';
import { MetricsComponent } from './metrics.component';

export function MetricsWindowComponent({
  project,
  close,
  moves,
}: {
  readonly project: string;
  readonly close: ReactNode;
  readonly moves?: WindowMoves | undefined;
}): ReactElement {
  const { metrics } = useWording();
  const name = project.split(/[\\/]/).filter(Boolean).at(-1);
  return (
    <Window
      header={
        <>
          <Icon name="metrics" size="small" tone="faint" />
          <Text inline>{name === undefined ? metrics.title : metrics.of(name)}</Text>
          <Spacer />
          {close}
        </>
      }
      moves={moves}
    >
      <MetricsComponent project={project} />
    </Window>
  );
}
