import type { ReactElement } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useWording } from '../hooks/use-wording.hook';

/**
 * O começo de um chat novo, no centro da janela: o título e uma frase. Como ele vai rodar (o modelo,
 * o esforço, as aprovações e a conta) se escolhe na própria caixa de mensagem, e o chat só nasce com
 * a primeira mensagem.
 */
export function StarterComponent(): ReactElement {
  const wording = useWording();
  return (
    <Stack gap="tiny">
      <Text size="heading">{wording.starterTitle}</Text>
      <Text size="small" tone="faint">
        {wording.starterHint}
      </Text>
    </Stack>
  );
}
