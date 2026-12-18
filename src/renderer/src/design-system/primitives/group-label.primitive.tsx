import type { ReactElement, ReactNode } from 'react';

export interface GroupLabelProps {
  /** O nome do grupo (o da máquina dona das abas que vêm depois). */
  readonly label: string;
  /** Uma marca antes do nome (o ponto do estado da conexão). */
  readonly mark?: ReactNode;
  /** O sinal do grupo (o mais urgente da máquina), entre a marca e o nome. */
  readonly sign?: ReactNode;
  /** Com a divisória antes: o grupo não é o primeiro da faixa. */
  readonly divided?: boolean;
  /** O grupo em uso (a máquina em foco): o nome fica um tom mais claro. */
  readonly active?: boolean;
}

/**
 * O começo de um grupo de abas numa faixa (as de uma máquina, na barra de título): a divisória que o
 * separa do grupo de antes e o nome dele, pequeno, com a marca do estado e o lugar do sinal. O lugar
 * do sinal é reservado (vazio sem sinal): a largura só depende do nome. Não encolhe: sem espaço, quem
 * rola de lado é a faixa. Um nome comprido é cortado, inteiro ao passar o mouse.
 */
export function GroupLabel({
  label,
  mark,
  sign,
  divided = false,
  active = false,
}: GroupLabelProps): ReactElement {
  return (
    <span
      className={`flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs ${active ? 'text-muted' : 'text-faint'}`}
      title={label}
    >
      {divided && <span aria-hidden className="mr-1.5 h-4 w-px bg-line-strong" />}
      {mark}
      <span className="flex size-5 shrink-0 items-center justify-center">{sign}</span>
      <span className="max-w-24 truncate">{label}</span>
    </span>
  );
}
