import type { ReactElement, ReactNode } from 'react';
import { Stack } from '../primitives/stack.primitive';
import { Text } from '../primitives/text.primitive';

export interface SectionHeaderProps {
  readonly title: string;
  readonly children?: ReactNode;
}

/** O topo de uma seção: o título e, abaixo, o que ela é. */
export function SectionHeader({ title, children }: SectionHeaderProps): ReactElement {
  return (
    <Stack align="start" gap="small">
      <Text size="heading">{title}</Text>
      {children && (
        <Text size="small" tone="muted">
          {children}
        </Text>
      )}
    </Stack>
  );
}
