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
  /**
   * Com um texto que pode ser comprido (uma branch, um caminho): o título e a frase cortam na largura
   * da linha, inteiros ao passar o mouse; pelo fim (`end`) ou pelo começo, com o fim à vista
   * (`start`, um caminho). Sem ele, eles têm a largura do texto.
   */
  readonly cut?: 'end' | 'start' | undefined;
}

/** Uma preferência numa linha de Card: o título e a frase à esquerda, o controle à direita. */
export function SettingRow({ title, description, children, cut }: SettingRowProps): ReactElement {
  const cuts = cut !== undefined;
  return (
    <Row>
      <Stack align={cuts ? 'stretch' : 'start'} fill={cuts} gap="none">
        <Text inline size="small" whole={cuts}>
          {title}
        </Text>
        <Text inline size="small" tail={cut === 'start'} tone="faint" whole={cuts}>
          {description}
        </Text>
      </Stack>
      {/* Cortando, a coluna da esquerda já ocupa o que sobra. */}
      {!cuts && <Spacer />}
      {children}
    </Row>
  );
}
