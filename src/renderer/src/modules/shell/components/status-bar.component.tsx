import type { ReactElement, ReactNode } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useMachine } from '../hooks/use-machine.hook';
import { useUsage } from '../hooks/use-usage.hook';
import { MachineComponent } from './machine.component';
import { UsageComponent } from './usage.component';

/**
 * A barra de status, fina, no pé da janela: à esquerda, o que anda no projeto escolhido (quem chama
 * dá); à direita, o uso da máquina e o do plano de cada conta, que abrem os detalhes em cima.
 */
export function StatusBarComponent({ children }: { readonly children?: ReactNode }): ReactElement {
  const usage = useUsage();
  const machine = useMachine();
  return (
    <Bar orientation="status">
      {children}
      <Spacer />
      <MachineComponent usage={machine} />
      <UsageComponent accounts={usage.accounts} />
    </Bar>
  );
}
