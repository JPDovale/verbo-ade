import type { ReactElement } from 'react';
import { Icon } from './icon.primitive';

/** O cartão de pôr mais um numa lista de cartões (um eval, um gatilho): tracejado, com o mais e o nome. */
export function AddCard({
  label,
  onPress,
}: {
  readonly label: string;
  readonly onPress: () => void;
}): ReactElement {
  return (
    <button
      className="flex h-13 min-w-0 items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted transition-colors hover:border-line-strong hover:bg-surface hover:text-text"
      onClick={onPress}
      type="button"
    >
      <Icon name="add" size="small" />
      <span className="truncate">{label}</span>
    </button>
  );
}
