import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { SectionHeader } from '../../../design-system/patterns/section-header.pattern';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Spacer } from '../../../design-system/primitives/spacer.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { PlanEditor } from '../hooks/use-plan.hook';
import { FlowComponent } from './flow.component';
import { MembersComponent } from './members.component';

export interface EditorProps {
  readonly agents: readonly Agent[];
  readonly editor: PlanEditor;
  /** A primeira sala: o título convida, e não há para onde cancelar. */
  readonly first: boolean;
  /** Grava a sala: o erro, se não deu (a tela fica e o mostra). */
  readonly onCreate: (room: Room) => Promise<AppError | undefined>;
  readonly onCancel: () => void;
}

/**
 * A criação de uma sala, na própria tela: o nome, a missão, os agentes (e quem lidera) e o fluxo
 * entre eles, e criar (ou cancelar).
 */
export function EditorComponent({
  agents,
  editor,
  first,
  onCreate,
  onCancel,
}: EditorProps): ReactElement {
  const text = useText();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { plan, room } = editor;
  const submit = (): void => {
    if (plan.members.length === 0) {
      setError(text.roomNeedsAgent);
      return;
    }
    if (!room) return;
    setSaving(true);
    void onCreate(room).then((failure) => {
      setSaving(false);
      setError(failure?.message ?? '');
    });
  };
  return (
    <>
      <SectionHeader title={first ? text.firstRoom : text.newRoom}>{text.roomHint}</SectionHeader>
      <Field title={text.roomName}>
        <TextField
          focused
          label={text.roomName}
          onChange={(name) => editor.change({ name })}
          value={plan.name}
        />
      </Field>
      {editor.taken && (
        <Text size="small" tone="danger">
          {text.roomTaken}
        </Text>
      )}
      <Field title={text.brief}>
        <TextArea
          label={text.brief}
          onChange={(brief) => editor.change({ brief })}
          placeholder={text.briefHint}
          value={plan.brief}
        />
      </Field>
      <MembersComponent agents={agents} editor={editor} />
      <FlowComponent agents={agents} editor={editor} />
      {error !== '' && (
        <Text size="small" tone="danger">
          {error}
        </Text>
      )}
      <Stack direction="row" gap="small">
        <Spacer />
        {!first && <Button onPress={onCancel}>{text.cancel}</Button>}
        <Button
          disabled={plan.name.trim() === '' || editor.taken || saving}
          icon="add"
          onPress={submit}
          variant="primary"
        >
          {text.createRoom}
        </Button>
      </Stack>
    </>
  );
}
