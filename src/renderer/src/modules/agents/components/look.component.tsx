import type { ReactElement } from 'react';
import { Field } from '../../../design-system/patterns/field.pattern';
import { Choice } from '../../../design-system/primitives/choice.primitive';
import { ColorChoice } from '../../../design-system/primitives/color-choice.primitive';
import { Mascot } from '../../../design-system/primitives/mascot.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { starColorSchema, starShapeSchema } from '../../../../../shared/schemas/star.schema';
import { useText } from '../../language/hooks/use-text.hook';
import type { DraftEditor } from '../hooks/use-draft.hook';

/**
 * A cara do agente novo, solta na tela: o formato (cada corpo desenhado na cor escolhida) e a cor
 * (círculos clicáveis).
 */
export function LookComponent({ editor }: { readonly editor: DraftEditor }): ReactElement {
  const text = useText();
  const { draft, change } = editor;
  return (
    <>
      <Field title={text.shape}>
        <Stack direction="row" gap="hair" wrap>
          {starShapeSchema.options.map((shape) => (
            <Choice
              key={shape}
              label={text.shapes[shape]}
              onPress={() => change({ shape })}
              pressed={shape === draft.shape}
            >
              <Mascot color={draft.color} shape={shape} />
            </Choice>
          ))}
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
