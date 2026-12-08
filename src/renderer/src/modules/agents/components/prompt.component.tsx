import type { ReactElement, ReactNode } from 'react';
import { InputBox } from '../../../design-system/primitives/input-box.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { TextArea } from '../../../design-system/primitives/text-area.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O prompt de um agente, na edição dele, numa caixa como a de um chat: o título com quantas linhas
 * ele tem; acima da caixa, o que se abriu dela (a regra de cada ferramenta); dentro, o texto em
 * Markdown, ocupando a altura que sobra, e embaixo a linha de como ele roda; depois da caixa, os
 * avisos da conta.
 */
export function PromptComponent({
  value,
  onChange,
  controls,
  above,
  below,
}: {
  readonly value: string;
  readonly onChange: (prompt: string) => void;
  /** A linha de baixo da caixa: o modelo, o esforço, as permissões. */
  readonly controls: ReactNode;
  readonly above?: ReactNode;
  readonly below?: ReactNode;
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
      {above}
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
      {below}
    </Stack>
  );
}
