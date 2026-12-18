import type { ReactElement, ReactNode } from 'react';
import { Bar } from '../../../design-system/primitives/bar.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { useUsage } from '../hooks/use-usage.hook';
import { MachinesComponent, type MachinesProps } from './machines.component';
import { UsageComponent } from './usage.component';

export interface StatusBarProps {
  /** As máquinas desta interface (a local e as remotas): o uso de cada uma vai na barra. */
  readonly machines?: MachinesProps['machines'];
  /** O encolhimento dos quadros das máquinas, de quem não remonta (a casca). */
  readonly fitting: MachinesProps['fitting'];
  /** O que anda no projeto escolhido (quem chama dá): vai nos detalhes da máquina em foco. */
  readonly running?: ReactNode;
}

/**
 * A barra de status, no pé da janela: nada à esquerda; à direita, o quadro de cada máquina (com os
 * limites dela, e, nos detalhes da em foco, o que anda no projeto escolhido) e o uso do plano de cada
 * conta, que abrem os detalhes em cima.
 */
export function StatusBarComponent({ machines, fitting, running }: StatusBarProps): ReactElement {
  const usage = useUsage();
  return (
    <Bar orientation="status">
      <Spacer />
      <MachinesComponent fitting={fitting} machines={machines} running={running} />
      <UsageComponent accounts={usage.accounts} />
    </Bar>
  );
}
