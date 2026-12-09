import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { IconTile } from '../../../design-system/primitives/icon-tile.primitive';
import { ItemCard } from '../../../design-system/primitives/item-card.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
import { Segmented } from '../../../design-system/primitives/segmented.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger, TriggerFile } from '../../../../../shared/schemas/trigger.schema';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useDraft, type Mode, type TriggerDraft } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

const MODES: readonly Mode[] = ['hourly', 'daily', 'weekdays', 'weekly', 'custom', 'pulls'];

export interface EditorProps {
  /** O gatilho a editar; sem ele, um novo. */
  readonly trigger?: Trigger | undefined;
  /** Os agentes do projeto que podem rodar o gatilho (com um só, ele já vem escolhido). */
  readonly agents: readonly Agent[];
  /** Grava: o erro, se não deu (`null`, se deu). */
  readonly onSave: (file: TriggerFile) => Promise<string | null>;
  readonly onCancel: () => void;
  /** Um novo já começa na fila dos pull requests, com o nome de sempre dela. */
  readonly pulls?: boolean;
}

/** Um agente na escolha: o rosto e o nome. */
function face(agent: Agent): ReactElement {
  return (
    <Row>
      <Avatar
        color={agent.avatar?.color ?? 'yellow'}
        seed={agent.slug}
        icon={agent.avatar?.icon}
        size="mini"
      />
      <Text inline size="small">
        {agent.name}
      </Text>
    </Row>
  );
}

/** O agente do gatilho: a escolha entre os do projeto, com o rosto de cada um. */
function AgentChoice({
  agents,
  form,
}: {
  readonly agents: readonly Agent[];
  readonly form: TriggerDraft;
}): ReactElement {
  const wording = useWording();
  const chosen = agents.find((agent) => agent.slug === form.draft.agent);
  return (
    <Dropdown
      items={agents.map((agent) => ({ id: agent.slug, content: face(agent) }))}
      label={wording.agent}
      onChoose={(agent) => form.change({ agent })}
      selected={form.draft.agent}
      value={chosen ? face(chosen) : wording.agent}
    />
  );
}

/** O horário: os modos de sempre e, conforme o modo, a hora, o dia da semana ou a expressão. */
function When({ form }: { readonly form: TriggerDraft }): ReactElement {
  const wording = useWording();
  const { draft, change } = form;
  return (
    <Stack align="stretch" gap="small">
      <Segmented
        fill
        label={wording.when}
        onChoose={(id) => change({ mode: MODES.find((mode) => mode === id) ?? draft.mode })}
        options={MODES.map((mode) => ({ id: mode, name: wording.modes[mode] }))}
        selected={draft.mode}
      />
      {draft.mode === 'pulls' && (
        <>
          <Text size="small" tone="muted">
            {wording.pullsHint}
          </Text>
          <TextField
            label={wording.reviewers}
            onChange={(reviewers) => change({ reviewers })}
            value={draft.reviewers}
          />
          <TextField
            label={wording.bases}
            onChange={(bases) => change({ bases })}
            value={draft.bases}
          />
        </>
      )}
      {draft.mode === 'weekly' && (
        <Segmented
          fill
          label={wording.weekday}
          onChoose={(id) => change({ weekday: Number(id) })}
          options={wording.weekdays.map((day, weekday) => ({ id: String(weekday), name: day }))}
          selected={String(draft.weekday)}
        />
      )}
      {draft.mode !== 'pulls' && <Clock form={form} />}
    </Stack>
  );
}

/** A hora (ou a expressão, à mão) e o fuso de um gatilho de horário. */
function Clock({ form }: { readonly form: TriggerDraft }): ReactElement {
  const wording = useWording();
  const { draft, change } = form;
  return (
    <Stack direction="row" gap="small">
      {draft.mode === 'custom' ? (
        <TextField
          label={wording.cron}
          onChange={(custom) => change({ custom })}
          value={draft.custom}
        />
      ) : (
        draft.mode !== 'hourly' && (
          <TextField
            label={wording.time}
            onChange={(time) => change({ time })}
            value={draft.time}
          />
        )
      )}
      <TextField
        label={wording.timezone}
        onChange={(timezone) => change({ timezone })}
        value={draft.timezone}
      />
    </Stack>
  );
}

/** Os próximos horários da expressão, ou o problema dela. */
function Upcoming({ form }: { readonly form: TriggerDraft }): ReactElement | null {
  const wording = useWording();
  const formats = useFormats();
  const { preview } = form;
  if (form.draft.mode === 'pulls' || preview.status === 'loading') return null;
  if (preview.status === 'failed')
    return (
      <Text size="small" tone="danger">
        {preview.message}
      </Text>
    );
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="muted">
        {`${wording.upcoming} · ${form.cron}`}
      </Text>
      {preview.next.map((at) => (
        <Text key={at} numeric size="small" tone="faint">
          {formats.date(Date.parse(at))}
        </Text>
      ))}
    </Stack>
  );
}

/** O agente com que o formulário começa: o do gatilho ou o primeiro do projeto. */
function agentOf(trigger: Trigger | undefined, agents: readonly Agent[]): string {
  return trigger?.agent ?? agents[0]?.slug ?? '';
}

/** Um novo da fila dos pull requests já começa no modo dela, com o nome de sempre. */
function freshOf(pulls: boolean, name: string): { mode: 'pulls'; name: string } | undefined {
  return pulls ? { mode: 'pulls', name } : undefined;
}

/** O erro da última gravação, ou nada. */
function Failure({ error }: { readonly error: string | null }): ReactElement | null {
  if (error === null) return null;
  return (
    <Text size="small" tone="danger">
      {error}
    </Text>
  );
}

/**
 * O formulário de um gatilho, no lugar dele, num cartão aceso (nada de modal): o nome, o agente (quando há escolha), o
 * horário com a prévia dos próximos e o fuso, ou a fila dos pull requests abertos. Gravar escreve `.verbo/triggers/<slug>.yaml`.
 */
export function EditorComponent({
  trigger,
  agents,
  onSave,
  onCancel,
  pulls = false,
}: EditorProps): ReactElement {
  const wording = useWording();
  const form = useDraft(trigger, agentOf(trigger, agents), freshOf(pulls, wording.pullsName));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (): Promise<void> => {
    if (!form.file) return;
    setSaving(true);
    const failure = await onSave(form.file);
    setSaving(false);
    setError(failure);
  };
  return (
    <ItemCard
      leading={<IconTile name={form.draft.mode === 'pulls' ? 'pull' : 'automations'} />}
      open
      title={
        <TextField
          focused={trigger === undefined}
          label={wording.name}
          onChange={(name) => form.change({ name })}
          value={form.draft.name}
        />
      }
      trailing={agents.length > 1 && <AgentChoice agents={agents} form={form} />}
    >
      <When form={form} />
      <Upcoming form={form} />
      <Failure error={error} />
      <Row>
        <Spacer />
        <Button onPress={onCancel} variant="quiet">
          {wording.cancel}
        </Button>
        <Button disabled={!form.file || saving} onPress={() => void save()} variant="primary">
          {wording.save}
        </Button>
      </Row>
    </ItemCard>
  );
}
