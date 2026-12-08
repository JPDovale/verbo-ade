import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Avatar } from '../../../design-system/primitives/avatar.primitive';
import { Button } from '../../../design-system/primitives/button.primitive';
import { ColorChoice } from '../../../design-system/primitives/color-choice.primitive';
import { EditPress } from '../../../design-system/primitives/edit-press.primitive';
import { GlyphGrid } from '../../../design-system/primitives/glyph-grid.primitive';
import { SearchField } from '../../../design-system/primitives/search-field.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Surface } from '../../../design-system/primitives/surface.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { SUGGESTED_AGENT_ICONS, starColorSchema } from '../../../../../shared/schemas/star.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * A escolha do rosto, aberta logo abaixo do nome: a busca entre os ícones do Lucide e o "Pronto"
 * numa linha, a grade densa dos ícones (na cor do agente) e a linha das cores.
 */
function Look({
  editor,
  onDone,
}: {
  readonly editor: DraftEditor;
  readonly onDone: () => void;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  const [query, setQuery] = useState('');
  const { draft, change } = editor;
  return (
    <Surface>
      <Stack direction="row" gap="small">
        <SearchField label={wording.iconSearch} onChange={setQuery} value={query} />
        <Button onPress={onDone} variant="secondary">
          {wording.lookDone}
        </Button>
      </Stack>
      <GlyphGrid
        chosen={draft.icon}
        color={draft.color}
        empty={
          <Text size="small" tone="faint">
            {text.noIcons}
          </Text>
        }
        onChoose={(icon) => change({ icon })}
        query={query}
        suggested={SUGGESTED_AGENT_ICONS}
      />
      <Stack direction="row" gap="small" wrap>
        <Text inline size="small" tone="muted">
          {text.color}
        </Text>
        {starColorSchema.options.map((color) => (
          <ColorChoice
            color={color}
            key={color}
            label={text.colors[color]}
            onPress={() => change({ color })}
            pressed={color === draft.color}
          />
        ))}
      </Stack>
    </Surface>
  );
}

/**
 * Quem o agente é, no topo da edição dele: o rosto (pressioná-lo abre, logo abaixo, a escolha do
 * ícone e da cor) ao lado do nome, grande, e da descrição, a linha que o cartão da galeria mostra.
 */
export function IdentityComponent({
  editor,
  seed,
}: {
  readonly editor: DraftEditor;
  /** De quem é o jeito de piscar (o slug do agente). */
  readonly seed: string;
}): ReactElement {
  const wording = useWording();
  const [looking, setLooking] = useState(false);
  const { draft } = editor;
  return (
    <Stack align="stretch" gap="medium">
      <Stack align="start" direction="row" gap="medium">
        <EditPress
          label={wording.changeLook}
          onPress={() => setLooking(!looking)}
          pressed={looking}
        >
          <Avatar color={draft.color} icon={draft.icon} seed={seed} size="face" />
        </EditPress>
        <Stack align="stretch" fill gap="small">
          <Field title={wording.name}>
            <TextField
              label={wording.name}
              onChange={(name) => editor.change({ name })}
              size="title"
              value={draft.name}
            />
          </Field>
          <Field title={wording.description}>
            <TextField
              label={wording.description}
              onChange={(description) => editor.change({ description })}
              value={draft.description}
            />
          </Field>
        </Stack>
      </Stack>
      {looking && <Look editor={editor} onDone={() => setLooking(false)} />}
    </Stack>
  );
}
