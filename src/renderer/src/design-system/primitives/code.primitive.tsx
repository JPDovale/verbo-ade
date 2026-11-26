import type { ReactElement, ReactNode } from 'react';

/** Um trecho de código no meio do texto (uma tecla, um comando). */
export function Code({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <code className="rounded-xs bg-surface-raised px-1.5 py-0.5 font-mono text-sm font-semibold">
      {children}
    </code>
  );
}
