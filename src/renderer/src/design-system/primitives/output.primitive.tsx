import type { ReactElement } from 'react';

/** A saída de um comando, em fonte monoespaçada, rolando sozinha quando é longa. */
export function Output({ text }: { readonly text: string }): ReactElement {
  return (
    <pre className="max-h-80 overflow-auto rounded-md bg-chrome px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap text-muted">
      {text}
    </pre>
  );
}
