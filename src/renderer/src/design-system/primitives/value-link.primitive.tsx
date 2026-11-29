import type { ReactElement, ReactNode } from 'react';

export interface ValueLinkProps {
  /** Uma marca à esquerda do nome (o ponto de como algo terminou). */
  readonly mark?: ReactNode;
  /** O que é (o serviço de uma porta). */
  readonly name: string;
  /** O valor, que leva a algum lugar (o número da porta). */
  readonly value: string;
  /** O que pressionar faz, para quem não vê a linha (e na dica ao passar o mouse). */
  readonly label: string;
  readonly onPress: () => void;
}

/** Uma linha pressionável: o nome à esquerda e o valor à direita, que acende ao passar o mouse. */
export function ValueLink({ name, value, label, onPress, mark }: ValueLinkProps): ReactElement {
  return (
    <button
      aria-label={label}
      className="flex w-full items-center justify-between gap-3 rounded-md px-1 py-0.5 text-left text-xs transition-colors hover:bg-line"
      onClick={onPress}
      title={label}
      type="button"
    >
      <span className="flex min-w-0 items-center gap-2">
        {mark}
        <span className="truncate text-faint">{name}</span>
      </span>
      <span className="shrink-0 font-mono text-muted">{value}</span>
    </button>
  );
}
