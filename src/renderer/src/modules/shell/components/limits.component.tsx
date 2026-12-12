import type { ReactElement } from 'react';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { Meter } from '../../../design-system/primitives/meter.primitive';
import { Popover } from '../../../design-system/primitives/popover.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { CountComponent } from '../../projects/components/count.component';
import type { Limit, LimitKind, Occupancy } from '../hooks/use-occupancy.hook';
import { useWording, type Wording } from '../hooks/use-wording.hook';

/** Os limites, na ordem da barra: os testes, os sandboxes e os comandos. */
const KINDS: readonly LimitKind[] = ['tests', 'sandboxes', 'commands'];

/** O ícone de cada limite, o mesmo do item dele na barra. */
const ICONS = { tests: 'lab', sandboxes: 'sandbox', commands: 'queued' } as const;

/** O tom de um limite: há vaga, a máquina está cheia, ou o limite baixou com trabalhos no ar. */
type Tone = 'ok' | 'warning' | 'limited';

/** A cor do ícone em cada tom, a mesma da barra dos detalhes. */
const ICON_TONES = { ok: 'positive', warning: 'accent', limited: 'danger' } as const;

/** Um em uso de dois dígitos: o mais largo que os números guardam (de 0 a 99, a mesma largura). */
const TWO_DIGITS = 99;

/** Compara o em uso com o limite: sem limite (ou sem contagem), sempre há vaga. */
function toneOf({ limit, occupancy }: Limit): Tone {
  if (limit === null || occupancy === null) return 'ok';
  if (occupancy.running > limit) return 'limited';
  return occupancy.running === limit ? 'warning' : 'ok';
}

/** O uso de um limite por extenso: quantos em uso, de quantos; sem contagem, só o limite. */
function usageOf({ limit, occupancy }: Limit, text: Wording): string {
  if (occupancy === null) return limit === null ? text.unlimited : text.limitOnly(limit);
  if (limit === null) return text.inUseUnlimited(occupancy.running);
  return text.inUseOf(occupancy.running, limit);
}

/** O em uso no botão, do limite (sem limite, só o em uso). */
function markOf(count: string, limit: number | null): string {
  return limit === null ? count : `${count}/${String(limit)}`;
}

/**
 * Um limite no botão: o ícone no tom dele e o em uso, do limite (sem limite, só o em uso), na largura
 * de um em uso de dois dígitos.
 */
function Mark({ kind, limit }: { readonly kind: LimitKind; readonly limit: Limit }): ReactElement {
  const text = useWording();
  const count = limit.occupancy === null ? text.unread : String(limit.occupancy.running);
  return (
    <CountComponent
      mark={<Icon name={ICONS[kind]} size="tiny" tone={ICON_TONES[toneOf(limit)]} />}
      value={markOf(count, limit.limit)}
      widest={markOf(String(TWO_DIGITS), limit.limit)}
    />
  );
}

/**
 * Um limite nos detalhes: o ícone, o nome e o uso; com limite e contagem, a barra no mesmo tom do
 * botão; e quantos esperam, se algum.
 */
function Line({ kind, limit }: { readonly kind: LimitKind; readonly limit: Limit }): ReactElement {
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
          widest={usageOf({ ...limit, occupancy: { running: TWO_DIGITS, queued: 0 } }, text)}
        >
          {usageOf(limit, text)}
        </Text>
      </Stack>
      {occupancy !== null && limit.limit !== null && (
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

/**
 * Os limites da máquina na barra de status, ao lado do uso dela: para as execuções de testes, os
 * sandboxes no ar e os comandos da fila, quantos estão em uso, do limite, no tom de cada um; passar o
 * mouse abre os detalhes, com quantos esperam na fila. Tudo somando todos os projetos. Nada antes da
 * primeira leitura dos limites.
 */
export function LimitsComponent({
  occupancy,
}: {
  readonly occupancy: Occupancy | null;
}): ReactElement | null {
  const text = useWording();
  if (occupancy === null) return null;
  const { tests, sandboxes, commands } = occupancy;
  return (
    <Popover
      label={text.limitsSpoken(
        usageOf(tests, text),
        usageOf(sandboxes, text),
        usageOf(commands, text),
      )}
      trigger={KINDS.map((kind) => (
        <Mark key={kind} kind={kind} limit={occupancy[kind]} />
      ))}
    >
      <Stack align="stretch" gap="hair">
        <Text inline>{text.limits}</Text>
        <Text size="small" tone="faint">
          {text.limitsSummed}
        </Text>
      </Stack>
      {KINDS.map((kind) => (
        <Line key={kind} kind={kind} limit={occupancy[kind]} />
      ))}
    </Popover>
  );
}
