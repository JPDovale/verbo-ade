import type { ReactElement } from 'react';
import imagoMark from '../../../assets/imago.svg';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';

/** As boas-vindas: a marca e o nome do app, uma frase, e o botão de criar um agente. */
export function WelcomeComponent({ onCreate }: { readonly onCreate: () => void }): ReactElement {
  const text = useText();
  return (
    <Stack gap="medium">
      <Image description="Imago" size="hero" source={imagoMark} />
      <Stack gap="tiny">
        <Text size="heading">{text.welcomeTitle}</Text>
        <Text size="small" tone="faint">
          {text.welcomeHint}
        </Text>
      </Stack>
      <Button icon="add" onPress={onCreate} variant="primary">
        {text.createNewAgent}
      </Button>
    </Stack>
  );
}
