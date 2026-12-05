import type { ReactElement } from 'react';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { NavItem } from '../../../design-system/primitives/nav-item.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { CountComponent } from '../../projects/components/count.component';
import { useLane } from '../hooks/use-lane.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';

export interface LaneProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Abre a fila de comandos do projeto. */
  readonly onOpen: () => void;
}

/**
 * A fila de comandos de um projeto num item da barra lateral, embaixo do nome dele, só enquanto algo
 * roda ou espera: quantos rodam e quantos esperam, ao vivo. Passar o mouse mostra os comandos;
 * pressionar abre a fila.
 */
export function LaneComponent({ project, onOpen }: LaneProps): ReactElement | null {
  const wording = useWording();
  const lane = useLane(project);
  if (lane === undefined || lane.running.length + lane.waiting.length === 0) return null;
  const line = wording.line(lane);
  return (
    <HoverCard content={<ListComponent lane={lane} />} layout="stretch" width="anchor">
      <NavItem
        accessory={lane.running.length > 0 ? <Pulsar label={line} /> : undefined}
        active={false}
        facts={
          <>
            <CountComponent
              mark={<Icon name="test" size="tiny" tone="accent" />}
              value={String(lane.running.length)}
            />
            <CountComponent
              mark={<Icon name="queued" size="tiny" tone="faint" />}
              value={String(lane.waiting.length)}
            />
          </>
        }
        height="roomy"
        label={wording.title}
        leading={<Icon name="queued" size="medium" tone="faint" />}
        onPress={onOpen}
        spoken={`${wording.title} ${line}`}
      />
    </HoverCard>
  );
}
