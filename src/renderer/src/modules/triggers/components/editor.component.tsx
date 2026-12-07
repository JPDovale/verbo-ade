import { useState, type ReactElement } from 'react';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { Dropdown } from '../../../design-system/primitives/dropdown.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Row } from '../../../design-system/primitives/row.primitive';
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

/** Um agente na escolha: o mascote e o nome. */
function face(agent: Agent): ReactElement {
  return (
    <Row>
      <Mascot
        color={agent.avatar?.color ?? 'yellow'}
        seed={agent.slug}
        shape={agent.avatar?.shape ?? 'classic'}
        size="mini"
      />
      <Text inline size="small">
        {agent.name}
      </Text>
    </Row>
  );
}

/** O agente do gatilho: a escolha entre os do projeto, com o mascote de cada um. */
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
      <Stack direction="row" gap="tiny" wrap>
        {MODES.map((mode) => (
          <Choice
            key={mode}
            label={wording.modes[mode]}
            onPress={() => change({ mode })}
            pressed={draft.mode === mode}
          >
            {wording.modes[mode]}
          </Choice>
        ))}
      </Stack>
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
        <Stack direction="row" gap="tiny" wrap>
          {wording.weekdays.map((day, weekday) => (
            <Choice
              key={day}
              label={day}
              onPress={() => change({ weekday })}
              pressed={draft.weekday === weekday}
            >
              {day}
            </Choice>
          ))}
        </Stack>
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
    <>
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
    </>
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

/**
 * O formulário de um gatilho, no lugar dele (nada de modal): o nome, o agente (quando há escolha), o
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
  const fresh = pulls ? { mode: 'pulls' as const, name: wording.pullsName } : undefined;
  const form = useDraft(trigger, trigger?.agent ?? agents[0]?.slug ?? '', fresh);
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
    <Stack align="stretch" gap="small">
      <Stack direction="row" gap="small">
        <TextField
          label={wording.name}
          onChange={(name) => form.change({ name })}
          value={form.draft.name}
        />
        {agents.length > 1 && <AgentChoice agents={agents} form={form} />}
      </Stack>
      <When form={form} />
      <Upcoming form={form} />
      {error !== null && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <Row>
        <Spacer />
        <Button onPress={onCancel} variant="quiet">
          {wording.cancel}
        </Button>
        <Button disabled={!form.file || saving} onPress={() => void save()} variant="primary">
          {wording.save}
        </Button>
      </Row>
    </Stack>
  );
}
