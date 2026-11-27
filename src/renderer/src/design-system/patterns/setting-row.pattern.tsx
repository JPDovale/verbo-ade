import type { ReactElement, ReactNode } from 'react';
import { Row } from '../primitives/row.primitive';
import { Spacer } from '../primitives/spacer.primitive';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface SettingRowProps {
  readonly title: string;
  /** Uma frase curta, abaixo do título, sobre o que a preferência muda. */
  readonly description: string;
  /** O controle da preferência, no canto direito. */
  readonly children: ReactNode;
}

/** Uma preferência numa linha de Card: o título e a frase à esquerda, o controle à direita. */
export function SettingRow({ title, description, children }: SettingRowProps): ReactElement {
  return (
    <Row>
      <Stack align="start" gap="none">
        <Text inline size="small">
          {title}
        </Text>
        <Text inline size="small" tone="faint">
          {description}
        </Text>
      </Stack>
      <Spacer />
      {children}
    </Row>
  );
}
