import type { ReactElement } from 'react';
import { Console } from '../../../design-system/primitives/console.primitive';
import { useShell } from '../hooks/use-shell.hook';

/** Uma sessão de terminal na tela: o que o shell escreve e o que se digita nele. */
export function ShellComponent({
  id,
  label,
  onDone,
}: {
  readonly id: string;
  readonly label: string;
  /** O shell saiu sem erro (um `exit`). */
  readonly onDone?: (() => void) | undefined;
}): ReactElement {
  const shell = useShell(id, onDone);
  return (
    <Console connect={shell.connect} label={label} onInput={shell.write} onResize={shell.resize} />
  );
}
