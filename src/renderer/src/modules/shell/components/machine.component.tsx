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

/** Um uso na barra: o nome curto, o valor (na largura do mais largo) e a barrinha na cor do estado. */
function Gauge({
  name,
  value,
  widest,
  used,
}: {
  readonly name: string;
  readonly value: string;
  readonly widest: string;
  readonly used: number;
}): ReactElement {
  return (
    <Stack direction="row" gap="tiny">
      <Text inline size="small" tone="faint">
        {name}
      </Text>
      <Text align="start" inline size="small" tone="muted" widest={widest}>
        {value}
      </Text>
      <Meter size="mini" tone={toneOf(used)} used={used} />
    </Stack>
  );
}

/** Um uso no painel: o nome, o valor (na largura do mais largo), a barra inteira e o detalhe embaixo. */
function Row({
  name,
  value,
  widest,
  used,
  detail,
}: {
  readonly name: string;
  readonly value: string;
  readonly widest: string;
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
        <Text inline size="small" tone="muted" widest={widest}>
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
  // Os mais largos: a máquina toda tomada (100%, a memória inteira em uso).
  const full = percent(100);
  return (
    <Popover
      label={text.machine}
      trigger={
        <>
          <Gauge name={text.cpu} used={usage.cpu} value={percent(usage.cpu)} widest={full} />
          <Gauge
            name={text.ram}
            used={memory}
            value={gigabytes}
            widest={text.gigabytes(usage.memory.total, usage.memory.total)}
          />
        </>
      }
    >
      <Text inline>{text.machine}</Text>
      <Row
        detail={text.cores(usage.cores)}
        name={text.cpu}
        used={usage.cpu}
        value={percent(usage.cpu)}
        widest={full}
      />
      <Row
        detail={gigabytes}
        name={text.memory}
        used={memory}
        value={percent(memory)}
        widest={full}
      />
    </Popover>
  );
}
