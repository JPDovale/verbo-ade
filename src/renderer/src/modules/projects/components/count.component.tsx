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
}: {
  readonly mark: ReactNode;
  readonly value: string;
}): ReactElement {
  return (
    <Stack align="center" direction="row" gap="hair">
      {mark}
      <Text inline numeric size="small" tone="faint">
        {value}
      </Text>
    </Stack>
  );
}
