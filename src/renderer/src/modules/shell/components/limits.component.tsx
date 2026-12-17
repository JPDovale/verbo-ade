import type { ReactElement } from 'react';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Occupancy } from '../hooks/use-occupancy.hook';
import { useWording } from '../hooks/use-wording.hook';
import { LimitComponent } from './limit.component';

/**
 * Os limites deste item: só os comandos da fila (os testes e os sandboxes ficam no quadro de cada
 * máquina).
 */
const KINDS = ['commands'] as const;

/**
 * O limite da fila de comandos da máquina em foco na barra de status, ao lado dos quadros das
 * máquinas (que mostram os testes e os sandboxes de cada uma): quantos estão em uso, do limite, no
 * tom dele; passar o mouse abre os detalhes, com quantos esperam na fila. Somando todos os projetos.
 * Nada antes da primeira leitura dos limites.
 */
export function LimitsComponent({
  occupancy,
}: {
  readonly occupancy: Occupancy | null;
}): ReactElement | null {
  const text = useWording();
  if (occupancy === null) return null;
  return (
    <Popover
      label={text.limitsSpoken(text.limitUsage(occupancy.commands))}
      trigger={KINDS.map((kind) => (
        <LimitComponent key={kind} kind={kind} limit={occupancy[kind]} />
      ))}
    >
      <Stack align="stretch" gap="hair">
        <Text inline>{text.limits}</Text>
        <Text size="small" tone="faint">
          {text.limitsSummed}
        </Text>
      </Stack>
      {KINDS.map((kind) => (
        <LimitComponent key={kind} kind={kind} limit={occupancy[kind]} place="details" />
      ))}
    </Popover>
  );
}
