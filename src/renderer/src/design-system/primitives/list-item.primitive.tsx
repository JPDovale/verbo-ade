import type { ReactElement, ReactNode } from 'react';

/** Um item de uma List, separado do próximo por uma borda. */
export function ListItem({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <li className="border-r border-border px-5 text-sm leading-none opacity-80 last:border-none">
      {children}
    </li>
  );
}
