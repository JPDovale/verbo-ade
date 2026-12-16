import type { ReactElement } from 'react';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { RemoteState } from '../../../../../shared/schemas/remote.schema';
import { useSignal } from '../../machines/hooks/use-signal.hook';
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

/** A máquina de um medidor, quando há mais de uma: o nome, a conexão e se é a em foco. */
interface Metered {
  readonly name: string;
  readonly state: RemoteState;
  /** O que o `ssh` (ou o servidor) disse, sem conexão. */
  readonly error: string | null;
  readonly focused: boolean;
}

/** Até quantas letras o nome de uma máquina ocupa na barra; o resto vira reticências. */
const SHORT = 12;

/** O nome curto de uma máquina, para a barra (o inteiro fica nos detalhes). */
function shortOf(name: string): string {
  return name.length > SHORT ? `${name.slice(0, SHORT - 1)}…` : name;
}

/** A CPU e a memória na barra, cada uma com a barrinha na cor do estado. */
function Gauges({ usage }: { readonly usage: MachineUsage }): ReactElement {
  const text = useWording();
  const memory = (usage.memory.used / usage.memory.total) * 100;
  return (
    <>
      <Gauge name={text.cpu} used={usage.cpu} value={percent(usage.cpu)} widest={percent(100)} />
      <Gauge
        name={text.ram}
        used={memory}
        value={text.gigabytes(usage.memory.used, usage.memory.total)}
        widest={text.gigabytes(usage.memory.total, usage.memory.total)}
      />
    </>
  );
}

/** A CPU (com os núcleos) e a memória (em porcentagem, com a usada e a total) nos detalhes. */
function Rows({ usage }: { readonly usage: MachineUsage }): ReactElement {
  const text = useWording();
  const memory = (usage.memory.used / usage.memory.total) * 100;
  // Os mais largos: a máquina toda tomada (100%).
  const full = percent(100);
  return (
    <>
      <Row
        detail={text.cores(usage.cores)}
        name={text.cpu}
        used={usage.cpu}
        value={percent(usage.cpu)}
        widest={full}
      />
      <Row
        detail={text.gigabytes(usage.memory.used, usage.memory.total)}
        name={text.memory}
        used={memory}
        value={percent(memory)}
        widest={full}
      />
    </>
  );
}

/**
 * Os detalhes de uma máquina com nome: o nome inteiro com o ponto do estado e, conectada, a CPU e a
 * memória; sem conexão, o estado por extenso e o que o `ssh` disse.
 */
function Named({
  machine,
  usage,
}: {
  readonly machine: Metered;
  readonly usage: MachineUsage | null;
}): ReactElement {
  const text = useWording();
  const signal = useSignal()(machine.state);
  return (
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <Dot label={signal.label} tone={signal.tone} />
        <Text inline whole>
          {machine.name}
        </Text>
      </Stack>
      {usage !== null && <Rows usage={usage} />}
      {usage === null && (
        <Text size="small" tone="muted">
          {machine.state === 'connected' ? text.noReading : signal.label}
        </Text>
      )}
      {usage === null && machine.error !== null && (
        <Text size="small" tone="faint">
          {machine.error}
        </Text>
      )}
    </Stack>
  );
}

/** O que o botão de uma máquina com nome mostra: o nome curto e os medidores, ou o ponto do estado. */
function Badge({
  machine,
  usage,
}: {
  readonly machine: Metered;
  readonly usage: MachineUsage | null;
}): ReactElement {
  const signal = useSignal()(machine.state);
  return (
    <>
      {usage === null && <Dot label={signal.label} tone={signal.tone} />}
      <Text inline size="small" tone={machine.focused ? 'default' : 'faint'}>
        {shortOf(machine.name)}
      </Text>
      {usage !== null && <Gauges usage={usage} />}
    </>
  );
}

export interface MachineProps {
  readonly usage: MachineUsage | null;
  /**
   * Com máquinas remotas ligadas, de qual máquina é o medidor: o nome curto vai na frente (o da em
   * foco, em destaque) e, sem conexão, o ponto do estado fica no lugar dos medidores.
   */
  readonly machine?: Metered | undefined;
  /** Só os detalhes, sem o botão (uma linha do painel das outras máquinas). */
  readonly bare?: boolean;
}

/**
 * O uso da máquina na barra de título, ao lado do uso das contas: a CPU e a memória (usada e total),
 * cada uma com a barrinha na cor do estado; passar o mouse abre os detalhes. Nada antes da primeira
 * leitura. Com máquinas remotas ligadas, um destes por máquina, com o nome dela: sem conexão, o
 * nome com o ponto do estado, e os detalhes dizem o estado e o erro.
 */
export function MachineComponent({
  usage,
  machine,
  bare = false,
}: MachineProps): ReactElement | null {
  const text = useWording();
  if (machine !== undefined) {
    const details = <Named machine={machine} usage={usage} />;
    if (bare) return details;
    return (
      <Popover
        label={text.machineOf(machine.name)}
        trigger={<Badge machine={machine} usage={usage} />}
      >
        {details}
      </Popover>
    );
  }
  if (usage === null) return null;
  return (
    <Popover label={text.machine} trigger={<Gauges usage={usage} />}>
      <Text inline>{text.machine}</Text>
      <Rows usage={usage} />
    </Popover>
  );
}
