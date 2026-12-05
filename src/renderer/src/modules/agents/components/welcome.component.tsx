import type { ReactElement } from 'react';
import verboMark from '../../../assets/verbo.svg';
import { Button } from '../../../design-system/primitives/button.primitive';
import { Image } from '../../../design-system/primitives/image.primitive';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';
import { useText } from '../../language/hooks/use-text.hook';

export interface WelcomeProps {
  /** Há uma conta conectada; sem nenhuma, o único caminho é conectar uma. */
  readonly connected?: boolean;
  readonly onCreate: () => void;
  /** Começa um chat (sem isto, só o botão de criar um agente). */
  readonly onChat?: (() => void) | undefined;
  /** Leva às conexões das configurações. */
  readonly onConnect?: (() => void) | undefined;
}

/**
 * As boas-vindas: a marca e o nome do app, uma frase e o que fazer. Sem conta conectada, o botão de
 * conectar uma; com conta, o de criar um agente e o de começar um chat.
 */
export function WelcomeComponent({
  connected = true,
  onCreate,
  onChat,
  onConnect,
}: WelcomeProps): ReactElement {
  const text = useText();
  return (
    <Stack gap="medium">
      <Image description={text.product} size="hero" source={verboMark} />
      <Stack gap="tiny">
        <Text size="heading">{text.welcomeTitle}</Text>
        <Text size="small" tone="faint">
          {connected ? text.welcomeHint : text.welcomeConnectHint}
        </Text>
      </Stack>
      {connected ? (
        <Stack direction="row" gap="small">
          <Button icon="add" onPress={onCreate} variant="primary">
            {text.createNewAgent}
          </Button>
          {onChat && (
            <Button icon="chats" onPress={onChat}>
              {text.newChat}
            </Button>
          )}
        </Stack>
      ) : (
        <Button icon="connections" onPress={() => onConnect?.()} variant="primary">
          {text.connectAccount}
        </Button>
      )}
    </Stack>
  );
}
