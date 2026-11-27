import type { ReactElement, ReactNode } from 'react';

/** Uma lista discreta, um item por linha (por exemplo, as versões do runtime). */
export function List({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <ul className="flex flex-col gap-0.5 px-2 py-1 font-mono text-xs text-faint">{children}</ul>
  );
}
