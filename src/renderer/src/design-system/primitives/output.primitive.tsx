import type { ReactElement } from 'react';
import { Highlight } from './highlight.primitive';

/** A saída de um comando, em fonte monoespaçada e com realce, rolando sozinha quando é longa. */
export function Output({
  text,
  language,
}: {
  readonly text: string;
  /** A linguagem do texto (`bash`…); sem ela, vale a que ele aparenta. */
  readonly language?: string | undefined;
}): ReactElement {
  return (
    <pre className="max-h-80 overflow-auto rounded-md bg-chrome px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap text-muted select-text">
      <Highlight language={language} text={text} />
    </pre>
  );
}
