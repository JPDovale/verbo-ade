import type { ReactElement, ReactNode } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Frame } from '../../../design-system/primitives/frame.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type {
  MachineGpu,
  MachineUsage,
  MachineVolume,
} from '../../../../../shared/schemas/machine.schema';
import type {
  MachineAccount,
  MachineJobKind,
  MachineJobs,
  RemoteState,
} from '../../../../../shared/schemas/remote.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useSignal } from '../../machines/hooks/use-signal.hook';
import type { Step } from '../hooks/use-fit.hook';
import { useWording } from '../hooks/use-wording.hook';
import { LimitComponent } from './limit.component';

/** A cor de um uso da máquina: quase toda tomada (90%), apertada (75%) ou tudo bem. */
function toneOf(used: number): 'ok' | 'warning' | 'limited' {
  if (used >= 90) return 'limited';
  return used >= 75 ? 'warning' : 'ok';
}

/** Uma porcentagem sem casas. */
function percent(value: number): string {
  return `${String(Math.round(value))}%`;
}

/** Uma memória (a da máquina ou a de uma GPU): a em uso e a total, em bytes. */
type Memory = MachineUsage['memory'];

/** O quanto de uma memória está em uso, em porcentagem. */
function shareOf(memory: Memory): number {
  return (memory.used / memory.total) * 100;
}

/** O quanto de um volume está ocupado, em porcentagem, como o `Use%` do `df` (sem os reservados). */
function fullness(volume: MachineVolume): number {
  const usable = volume.used + volume.free;
  return usable > 0 ? (volume.used / usable) * 100 : 0;
}

/** O que o quadro mostra em cada passo do encolhimento (no popover, a em foco fica inteira). */
const SHOWS: Readonly<
  Record<Step, { readonly name: boolean; readonly max: boolean; readonly disk: boolean }>
> = {
  full: { name: true, max: true, disk: true },
  nameless: { name: false, max: true, disk: true },
  countless: { name: false, max: false, disk: true },
  diskless: { name: false, max: false, disk: false },
  crowded: { name: true, max: true, disk: true },
};

type Shows = (typeof SHOWS)[Step];

/** Os limites que o quadro de cada máquina mostra, nesta ordem. */
const JOB_KINDS: readonly MachineJobKind[] = ['tests', 'sandboxes', 'commands'];

/** Os limites lidos da máquina, na ordem do quadro (sem a leitura dos comandos, um servidor mais velho, sem eles). */
function limitsOf(jobs: MachineJobs) {
  return JOB_KINDS.flatMap((kind) => {
    const limit = jobs[kind];
    return limit === undefined ? [] : [{ kind, limit }];
  });
}

/** Um uso na barra: o nome curto, o valor (na largura do mais largo) e a barrinha em pé, na cor do estado. */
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
      <Meter size="upright" tone={toneOf(used)} used={used} />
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

/** A máquina de um quadro, quando há mais de uma: o nome, a conexão e se é a em foco. */
interface Metered {
  readonly name: string;
  readonly state: RemoteState;
  /** O que o `ssh` (ou o servidor) disse, sem conexão. */
  readonly error: string | null;
  readonly focused: boolean;
}

/** O que se sabe de uma máquina além do uso: os limites e as contas, quando já foram lidos. */
interface Details {
  readonly jobs?: MachineJobs | undefined;
  readonly accounts?: readonly MachineAccount[] | undefined;
}

/** Até quantas letras o nome de uma máquina ocupa na barra; o resto vira reticências. */
const SHORT = 12;

/** O nome curto de uma máquina, para a barra (o inteiro fica nos detalhes). */
function shortOf(name: string): string {
  return name.length > SHORT ? `${name.slice(0, SHORT - 1)}…` : name;
}

/** Uma memória na barra: a usada e a total em GB (na largura da total), com a barrinha da parte em uso. */
function MemoryGauge({
  name,
  memory,
}: {
  readonly name: string;
  readonly memory: Memory;
}): ReactElement {
  const text = useWording();
  return (
    <Gauge
      name={name}
      used={shareOf(memory)}
      value={text.gigabytes(memory.used, memory.total)}
      widest={text.gigabytes(memory.total, memory.total)}
    />
  );
}

