import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { MachineJob, MachineJobKind } from '../../../../../shared/schemas/remote.schema';
import { CountComponent } from '../../projects/components/count.component';
import { useWording } from '../hooks/use-wording.hook';

/** O ícone de cada limite, o mesmo do item dele na barra. */
const ICONS = { tests: 'lab', sandboxes: 'sandbox', commands: 'queued' } as const;

/** O tom de um limite: há vaga, a máquina está cheia, ou o limite baixou com trabalhos no ar. */
type Tone = 'ok' | 'warning' | 'limited';

/** A cor do ícone em cada tom, a mesma da barra dos detalhes. */
const ICON_TONES = { ok: 'positive', warning: 'accent', limited: 'danger' } as const;

/** Um em uso de dois dígitos: o mais largo que os números guardam (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

/** Compara o em uso com o limite: sem limite (ou sem o limite lido, ou sem contagem), sempre há vaga. */
function toneOf({ limit, occupancy }: MachineJob): Tone {
  if (typeof limit !== 'number' || occupancy === null) return 'ok';
  if (occupancy.running > limit) return 'limited';
  return occupancy.running === limit ? 'warning' : 'ok';
}

/** O em uso no botão, do limite (sem limite, só o em uso; sem o limite lido, o traço no lugar dele). */
function markOf(count: string, limit: number | null | undefined, unread: string): string {
  if (limit === null) return count;
  return `${count}/${limit === undefined ? unread : String(limit)}`;
}

/**
 * Um limite no botão: o ícone no tom dele e o em uso, do limite (sem limite, ou sem o máximo, só o
 * em uso; sem o limite lido, `1/–`), na largura de um em uso de dois dígitos.
 */
function Mark({
  kind,
  limit,
  max,
}: {
  readonly kind: MachineJobKind;
  readonly limit: MachineJob;
  readonly max: boolean;
}): ReactElement {
  const text = useWording();
  const count = limit.occupancy === null ? text.unread : String(limit.occupancy.running);
  const shown = max ? limit.limit : null;
  return (
    <CountComponent
      mark={<Icon name={ICONS[kind]} size="tiny" tone={ICON_TONES[toneOf(limit)]} />}
      value={markOf(count, shown, text.unread)}
      widest={markOf(String(TWO_DIGITS), shown, text.unread)}
    />
  );
}

/**
 * Um limite nos detalhes: o ícone, o nome e o uso (na largura de um em uso de dois dígitos); com
 * limite e contagem, a barra no mesmo tom do botão; e quantos esperam, se algum.
 */
function Line({
  kind,
  limit,
}: {
  readonly kind: MachineJobKind;
  readonly limit: MachineJob;
}): ReactElement {
  const text = useWording();
  const tone = toneOf(limit);
  const { occupancy } = limit;
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Icon name={ICONS[kind]} size="small" tone={ICON_TONES[tone]} />
        <Text inline size="small">
          {text.limitKinds[kind]}
        </Text>
        <Spacer />
        <Text
          inline
          size="small"
          tone="muted"
          widest={text.limitUsage({ ...limit, occupancy: { running: TWO_DIGITS, queued: 0 } })}
        >
          {text.limitUsage(limit)}
        </Text>
      </Stack>
      {occupancy !== null && typeof limit.limit === 'number' && (
        <Meter tone={tone} used={Math.min(100, (occupancy.running / limit.limit) * 100)} />
      )}
      {occupancy !== null && occupancy.queued > 0 && (
        <Text size="small" tone="faint">
          {text.queuedCount(occupancy.queued)}
        </Text>
      )}
    </Stack>
  );
}

export interface LimitProps {
  readonly kind: MachineJobKind;
  readonly limit: MachineJob;
  /** Na barra (o ícone e o em uso, do limite) ou nos detalhes (a linha com o nome, o uso e a barra). */
  readonly place?: 'bar' | 'details';
  /** Na barra, com o máximo do limite (`1/2`); sem ele (um quadro encolhido), só o em uso. */
  readonly max?: boolean;
}

/**
 * Um limite da máquina (as execuções de testes, os sandboxes no ar ou os comandos da fila), somando
 * todos os projetos: na barra, o ícone no tom dele e quantos estão em uso, do limite; nos detalhes,
 * o nome, o uso, a barra no mesmo tom e quantos esperam.
 */
export function LimitComponent({
  kind,
  limit,
  place = 'bar',
  max = true,
}: LimitProps): ReactElement {
  return place === 'bar' ? (
    <Mark kind={kind} limit={limit} max={max} />
  ) : (
    <Line kind={kind} limit={limit} />
  );
}
