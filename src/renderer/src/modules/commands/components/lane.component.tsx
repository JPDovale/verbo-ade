import type { ReactElement } from 'react';
import { HoverCard } from '../../../design-system/primitives/hover-card.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { StatusItem } from '../../../design-system/primitives/status-item.primitive';
import { Pulsar } from '../../../design-system/primitives/pulsar.primitive';
import { CountComponent } from '../../projects/components/count.component';
import { useLane } from '../hooks/use-lane.hook';
import { useWording } from '../hooks/use-wording.hook';
import { ListComponent } from './list.component';

/** Uma contagem de dois dígitos: a mais larga que o número guarda (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

export interface LaneProps {
  /** A raiz do projeto. */
  readonly project: string;
  /** Abre a fila de comandos do projeto. */
  readonly onOpen: () => void;
}

/**
 * A fila de comandos do projeto escolhido num item da barra de status, sempre à vista (parada, só o
 * nome); enquanto algo roda ou espera, quantos rodam e quantos esperam, ao vivo. Passar o mouse mostra os comandos;
 * pressionar abre a fila.
 */
export function LaneComponent({ project, onOpen }: LaneProps): ReactElement {
  const wording = useWording();
  const lane = useLane(project);
  if (lane === undefined || lane.running.length + lane.waiting.length === 0)
    return <StatusItem count={0} icon="queued" label={wording.title} onPress={onOpen} />;
  const line = wording.line(lane);
  return (
    <HoverCard content={<ListComponent lane={lane} />} layout="item" width="wide">
      <StatusItem
        accessory={lane.running.length > 0 ? <Pulsar label={line} /> : undefined}
        count={lane.running.length}
        facts={
          lane.waiting.length > 0 && (
            <CountComponent
              mark={<Icon name="queued" size="tiny" tone="faint" />}
              value={String(lane.waiting.length)}
              widest={String(TWO_DIGITS)}
            />
          )
        }
        icon="queued"
        label={wording.title}
        onPress={onOpen}
        spoken={`${wording.title} ${line}`}
      />
    </HoverCard>
  );
}
