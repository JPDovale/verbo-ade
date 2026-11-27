import type { ReactElement, ReactNode } from 'react';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface FieldProps {
  readonly title: string;
  /** O controle (um campo, um grupo de escolhas), abaixo do título, na largura toda. */
  readonly children: ReactNode;
}

/** Um campo de formulário: o título pequeno em cima e o controle embaixo. */
export function Field({ title, children }: FieldProps): ReactElement {
  return (
    <Stack align="stretch" gap="tiny">
      <Text size="small" tone="muted">
        {title}
      </Text>
      {children}
    </Stack>
  );
}
