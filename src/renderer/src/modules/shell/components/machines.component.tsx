import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { LOCAL_MACHINE } from '../../../../../shared/schemas/remote.schema';
import { useGauges } from '../../machines/hooks/use-gauges.hook';
import type { Gauges, Machine, Fleet } from '../../machines/hooks/use-fleet.hook';
import { useMachine } from '../hooks/use-machine.hook';
import { useWording } from '../hooks/use-wording.hook';
import { MachineComponent } from './machine.component';

/** Até quantas máquinas ganham um medidor cada; com mais, as fora de foco viram um item só. */
const SHOWN = 3;

/** Nenhuma leitura: o mesmo mapa a cada vez, para quem assina não redesenhar à toa. */
const UNREAD: ReturnType<Gauges['read']> = new Map();

/** Sem as máquinas (uma barra montada sem elas): nenhum medidor a assinar. */
const NONE: Gauges = { subscribe: () => () => {}, read: () => UNREAD };

/** O que o medidor de uma máquina precisa saber dela. */
function meteredOf(machine: Machine, focused: string | undefined) {
  return {
    name: machine.name,
    state: machine.state,
    error: machine.error,
    focused: machine.id === focused,
  };
}

export interface MachinesProps {
  /** As máquinas desta interface; sem elas (ou sem ninguém que as diga), só o uso da local. */
  readonly machines?: Pick<Fleet, 'status' | 'list' | 'several' | 'focused' | 'gauges'> | undefined;
}

/**
 * O uso das máquinas na barra de status. Com só a local, o medidor de sempre (a CPU e a memória
 * dela). Com remotas ligadas, um medidor por máquina, na ordem delas, com o nome de cada uma e a em
 * foco em destaque; com mais de três, só a em foco ganha medidor, e as outras viram um item que abre
 * a lista delas. O uso de todas vem do `overview` (um pedido só); quando ninguém diz as máquinas (o
 * modo web), o da local é lido à parte, como antes.
 */
export function MachinesComponent({ machines }: MachinesProps): ReactElement {
  const text = useWording();
  const usage = useGauges(machines?.gauges ?? NONE);
  const alone = useMachine(undefined, machines === undefined || machines.status === 'unavailable');
  if (machines === undefined || !machines.several)
    return <MachineComponent usage={usage.get(LOCAL_MACHINE) ?? alone} />;
  const { list, focused } = machines;
  const crowded = list.length > SHOWN;
  const shown = crowded ? list.filter((machine) => machine.id === focused) : list;
  const rest = crowded ? list.filter((machine) => machine.id !== focused) : [];
  return (
    <>
      {shown.map((machine) => (
        <MachineComponent
          key={machine.id}
          machine={meteredOf(machine, focused)}
          usage={usage.get(machine.id) ?? null}
        />
      ))}
      {rest.length > 0 && (
        <Popover
          label={text.otherMachinesSpoken}
          trigger={
            <>
              <Icon name="machines" size="tiny" tone="faint" />
              <Text inline size="small" tone="muted">
                {text.otherMachines(rest.length)}
              </Text>
            </>
          }
        >
          {rest.map((machine) => (
            <MachineComponent
              bare
              key={machine.id}
              machine={meteredOf(machine, focused)}
              usage={usage.get(machine.id) ?? null}
            />
          ))}
        </Popover>
      )}
    </>
  );
}
