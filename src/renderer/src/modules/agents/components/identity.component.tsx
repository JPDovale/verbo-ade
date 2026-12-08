import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { EditPress } from '../../../design-system/primitives/edit-press.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';
import { LookComponent } from './look.component';

/**
 * Quem o agente é, na edição dele: o rosto em destaque (pressioná-lo abre, logo abaixo, a escolha do
 * ícone e da cor), o nome, o codinome (que não muda) e a descrição, a linha que o cartão da galeria
 * mostra.
 */
export function IdentityComponent({
  editor,
  seed,
}: {
  readonly editor: DraftEditor;
  /** De quem é o jeito de piscar (o slug do agente). */
  readonly seed: string;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  const [looking, setLooking] = useState(false);
  const { draft } = editor;
  return (
    <Stack align="stretch" gap="medium">
      <Stack align="start" direction="row" gap="large" wrap>
        <EditPress
          label={wording.changeLook}
          onPress={() => setLooking(!looking)}
          pressed={looking}
        >
          <Avatar color={draft.color} icon={draft.icon} seed={seed} size="large" />
        </EditPress>
        <Stack align="stretch" fill gap="small">
          <Field title={text.agentName}>
            <TextField
              label={text.agentName}
              onChange={(name) => editor.change({ name })}
              size="large"
              value={draft.name}
            />
          </Field>
          {draft.codename !== '' && (
            <Text size="small" tone="faint">
              {`${text.codename}: ${draft.codename}`}
            </Text>
          )}
          <Field title={wording.description}>
            <TextField
              label={wording.description}
              onChange={(description) => editor.change({ description })}
              value={draft.description}
            />
            <Text size="small" tone="faint">
              {wording.descriptionHint}
            </Text>
          </Field>
        </Stack>
      </Stack>
      {looking && (
        <Stack align="stretch" gap="small">
          <LookComponent editor={editor} />
          <Stack direction="row" gap="small">
            <Button onPress={() => setLooking(false)}>{wording.lookDone}</Button>
          </Stack>
        </Stack>
      )}
    </Stack>
  );
}
