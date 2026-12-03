import type { ReactElement } from 'react';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import { useWording } from '../hooks/use-wording.hook';

/** A cor de um uso da máquina: quase toda tomada (90%), apertada (75%) ou tudo bem. */
function toneOf(used: number): 'ok' | 'warning' | 'limited' {
  if (used >= 90) return 'limited';
  return used >= 75 ? 'warning' : 'ok';
}

/** Uma porcentagem sem casas. */
function percent(value: number): string {
  return `${String(Math.round(value))}%`;
}

/** Um uso na barra: o nome curto, o valor e a barrinha na cor do estado. */
function Gauge({
  name,
  value,
  used,
}: {
  readonly name: string;
  readonly value: string;
  readonly used: number;
}): ReactElement {
  return (
    <Stack direction="row" gap="tiny">
      <Text inline size="small" tone="faint">
        {name}
      </Text>
      <Text inline numeric size="small" tone="muted">
        {value}
      </Text>
      <Meter size="mini" tone={toneOf(used)} used={used} />
    </Stack>
  );
}

/** Um uso no painel: o nome, o valor, a barra inteira e o detalhe embaixo. */
function Row({
  name,
  value,
  used,
  detail,
}: {
  readonly name: string;
  readonly value: string;
  readonly used: number;
  readonly detail: string;
}): ReactElement {
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Text inline size="small">
          {name}
        </Text>
        <Spacer />
        <Text inline numeric size="small" tone="muted">
          {value}
        </Text>
      </Stack>
      <Meter tone={toneOf(used)} used={used} />
      <Text size="small" tone="faint">
        {detail}
      </Text>
    </Stack>
  );
}

/**
 * O uso da máquina na barra de título, ao lado do uso das contas: a CPU e a memória (usada e total),
 * cada uma com a barrinha na cor do estado; passar o mouse abre os detalhes. Nada antes da primeira
 * leitura.
 */
export function MachineComponent({
  usage,
}: {
  readonly usage: MachineUsage | null;
}): ReactElement | null {
  const text = useWording();
  if (usage === null) return null;
  const memory = (usage.memory.used / usage.memory.total) * 100;
  const gigabytes = text.gigabytes(usage.memory.used, usage.memory.total);
  return (
    <Popover
      label={text.machine}
      trigger={
        <>
          <Gauge name={text.cpu} used={usage.cpu} value={percent(usage.cpu)} />
          <Gauge name={text.ram} used={memory} value={gigabytes} />
        </>
      }
    >
      <Text inline>{text.machine}</Text>
      <Row
        detail={text.cores(usage.cores)}
        name={text.cpu}
        used={usage.cpu}
        value={percent(usage.cpu)}
      />
      <Row detail={gigabytes} name={text.memory} used={memory} value={percent(memory)} />
    </Popover>
  );
}
