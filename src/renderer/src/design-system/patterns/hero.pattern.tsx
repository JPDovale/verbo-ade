import type { ReactElement, ReactNode } from 'react';
import { Image } from '../primitives/image.primitive';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface HeroProps {
  readonly mark: string;
  readonly name: string;
  readonly title: ReactNode;
  readonly children?: ReactNode;
}

/** A abertura de uma tela: a marca, o nome, o título e, abaixo, o que vier. */
export function Hero({ mark, name, title, children }: HeroProps): ReactElement {
  return (
    <Stack gap="small">
      <Image description={name} size="mark" source={mark} />
      <Text size="small" tone="muted">
        {name}
      </Text>
      <Text size="title">{title}</Text>
      {children}
    </Stack>
  );
}