/**
 * A CPU, a memória, a GPU mais usada e a memória dela (quando a máquina tem) e o disco mais cheio
 * (quando o passo deixa) na barra, cada um com a barrinha em pé.
 */
function Gauges({
  usage,
  disk,
}: {
  readonly usage: MachineUsage;
  readonly disk: boolean;
}): ReactElement {
  const text = useWording();
  const gpu = usage.gpu?.[0];
  const fullest = disk ? usage.disk?.[0] : undefined;
  return (
    <>
      <Gauge name={text.cpu} used={usage.cpu} value={percent(usage.cpu)} widest={percent(100)} />
      <MemoryGauge memory={usage.memory} name={text.ram} />
      {gpu !== undefined && (
        <>
          <Gauge name={text.gpu} used={gpu.used} value={percent(gpu.used)} widest={percent(100)} />
          <MemoryGauge memory={gpu.memory} name={text.vram} />
        </>
      )}
      {fullest !== undefined && (
        <Gauge
          name={text.disk}
          used={fullness(fullest)}
          value={percent(fullness(fullest))}
          widest={percent(100)}
        />
      )}
    </>
  );
}

/**
 * A CPU e a memória sem leitura (atrasada, que falhou ou que ainda não chegou) na barra: o nome de
 * cada uma e o traço no lugar do valor, sem a barrinha.
 */
function Unread(): ReactElement {
  const text = useWording();
  return (
    <>
      {[text.cpu, text.ram].map((name) => (
        <Stack direction="row" gap="tiny" key={name}>
          <Text inline size="small" tone="faint">
            {name}
          </Text>
          <Text inline size="small" tone="muted">
            {text.unread}
          </Text>
        </Stack>
      ))}
    </>
  );
}

/**
 * Os testes, os sandboxes e os comandos da fila na barra: o ícone no tom de cada um e o em uso, do
 * limite (sem limite, ou sem os máximos, só o em uso).
 */
function Jobs({ jobs, max }: { readonly jobs: MachineJobs; readonly max: boolean }): ReactElement {
  return (
    <>
      {limitsOf(jobs).map(({ kind, limit }) => (
        <LimitComponent key={kind} kind={kind} limit={limit} max={max} />
      ))}
    </>
  );
}

/** As contas na barra: a marca de cada uma. */
function Brands({ accounts }: { readonly accounts: readonly MachineAccount[] }): ReactElement {
  return (
    <>
      {accounts.map((account) => (
        <Brand
          key={`${account.kind}/${account.id}`}
          name={account.kind === 'provider' ? account.provider : account.host}
          size="small"
        />
      ))}
    </>
  );
}

/** O que a barra mostra do uso, dos limites e das contas de uma máquina, no passo dado. */
function Meters({
  usage,
  details,
  shows,
}: {
  readonly usage: MachineUsage | null;
  readonly details: Details;
  readonly shows: Shows;
}): ReactElement {
  return (
    <>
      {usage !== null && <Gauges disk={shows.disk} usage={usage} />}
      {details.jobs !== undefined && <Jobs jobs={details.jobs} max={shows.max} />}
      {details.accounts !== undefined && <Brands accounts={details.accounts} />}
    </>
  );
}

/** Uma memória nos detalhes: em porcentagem (na largura de 100%), com a usada e a total em GB embaixo. */
function MemoryRow({
  name,
  memory,
}: {
  readonly name: string;
  readonly memory: Memory;
}): ReactElement {
  const text = useWording();
  return (
    <Row
      detail={text.gigabytes(memory.used, memory.total)}
      name={name}
      used={shareOf(memory)}
      value={percent(shareOf(memory))}
      widest={percent(100)}
    />
  );
}

/** Uma GPU nos detalhes: o uso, com o nome do aparelho embaixo, e a memória dela. */
function GpuRows({ gpu }: { readonly gpu: MachineGpu }): ReactElement {
  const text = useWording();
  return (
    <>
      <Row
        detail={gpu.name}
        name={text.gpu}
        used={gpu.used}
        value={percent(gpu.used)}
        widest={percent(100)}
      />
      <MemoryRow memory={gpu.memory} name={text.gpuMemory} />
    </>
  );
}

/**
 * A CPU (com os núcleos), a memória, cada GPU e a memória dela, e cada disco (em porcentagem, com o
 * usado e o total) nos detalhes.
 */
