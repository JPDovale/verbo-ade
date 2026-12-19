import type { ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { IconButton } from '../../../design-system/primitives/icon-button.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Switch } from '../../../design-system/primitives/switch.primitive';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import {
  isScheduled,
  type ArmScope,
  type Trigger,
  type TriggerRun,
} from '../../../../../shared/schemas/trigger.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useWording } from '../hooks/use-wording.hook';

export interface RowProps {
  readonly trigger: Trigger;
  /** O agente do gatilho, quando a linha mostra quem roda (na página das automações). */
  readonly agent?: Agent | undefined;
  /**
   * Liga ou desliga: o interruptor, nesta máquina (`machine`); o "desligar para você", `person`.
   * Contra um servidor de versão anterior (o gatilho sem `person`), sem o `scope`: lá só há a pessoa.
   */
  readonly onArm: (on: boolean, scope?: ArmScope) => void;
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

/**
 * Ligado para a pessoa, em qualquer máquina. Um servidor de versão anterior não manda o `person`: lá
 * só havia a porta da pessoa, e ela é o `armed`.
 */
function personOf(trigger: Trigger): boolean {
  return trigger.person ?? trigger.armed;
}

/**
 * Liga ou desliga com o escopo pedido; contra um servidor de versão anterior (o gatilho sem `person`),
 * que não conhece o `scope`, sem ele.
 */
function armOf(trigger: Trigger, onArm: RowProps['onArm']): (on: boolean, scope: ArmScope) => void {
  return trigger.person === undefined ? (on) => onArm(on) : onArm;
}

/**
 * O pé do gatilho: rodando, o próximo horário (ou nenhum, ou a fila) quando ligado nesta máquina,
 * ligado para a pessoa só nas outras, ou desligado para ela.
 */
function stateOf(
  trigger: Trigger,
  wording: ReturnType<typeof useWording>,
  date: (at: number) => string,
): string {
  if (trigger.running) return wording.running;
  if (!trigger.armed) return personOf(trigger) ? wording.elsewhere : wording.disarmed;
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

/** O rosto do agente que roda o gatilho, trabalhando enquanto ele roda. */
function Face({
  agent,
  running,
}: {
  readonly agent: Agent;
  readonly running: boolean;
}): ReactElement {
  return (
    <Avatar
      color={agent.avatar?.color ?? 'yellow'}
      seed={agent.slug}
      icon={agent.avatar?.icon}
      size="medium"
      state={running ? 'working' : undefined}
    />
  );
}

/** O desenho do gatilho: o rosto do agente (na página das automações) ou o tipo, aceso enquanto roda. */
function Leading({
  trigger,
  agent,
}: {
  readonly trigger: Trigger;
  readonly agent: Agent | undefined;
}): ReactElement {
  if (agent) return <Face agent={agent} running={trigger.running} />;
  return <IconTile accent={trigger.running} name={isScheduled(trigger) ? 'automations' : 'pull'} />;
}

/**
 * Um gatilho numa lista, num cartão: o rosto do agente (ou o tipo), o nome com o horário por extenso
 * e o fuso (ou a fila dos pull requests) e, à direita, o próximo horário (ou que ele está rodando), as
 * ações (disparar agora, editar, apagar) e o interruptor desta máquina (a em foco). Embaixo, a última
 * execução e, ligado para a pessoa, o "desligar para você em todas as máquinas".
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
  const arm = armOf(trigger, onArm);
  const last = trigger.runs[0];
  return (
    <ItemCard
      detail={whenOf(trigger, wording)}
      leading={<Leading agent={agent} trigger={trigger} />}
      title={trigger.name}
      trailing={
        <>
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
          <Switch label={wording.armed} on={trigger.armed} onChange={(on) => arm(on, 'machine')} />
        </>
      }
    >
      {last && <Last onOpen={onOpen} run={last} />}
      {personOf(trigger) && (
        <Button onPress={() => arm(false, 'person')} variant="quiet">
          {wording.disarmPerson}
        </Button>
      )}
    </ItemCard>
  );
}
