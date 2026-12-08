import type { ReactElement } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O prompt de um agente, na edição dele: o título com quantas linhas ele tem e, embaixo, o texto em
 * Markdown, em fonte monoespaçada, num campo que ocupa a altura que sobra da janela.
 */
export function PromptComponent({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (prompt: string) => void;
}): ReactElement {
  const text = useText();
  const wording = useWording();
  return (
    <Stack align="stretch" fill gap="small">
      <Stack direction="row" gap="small">
        <Text inline size="heading">
          {wording.promptTitle}
        </Text>
        <Text inline size="small" tone="faint">
          {wording.promptLines(value === '' ? 0 : value.split('\n').length)}
        </Text>
      </Stack>
      <TextArea
        label={text.prompt}
        onChange={onChange}
        placeholder={text.promptHint}
        value={value}
        variant="document"
      />
    </Stack>
  );
}
