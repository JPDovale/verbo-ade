import type { ReactElement, ReactNode } from 'react';
import { InputBox } from '../../../design-system/primitives/input-box.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/**
 * O prompt de um agente, na edição dele, numa caixa como a de um chat: o texto em Markdown, ocupando
 * a altura toda, e embaixo a linha de como ele roda.
 */
export function PromptComponent({
  value,
  onChange,
  controls,
}: {
  readonly value: string;
  readonly onChange: (prompt: string) => void;
  /** A linha de baixo da caixa: o modelo, o esforço, as permissões. */
  readonly controls: ReactNode;
}): ReactElement {
  const text = useText();
  return (
    <InputBox fill>
      <TextArea
        label={text.prompt}
        onChange={onChange}
        placeholder={text.promptHint}
        value={value}
        variant="sheet"
      />
      <Stack direction="row" gap="hair" wrap>
        {controls}
      </Stack>
    </InputBox>
  );
}
