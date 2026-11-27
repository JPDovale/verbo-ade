import type { ReactElement, ReactNode } from 'react';

/** Um item de uma List. */
export function ListItem({ children }: { readonly children: ReactNode }): ReactElement {
  return <li>{children}</li>;
}
