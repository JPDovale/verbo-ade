import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Checkbox } from '../../../design-system/primitives/checkbox.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import {
  isScheduled,
  type Trigger,
  type TriggerRun,
} from '../../../../../shared/schemas/trigger.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface RowProps {
  readonly trigger: Trigger;
  /** O agente do gatilho, quando a linha mostra quem roda (na página das automações). */
  readonly agent?: Agent | undefined;
  readonly onArm: (on: boolean) => void;
  readonly onFire: () => void;
  readonly onEdit: () => void;
  readonly onRemove: () => void;
  /** Abre o chat de uma execução. */
  readonly onOpen: (chat: string) => void;
}

/** A última execução: quando, se atrasou ou foi à mão, o erro e o atalho para o chat dela. */
function Last({
  run,
  onOpen,
}: {
  readonly run: TriggerRun;
  readonly onOpen: (chat: string) => void;
}): ReactElement {
  const wording = useWording();
  const formats = useFormats();
  const marks = [run.late && wording.late, run.manual && wording.manual].filter(Boolean);
  const when = `${formats.date(Date.parse(run.at))}${marks.length > 0 ? ` (${marks.join(', ')})` : ''}`;
  const { chat, pull } = run;
  return (
    <Stack direction="row" gap="small" wrap>
      <Text inline numeric size="small" tone="faint">
        {wording.last(when)}
      </Text>
      {pull !== undefined && (
        <Text inline numeric size="small" tone="muted">
          {wording.pullRun(pull.number, pull.title)}
        </Text>
      )}
      {run.error !== undefined && (
        <Text inline size="small" tone="danger">
          {run.error}
        </Text>
      )}
      {chat !== null && (
        <Button onPress={() => onOpen(chat)} variant="quiet">
          {wording.openRun}
        </Button>
      )}
    </Stack>
  );
}

/** O pé do gatilho: rodando, o próximo horário (ou nenhum, ou a fila) quando ligado, ou desligado. */
function stateOf(
  trigger: Trigger,
  wording: ReturnType<typeof useWording>,
  date: (at: number) => string,
): string {
  if (trigger.running) return wording.running;
  if (!trigger.armed) return wording.disarmed;
  if (!isScheduled(trigger)) return wording.watching;
  return trigger.next === null ? wording.noNext : wording.next(date(Date.parse(trigger.next)));
}

/** Quando o gatilho dispara, por extenso: o horário e o fuso, ou a fila dos pull requests. */
function whenOf(trigger: Trigger, wording: ReturnType<typeof useWording>): string {
  return isScheduled(trigger)
    ? `${wording.schedule(trigger.cron)} · ${trigger.timezone}`
    : [
        trigger.bases === undefined
          ? wording.pullsSummary
          : wording.pullsInto(trigger.bases.join(', ')),
        trigger.reviewers.join(', '),
      ].join(' · ');
}

/** O mascote do agente que roda o gatilho, trabalhando enquanto ele roda. */
function Face({
  agent,
  running,
}: {
  readonly agent: Agent;
  readonly running: boolean;
}): ReactElement {
  return (
    <Mascot
      color={agent.avatar?.color ?? 'yellow'}
      seed={agent.slug}
      shape={agent.avatar?.shape ?? 'classic'}
      size="mini"
      state={running ? 'working' : undefined}
    />
  );
}

/**
 * Um gatilho numa lista: ligado ou não para a pessoa, o nome, o horário por extenso e o fuso (ou a
 * fila dos pull requests), o próximo horário (ou que ele está rodando), a última execução (com o pull
 * request dela) e as ações: disparar agora, editar e apagar.
 */
export function RowComponent({
  trigger,
  agent,
  onArm,
  onFire,
  onEdit,
  onRemove,
  onOpen,
}: RowProps): ReactElement {
  const wording = useWording();
  const formats = useFormats();
  const state = stateOf(trigger, wording, formats.date);
  const last = trigger.runs[0];
  return (
    <Stack align="stretch" gap="tiny">
      <Stack direction="row" gap="small">
        <Checkbox
          checked={trigger.armed}
          label={trigger.armed ? wording.armed : wording.disarmed}
          onChange={onArm}
        />
        {agent && <Face agent={agent} running={trigger.running} />}
        <Stack align="start" fill gap="none">
          <Text inline>{trigger.name}</Text>
          <Text inline size="small" tone="muted">
            {whenOf(trigger, wording)}
          </Text>
        </Stack>
        <Spacer />
        <Text inline numeric size="small" tone={trigger.armed ? 'muted' : 'faint'}>
          {state}
        </Text>
        <IconButton
          disabled={trigger.running}
          icon="test"
          label={wording.fireNow(trigger.name)}
          onPress={onFire}
          shape="small"
        />
        <IconButton
          icon="edit"
          label={wording.editTrigger(trigger.name)}
          onPress={onEdit}
          shape="small"
        />
        <IconButton
          icon="remove"
          label={wording.removeTrigger(trigger.name)}
          onPress={onRemove}
          shape="small"
          tone="danger"
        />
      </Stack>
      {last && <Last onOpen={onOpen} run={last} />}
    </Stack>
  );
}
