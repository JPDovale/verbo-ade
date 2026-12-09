import type { ReactElement, ReactNode } from 'react';
import { Spacer } from '../primitives/spacer.primitive';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface FieldProps {
  readonly title: string;
  /** O controle (um campo, um grupo de escolhas), abaixo do título, na largura toda. */
  readonly children: ReactNode;
  /** Uma escolha pequena na linha do título, à direita (as rodadas dos evals). */
  readonly action?: ReactNode;
}

/** Um campo de formulário: o título pequeno em cima (com uma escolha à direita) e o controle embaixo. */
export function Field({ title, children, action }: FieldProps): ReactElement {
  return (
    <Stack align="stretch" gap="tiny">
      {action ? (
        <Stack direction="row" gap="small">
          <Text inline size="small" tone="muted">
            {title}
          </Text>
          <Spacer />
          {action}
        </Stack>
      ) : (
        <Text size="small" tone="muted">
          {title}
        </Text>
      )}
      {children}
    </Stack>
  );
}
