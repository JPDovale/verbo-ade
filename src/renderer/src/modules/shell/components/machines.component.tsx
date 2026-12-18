import type { ReactElement, ReactNode } from 'react';
import { Fit } from '../../../design-system/primitives/fit.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { LOCAL_MACHINE } from '../../../../../shared/schemas/remote.schema';
import { useGauges } from '../../machines/hooks/use-gauges.hook';
import type { Gauges, Machine, Fleet, Reading } from '../../machines/hooks/use-fleet.hook';
import type { Fitting, Step } from '../hooks/use-fit.hook';
import { useMachine } from '../hooks/use-machine.hook';
import { useWording } from '../hooks/use-wording.hook';
import { MachineComponent } from './machine.component';

/** Nenhuma leitura: o mesmo mapa a cada vez, para quem assina não redesenhar à toa. */
const UNREAD: ReturnType<Gauges['read']> = new Map();

/** Sem as máquinas (uma barra montada sem elas): nenhum medidor a assinar. */
const NONE: Gauges = { subscribe: () => () => {}, read: () => UNREAD };

/** O que o quadro de uma máquina precisa saber dela. */
function meteredOf(machine: Machine, focused: string | undefined) {
  return {
    name: machine.name,
    state: machine.state,
    error: machine.error,
    focused: machine.id === focused,
  };
}

/** O que os medidores dizem de uma máquina, como o quadro dela recebe (sem leitura, sem uso). */
function readOf(readings: ReadonlyMap<string, Reading>, id: string) {
  const reading = readings.get(id);
  return { usage: reading?.usage ?? null, jobs: reading?.jobs, accounts: reading?.accounts };
}

export interface MachinesProps {
  /** As máquinas desta interface; sem elas (ou sem ninguém que as diga), só o uso da local. */
  readonly machines?: Pick<Fleet, 'status' | 'list' | 'several' | 'focused' | 'gauges'> | undefined;
  /**
   * O encolhimento dos quadros, de quem não remonta (a casca): uma barra que nasce de novo (na troca
   * de máquina) já nasce no passo de antes.
   */
  readonly fitting: Fitting;
  /** O que anda no projeto escolhido: vai nos detalhes do quadro da máquina em foco (só a local, no dela). */
  readonly running?: ReactNode;
}

/**
 * As máquinas na barra de status, cada uma no seu quadro (o uso, os limites de testes e de sandboxes
 * e as contas dela). Com só a local, o quadro dela, sem o nome. Com remotas ligadas, um quadro por
 * máquina, na ordem delas, com o nome de cada uma e a em foco em destaque. Quando não cabem, os
 * quadros encolhem, nesta ordem: sem os nomes, sem os máximos dos limites, sem o disco; só então as
 * fora de foco viram um item que abre a lista delas (com mais de três máquinas, sempre). O que se
 * mostra de todas vem do `overview` (um pedido só); quando ninguém diz as máquinas (o modo web), o
 * uso da local é lido à parte, como antes, sem limites nem contas. O que anda no projeto escolhido
 * (`running`) vai só nos detalhes da em foco; com só a local e sem leitura do uso dela, o quadro fica
 * assim mesmo (com o traço no lugar do uso), para ele seguir ao alcance.
 */
export function MachinesComponent({
  machines,
  fitting,
  running,
}: MachinesProps): ReactElement | null {
  const readings = useGauges(machines?.gauges ?? NONE);
  const alone = useMachine(undefined, machines === undefined || machines.status === 'unavailable');
  const { step, onFit } = fitting;
  // A área mede de novo a cada passo, sem montar os quadros de novo (os detalhes abertos seguem
  // abertos): um passo que não muda a largura (sem os nomes, com só a local) também chega ao ajuste,
  // que segue para o próximo, em vez de os quadros passarem da área.
  if (machines !== undefined && machines.several)
    return (
      <Fit onFit={onFit} shape={step}>
        <Several machines={machines} readings={readings} running={running} step={step} />
      </Fit>
    );
  const local = readOf(readings, LOCAL_MACHINE);
  const usage = local.usage ?? alone;
  // Sem leitura do uso, o quadro só fica para levar o que anda no projeto (que mora nos detalhes dele).
  if (usage === null && running === undefined) return null;
  return (
    <Fit onFit={onFit} shape={step}>
      <MachineComponent
        {...local}
        running={running}
        step={step === 'crowded' ? 'diskless' : step}
        usage={usage}
      />
    </Fit>
  );
}

/**
 * Os quadros das máquinas, com remotas ligadas: um por máquina, no passo dado; no último passo (ou
 * com mais de três), só o da em foco, e as outras num item que abre a lista delas, cada uma no seu
 * quadro. O que anda no projeto escolhido vai só no quadro da em foco.
 */
function Several({
  machines,
  readings,
  running,
  step,
}: {
  readonly machines: Pick<Fleet, 'list' | 'focused'>;
  readonly readings: ReadonlyMap<string, Reading>;
  readonly running: ReactNode;
  readonly step: Step;
}): ReactElement {
  const text = useWording();
  const { list, focused } = machines;
  const crowded = step === 'crowded';
  const shown = crowded ? list.filter((machine) => machine.id === focused) : list;
  const rest = crowded ? list.filter((machine) => machine.id !== focused) : [];
  return (
    <>
      {shown.map((machine) => (
        <MachineComponent
          key={machine.id}
          machine={meteredOf(machine, focused)}
          running={machine.id === focused ? running : undefined}
          step={step}
          {...readOf(readings, machine.id)}
        />
      ))}
      {rest.length > 0 && (
        <Popover
          label={text.otherMachinesSpoken}
          width="wide"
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
              {...readOf(readings, machine.id)}
            />
          ))}
        </Popover>
      )}
    </>
  );
}
