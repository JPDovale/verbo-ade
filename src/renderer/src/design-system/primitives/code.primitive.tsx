import type { ReactElement, ReactNode } from 'react';

/** Um trecho de código no meio do texto (um caminho, um comando). */
export function Code({ children }: { readonly children: ReactNode }): ReactElement {
  return <code className="rounded bg-surface px-1 py-0.5 font-mono text-xs">{children}</code>;
}