function Rows({ usage }: { readonly usage: MachineUsage }): ReactElement {
  const text = useWording();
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
      <MemoryRow memory={usage.memory} name={text.memory} />
      {(usage.gpu ?? []).map((gpu, index) => (
        // As GPUs não têm outro nome único (duas iguais têm o mesmo nome); a ordem é a do servidor.
        <GpuRows gpu={gpu} key={index} />
      ))}
      {(usage.disk ?? []).map((volume) => (
        <Row
          detail={text.gigabytes(volume.used, volume.total)}
          key={volume.kind}
          name={text.volumes[volume.kind]}
          used={fullness(volume)}
          value={percent(fullness(volume))}
          widest={full}
        />
      ))}
    </>
  );
}

/** Os testes, os sandboxes e os comandos da fila nos detalhes, como a linha de cada limite: o uso, a barra e a fila. */
function JobLines({ jobs }: { readonly jobs: MachineJobs }): ReactElement {
  return (
    <>
      {limitsOf(jobs).map(({ kind, limit }) => (
        <LimitComponent key={kind} kind={kind} limit={limit} place="details" />
      ))}
    </>
  );
}

/** O estado de uma conta, como em Configurações: conferindo, conectada, ou fora (com o motivo). */
function stateOf(account: MachineAccount, text: ReturnType<typeof useText>) {
  if (account.kind === 'code-host') return { tone: 'positive', label: text.connected } as const;
  if (account.status === null) return { tone: 'pending', label: text.checking } as const;
  return account.status.signedIn
    ? ({ tone: 'positive', label: text.connected } as const)
    : ({ tone: 'danger', label: account.status.detail } as const);
}

/**
 * Uma conta nos detalhes: a marca, o nome inteiro (o login, na hospedagem) e o estado no ponto;
 * conferindo ou conectada, o estado ao lado; fora, o motivo numa linha embaixo.
 */
function AccountLine({ account }: { readonly account: MachineAccount }): ReactElement {
  const state = stateOf(account, useText());
  const out = state.tone === 'danger';
  return (
    <Stack align="stretch" gap="hair">
      <Stack direction="row" gap="small">
        <Brand name={account.kind === 'provider' ? account.provider : account.host} size="small" />
        <Text inline size="small" whole>
          {account.kind === 'provider' ? account.label : account.login}
        </Text>
        <Spacer />
        <Dot label={state.label} tone={state.tone} />
        {!out && (
          <Text inline size="small" tone="faint">
            {state.label}
          </Text>
        )}
      </Stack>
      {out && (
        <Text size="small" tone="danger">
          {state.label}
        </Text>
      )}
    </Stack>
  );
}

/** As contas nos detalhes, cada uma na sua linha. */
function AccountLines({
  accounts,
}: {
  readonly accounts: readonly MachineAccount[];
}): ReactElement {
  const wording = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Text inline size="small" tone="muted">
        {wording.accounts}
      </Text>
      {accounts.map((account) => (
        <AccountLine account={account} key={`${account.kind}/${account.id}`} />
      ))}
    </Stack>
  );
}

/**
 * Os detalhes do que se sabe de uma máquina: o uso (com os discos), os limites, o que anda no projeto
 * escolhido (só na máquina em foco, quando quem chama dá) e as contas.
 */
function Body({
  usage,
  details,
  running,
}: {
  readonly usage: MachineUsage | null;
  readonly details: Details;
  readonly running: ReactNode;
}): ReactElement {
  return (
    <>
      {usage !== null && <Rows usage={usage} />}
      {details.jobs !== undefined && <JobLines jobs={details.jobs} />}
      {running}
      {details.accounts !== undefined && details.accounts.length > 0 && (
        <AccountLines accounts={details.accounts} />
      )}
    </>
  );
}

/**
 * Os detalhes de uma máquina com nome: o nome inteiro com o ponto do estado e, conectada, o uso, os
 * limites e as contas; sem conexão, o estado por extenso e o que o `ssh` disse.
 */
