import type { ReactElement, ReactNode } from 'react';

/** Uma lista em linha, numa pílula (por exemplo, as versões do runtime). */
export function List({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <ul className="flex w-fit items-center overflow-hidden rounded-3xl bg-surface py-3 font-mono">
      {children}
    </ul>
  );
}
