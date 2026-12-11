import type { ReactElement, ReactNode } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useMachine } from '../hooks/use-machine.hook';
import { useOccupancy } from '../hooks/use-occupancy.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { LimitsComponent } from './limits.component';
import { MachineComponent } from './machine.component';
import { UsageComponent } from './usage.component';

/**
 * A barra de status, fina, no pé da janela: à esquerda, o que anda no projeto escolhido (quem chama
 * dá); à direita, os limites da máquina (somando todos os projetos, com ou sem projeto escolhido), o
 * uso dela e o do plano de cada conta, que abrem os detalhes em cima.
 */
export function StatusBarComponent({ children }: { readonly children?: ReactNode }): ReactElement {
  const usage = useUsage();
  const machine = useMachine();
  const occupancy = useOccupancy();
  return (
    <Bar orientation="status">
      {children}
      <Spacer />
      <LimitsComponent occupancy={occupancy} />
      <MachineComponent usage={machine} />
      <UsageComponent accounts={usage.accounts} />
    </Bar>
  );
}
