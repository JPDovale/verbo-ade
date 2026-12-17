import type { ReactElement } from 'react';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import { Dot } from '../../../design-system/primitives/dot.primitive';
import { Frame } from '../../../design-system/primitives/frame.primitive';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineUsage, MachineVolume } from '../../../../../shared/schemas/machine.schema';
import type {
  MachineAccount,
  MachineJobs,
  RemoteState,
} from '../../../../../shared/schemas/remote.schema';
import { useText } from '../../language/hooks/use-text.hook';
import { useSignal } from '../../machines/hooks/use-signal.hook';
import { CountComponent } from '../../projects/components/count.component';
import type { Step } from '../hooks/use-fit.hook';
import type { Limit, LimitKind } from '../hooks/use-occupancy.hook';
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

/** O quanto de um volume está ocupado, em porcentagem. */
function fullness(volume: MachineVolume): number {
  return (volume.used / volume.total) * 100;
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

/** Os limites que o quadro de cada máquina mostra (a fila de comandos fica no item ao lado). */
type JobKind = Exclude<LimitKind, 'commands'>;

const JOB_KINDS: readonly JobKind[] = ['tests', 'sandboxes'];

/** O ícone de cada limite, o mesmo do item dele na barra. */
const JOB_ICONS = { tests: 'lab', sandboxes: 'sandbox' } as const;

/**
 * A cor do ícone de um limite: há vaga (ou não há limite, ou contagem), a máquina está cheia, ou o
 * limite baixou com trabalhos no ar.
 */
function jobToneOf({ limit, occupancy }: Limit): 'positive' | 'accent' | 'danger' {
  const running = occupancy?.running ?? 0;
  if (limit === null || occupancy === null || running < limit) return 'positive';
  return running === limit ? 'accent' : 'danger';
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

/** A CPU, a memória e o disco mais cheio (quando o passo deixa) na barra, cada um com a barrinha em pé. */
function Gauges({
  usage,
  disk,
}: {
  readonly usage: MachineUsage;
  readonly disk: boolean;
}): ReactElement {
  const text = useWording();
  const memory = (usage.memory.used / usage.memory.total) * 100;
  const fullest = disk ? usage.disk?.[0] : undefined;
  return (
    <>
      <Gauge name={text.cpu} used={usage.cpu} value={percent(usage.cpu)} widest={percent(100)} />
      <Gauge
        name={text.ram}
        used={memory}
        value={text.gigabytes(usage.memory.used, usage.memory.total)}
        widest={text.gigabytes(usage.memory.total, usage.memory.total)}
      />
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

/** Um em uso de dois dígitos: o mais largo que os números guardam (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

/**
 * Os testes e os sandboxes na barra: o ícone no tom de cada um e o em uso, do limite (sem limite, ou
 * sem os máximos, só o em uso), na largura de um em uso de dois dígitos.
 */
function Jobs({ jobs, max }: { readonly jobs: MachineJobs; readonly max: boolean }): ReactElement {
  const text = useWording();
  return (
    <>
      {JOB_KINDS.map((kind) => {
        const job = jobs[kind];
        const shown = max ? job.limit : null;
        const of = shown === null ? '' : `/${String(shown)}`;
        return (
          <CountComponent
            key={kind}
            mark={<Icon name={JOB_ICONS[kind]} size="tiny" tone={jobToneOf(job)} />}
            value={`${job.occupancy === null ? text.unread : String(job.occupancy.running)}${of}`}
            widest={`${String(TWO_DIGITS)}${of}`}
          />
        );
      })}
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

/** A CPU (com os núcleos), a memória e cada disco (em porcentagem, com o usado e o total) nos detalhes. */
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

/** O uso de um limite por extenso: quantos em uso, de quantos; sem contagem, só o limite. */
function spokenOf({ limit, occupancy }: Limit, text: ReturnType<typeof useWording>): string {
  if (occupancy === null) return limit === null ? text.unlimited : text.limitOnly(limit);
  return limit === null
    ? text.inUseUnlimited(occupancy.running)
    : text.inUseOf(occupancy.running, limit);
}

/** Os testes e os sandboxes nos detalhes: o ícone, o nome, o uso e quantos esperam, se algum. */
function JobLines({ jobs }: { readonly jobs: MachineJobs }): ReactElement {
  const text = useWording();
  return (
    <>
      {JOB_KINDS.map((kind) => (
        <Stack align="stretch" gap="tiny" key={kind}>
          <Stack direction="row" gap="small">
            <Icon name={JOB_ICONS[kind]} size="small" tone={jobToneOf(jobs[kind])} />
            <Text inline size="small">
              {text.limitKinds[kind]}
            </Text>
            <Spacer />
            <Text inline size="small" tone="muted">
              {spokenOf(jobs[kind], text)}
            </Text>
          </Stack>
          {(jobs[kind].occupancy?.queued ?? 0) > 0 && (
            <Text size="small" tone="faint">
              {text.queuedCount(jobs[kind].occupancy?.queued ?? 0)}
            </Text>
          )}
        </Stack>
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

/** As contas nos detalhes: a marca, o nome (o login, na hospedagem) e o estado de cada uma. */
function AccountLines({
  accounts,
}: {
  readonly accounts: readonly MachineAccount[];
}): ReactElement {
  const text = useText();
  const wording = useWording();
  return (
    <Stack align="stretch" gap="tiny">
      <Text inline size="small" tone="muted">
        {wording.accounts}
      </Text>
      {accounts.map((account) => {
        const state = stateOf(account, text);
        return (
          <Stack direction="row" gap="small" key={`${account.kind}/${account.id}`}>
            <Brand
              name={account.kind === 'provider' ? account.provider : account.host}
              size="small"
            />
            <Text inline size="small">
              {account.kind === 'provider' ? account.label : account.login}
            </Text>
            <Spacer />
            <Dot label={state.label} tone={state.tone} />
            <Text inline size="small" tone="faint">
              {state.label}
            </Text>
          </Stack>
        );
      })}
    </Stack>
  );
}

/** Os detalhes do que se sabe de uma máquina: o uso (com os discos), os limites e as contas. */
function Body({
  usage,
  details,
}: {
  readonly usage: MachineUsage | null;
  readonly details: Details;
}): ReactElement {
  return (
    <>
      {usage !== null && <Rows usage={usage} />}
      {details.jobs !== undefined && <JobLines jobs={details.jobs} />}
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
}: {
  readonly machine: Metered;
  readonly usage: MachineUsage | null;
  readonly details: Details;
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
      <Body details={details} usage={usage} />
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
  /** Os limites de testes e de sandboxes da máquina, com a ocupação (sem leitura, nada). */
  readonly jobs?: MachineJobs | undefined;
  /** As contas conectadas na máquina (sem leitura, nada). */
  readonly accounts?: readonly MachineAccount[] | undefined;
  /** O passo do encolhimento da barra: o que o quadro deixa de mostrar para caber. */
  readonly step?: Step;
}

/**
 * O quadro de uma máquina na barra de status: a CPU, a memória (usada e total) e o disco mais cheio,
 * cada um com a barrinha em pé na cor do estado; os testes e os sandboxes, com o em uso e o limite;
 * e a marca de cada conta conectada. Passar o mouse abre os detalhes: o uso, cada disco, os limites
 * com quantos esperam e as contas, no estado de cada uma. Nada antes da primeira leitura. Com
 * máquinas remotas ligadas, um quadro por máquina, com o ponto da conexão e o nome (a em foco, em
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
}: MachineProps): ReactElement | null {
  const text = useWording();
  const details: Details = { jobs, accounts };
  const shows = SHOWS[step];
  if (machine !== undefined) {
    const named = <Named details={details} machine={machine} usage={usage} />;
    if (bare)
      return (
        <Frame focused={machine.focused} layout="panel">
          {named}
        </Frame>
      );
    return (
      <Frame focused={machine.focused}>
        <Popover
          label={text.machineOf(machine.name)}
          trigger={<Badge details={details} machine={machine} shows={shows} usage={usage} />}
        >
          {named}
        </Popover>
      </Frame>
    );
  }
  if (usage === null) return null;
  return (
    <Frame>
      <Popover
        label={text.machine}
        trigger={<Meters details={details} shows={shows} usage={usage} />}
      >
        <Text inline>{text.machine}</Text>
        <Body details={details} usage={usage} />
      </Popover>
    </Frame>
  );
}
