import type { ReactElement, ReactNode } from 'react';
import { Stack } from '../../../design-system/primitives/stack.primitive';
import { Text } from '../../../design-system/primitives/text.primitive';

/**
 * Um número com a marca do que ele conta ao lado (um ícone, um ponto de estado), nas linhas da barra
 * lateral que resumem o que anda num projeto: os testes, os sandboxes.
 */
export function CountComponent({
  mark,
  value,
  widest,
}: {
  readonly mark: ReactNode;
  readonly value: string;
  /** O valor mais largo que o número pode ter: ele ocupa sempre essa largura, e nada ao lado anda. */
  readonly widest?: string | undefined;
}): ReactElement {
  return (
    <Stack align="center" direction="row" gap="hair">
      {mark}
      <Text align="start" inline numeric size="small" tone="faint" widest={widest}>
        {value}
      </Text>
    </Stack>
  );
}
