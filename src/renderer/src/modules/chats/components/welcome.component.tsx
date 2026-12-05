import type { ReactElement } from 'react';
import verboMark from '../../../assets/verbo.svg';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';
import { useWording } from '../hooks/use-wording.hook';

/**
 * As boas-vindas dos chats sem nenhum provedor conectado: a marca, uma frase e o botão que leva às
 * conexões. Sem provedor não há caixa de mensagem, só isto.
 */
export function WelcomeComponent({ onConnect }: { readonly onConnect: () => void }): ReactElement {
  const wording = useWording();
  const text = useText();
  return (
    <Stack gap="medium">
      <Image description={text.product} size="hero" source={verboMark} />
      <Stack gap="tiny">
        <Text size="heading">{wording.welcomeTitle}</Text>
        <Text size="small" tone="faint">
          {wording.welcomeHint}
        </Text>
      </Stack>
      <Button icon="connections" onPress={onConnect} variant="primary">
        {wording.connect}
      </Button>
    </Stack>
  );
}
