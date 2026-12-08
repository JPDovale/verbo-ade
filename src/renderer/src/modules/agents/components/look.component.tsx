import { useState, type ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { ColorChoice } from '../../../design-system/primitives/color-choice.primitive';
import { GlyphGrid } from '../../../design-system/primitives/glyph-grid.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextField } from '../../../design-system/primitives/text-field.primitive';
import { SUGGESTED_AGENT_ICONS, starColorSchema } from '../../../../../shared/schemas/star.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

/**
 * A cara do agente novo, solta na tela: o ícone (os sugeridos ou os que a busca acha entre todos os
 * do Lucide, desenhados na cor escolhida) e a cor (círculos clicáveis).
 */
export function LookComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const text = useText();
  const [query, setQuery] = useState('');
  const { draft, change } = editor;
  return (
    <>
      <Field title={text.icon}>
        <Stack align="stretch" gap="small">
          <TextField label={text.iconSearch} onChange={setQuery} value={query} />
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
        </Stack>
      </Field>
      <Field title={text.color}>
        <Stack direction="row" gap="small" wrap>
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
      </Field>
    </>
  );
}
