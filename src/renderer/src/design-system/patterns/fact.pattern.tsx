import type { ReactElement, ReactNode } from 'react';
import { Spacer } from '../primitives/spacer.primitive';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface FactProps {
  /** O que o valor é, à esquerda e apagado. */
  readonly label: string;
  /** O valor, à direita (com um ponto de cor na frente, se houver). */
  readonly children: ReactNode;
  /** Um desenho antes do nome (o ponto de cor de uma legenda). */
  readonly leading?: ReactNode;
}

/** Uma linha de um painel de detalhes: o nome à esquerda e o valor encostado à direita. */
export function Fact({ label, children, leading }: FactProps): ReactElement {
  return (
    <Stack align="center" direction="row" gap="small">
      {leading}
      <Text inline size="small" tone="muted">
        {label}
      </Text>
      <Spacer />
      <Text inline size="small">
        {children}
      </Text>
    </Stack>
  );
}