function Named({
  machine,
  usage,
  details,
  running,
}: {
  readonly machine: Metered;
  readonly usage: MachineUsage | null;
  readonly details: Details;
  readonly running: ReactNode;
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
      <Body details={details} running={running} usage={usage} />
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

/**
 * O que o botão de uma máquina com nome mostra: o ponto da conexão, o nome curto (quando o passo
 * deixa), os medidores, os limites e as contas.
 */
function Badge({
  machine,
  usage,
  details,
  shows,
}: {
  readonly machine: Metered;
  readonly usage: MachineUsage | null;
  readonly details: Details;
  readonly shows: Shows;
}): ReactElement {
  const signal = useSignal()(machine.state);
  return (
    <>
      <Dot label={signal.label} tone={signal.tone} />
      {shows.name && (
        <Text inline size="small" tone={machine.focused ? 'default' : 'faint'}>
          {shortOf(machine.name)}
        </Text>
      )}
      <Meters details={details} shows={shows} usage={usage} />
    </>
  );
}

export interface MachineProps {
  readonly usage: MachineUsage | null;
  /**
   * Com máquinas remotas ligadas, de qual máquina é o quadro: o ponto da conexão e o nome curto vão
   * na frente (a em foco, em destaque).
   */
  readonly machine?: Metered | undefined;
  /** Só os detalhes, no quadro, sem o botão (uma máquina no popover das outras). */
  readonly bare?: boolean;
  /** Os limites de testes, de sandboxes e de comandos da máquina, com a ocupação (sem leitura, nada). */
  readonly jobs?: MachineJobs | undefined;
  /** As contas conectadas na máquina (sem leitura, nada). */
  readonly accounts?: readonly MachineAccount[] | undefined;
  /** O passo do encolhimento da barra: o que o quadro deixa de mostrar para caber. */
  readonly step?: Step;
  /**
   * O que anda no projeto escolhido (quem chama dá, só à máquina em foco): vai nos detalhes, depois
   * dos limites (no quadro só com os detalhes, não).
   */
  readonly running?: ReactNode;
}

/**
 * O quadro de uma máquina na barra de status: a CPU, a memória (usada e total) e o disco mais cheio,
 * cada um com a barrinha em pé na cor do estado; os testes, os sandboxes e os comandos da fila, com o
 * em uso e o limite; e a marca de cada conta conectada. Passar o mouse abre os detalhes: o uso, cada
 * disco, os limites com quantos esperam, o que anda no projeto escolhido (`running`, na máquina em
 * foco) e as contas, no estado de cada uma. Sem leitura do uso (atrasada, que falhou ou que ainda
 * não chegou), nada; com `running`, o quadro fica, com o traço no lugar da CPU e da memória, e os
 * detalhes dizem que não há leitura: o que anda no projeto segue ao alcance. Com máquinas remotas
 * ligadas, um quadro por máquina, com o ponto da conexão e o nome (a em foco, em
 * destaque); sem conexão, os detalhes dizem o estado e o erro. Para caber, o quadro deixa, nesta
 * ordem, o nome, os máximos dos limites e o disco (`step`).
 */
export function MachineComponent({
  usage,
  machine,
  bare = false,
  jobs,
  accounts,
  step = 'full',
  running,
}: MachineProps): ReactElement | null {
  const text = useWording();
  const details: Details = { jobs, accounts };
  const shows = SHOWS[step];
  if (machine !== undefined) {
    if (bare)
      return (
        <Frame focused={machine.focused} layout="panel">
          <Named details={details} machine={machine} running={null} usage={usage} />
        </Frame>
      );
    return (
      <Frame focused={machine.focused}>
        <Popover
          label={text.machineOf(machine.name)}
          width="wide"
          trigger={<Badge details={details} machine={machine} shows={shows} usage={usage} />}
        >
          <Named details={details} machine={machine} running={running} usage={usage} />
        </Popover>
      </Frame>
    );
  }
  if (usage === null && running === undefined) return null;
  return (
    <Frame>
      <Popover
        label={text.machine}
        trigger={
          <>
            {usage === null && <Unread />}
            <Meters details={details} shows={shows} usage={usage} />
          </>
        }
        width="wide"
      >
        <Text inline>{text.machine}</Text>
        <Body details={details} running={running} usage={usage} />
        {usage === null && (
          <Text size="small" tone="muted">
            {text.noReading}
          </Text>
        )}
      </Popover>
    </Frame>
  );
}
