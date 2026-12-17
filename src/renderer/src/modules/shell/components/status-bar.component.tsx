import type { ReactElement, ReactNode } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useOccupancy } from '../hooks/use-occupancy.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { LimitsComponent } from './limits.component';
import { MachinesComponent, type MachinesProps } from './machines.component';
import { UsageComponent } from './usage.component';

export interface StatusBarProps {
  readonly children?: ReactNode;
  /** As máquinas desta interface (a local e as remotas): o uso de cada uma vai na barra. */
  readonly machines?: MachinesProps['machines'];
  /** O encolhimento dos quadros das máquinas, de quem não remonta (a casca). */
  readonly fitting: MachinesProps['fitting'];
}

/**
 * A barra de status, fina, no pé da janela: à esquerda, o que anda no projeto escolhido (quem chama
 * dá); à direita, os limites da máquina em foco (somando todos os projetos, com ou sem projeto
 * escolhido), o uso de cada máquina e o do plano de cada conta, que abrem os detalhes em cima.
 */
export function StatusBarComponent({ children, machines, fitting }: StatusBarProps): ReactElement {
  const usage = useUsage();
  const occupancy = useOccupancy();
  return (
    <Bar orientation="status">
      {children}
      <Spacer />
      <LimitsComponent occupancy={occupancy} />
      <MachinesComponent fitting={fitting} machines={machines} />
      <UsageComponent accounts={usage.accounts} />
    </Bar>
  );
}
