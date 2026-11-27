import type { ReactElement, ReactNode } from 'react';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface SectionHeaderProps {
  readonly title: string;
  /** Uma linha curta abaixo do título (opcional). */
  readonly children?: ReactNode;
}

/** O topo de uma seção: o título e, se precisar, uma linha abaixo. */
export function SectionHeader({ title, children }: SectionHeaderProps): ReactElement {
  return (
    <Stack align="start" gap="tiny">
      <Text size="heading">{title}</Text>
      {children && (
        <Text size="small" tone="faint">
          {children}
        </Text>
      )}
    </Stack>
  );
}
