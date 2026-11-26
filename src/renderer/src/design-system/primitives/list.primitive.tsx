import type { ReactElement, ReactNode } from 'react';

/** Uma lista em linha, numa barra translúcida (por exemplo, as versões do runtime). */
export function List({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <ul className="absolute bottom-8 flex items-center overflow-hidden rounded-3xl bg-surface py-4 font-mono backdrop-blur-xl max-md:hidden">
      {children}
    </ul>
  );
}
