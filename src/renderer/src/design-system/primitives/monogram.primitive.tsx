import type { ReactElement } from 'react';

/** A inicial de um nome num quadradinho (um servidor MCP do catálogo, sem logotipo). */
export function Monogram({ name }: { readonly name: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-line text-sm font-semibold text-muted"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
