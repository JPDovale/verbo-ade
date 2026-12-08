import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

/** O selo de como a verificação terminou: o visto no verde ou o x no vermelho. */
const BADGES = {
  passed: 'flex size-5 shrink-0 items-center justify-center rounded-full bg-positive text-chrome',
  failed: 'flex size-5 shrink-0 items-center justify-center rounded-full bg-danger text-chrome',
} as const;

/** A linha de baixo: o que a verificação é, discreta; numa falha, o motivo, em vermelho. */
const DETAILS = {
  passed: 'truncate text-xs text-faint',
  failed: 'text-xs break-words text-danger',
} as const;

/** A seta do fim da linha: para o lado, ou para baixo quando o que ela mostra está aberto. */
const ARROWS = {
  closed: 'flex shrink-0 transition-transform',
  open: 'flex shrink-0 rotate-90 transition-transform',
} as const;

export interface CheckLineProps {
  /** O nome da verificação (um eval). */
  readonly name: string;
  readonly passed: boolean;
  /** Embaixo do nome: o que ela é ou, numa falha, por quê. */
  readonly detail?: string | undefined;
  /** O que pressionar faz, escrito no fim da linha (abrir a execução, ver a saída). */
  readonly hint?: string | undefined;
  /** Pressionar a linha; sem isso, ela só mostra. */
  readonly onPress?: (() => void) | undefined;
  /** O que ela mostra embaixo dela está aberto. */
  readonly open?: boolean;
  /** O que aparece embaixo da linha quando aberta (a saída). */
  readonly children?: ReactNode;
}

/** O selo, o nome, a linha de baixo e, se a linha é pressionável, o que ela faz e a seta. */
function Content({
  name,
  passed,
  detail,
  hint,
  open,
}: Pick<CheckLineProps, 'name' | 'passed' | 'detail' | 'hint'> & {
  readonly open: boolean;
}): ReactElement {
  const verdict = passed ? 'passed' : 'failed';
  return (
    <>
      <span className={BADGES[verdict]}>
        <Icon name={passed ? 'ok' : 'close'} size="tiny" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm text-text">{name}</span>
        {detail !== undefined && <span className={DETAILS[verdict]}>{detail}</span>}
      </span>
      {hint !== undefined && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
          {hint}
          <span className={ARROWS[open ? 'open' : 'closed']}>
            <Icon name="more" size="tiny" />
          </span>
        </span>
      )}
    </>
  );
}

/**
 * Uma verificação que terminou (um eval do agente), numa linha de um Card: o selo de como terminou,
 * o nome e, embaixo, o que ela é ou por que falhou. Pressionável, a linha acende e diz no fim o que
 * faz (abrir onde ela rodou, mostrar a saída embaixo dela).
 */
export function CheckLine({
  name,
  passed,
  detail,
  hint,
  onPress,
  open = false,
  children,
}: CheckLineProps): ReactElement {
  const content = <Content detail={detail} hint={hint} name={name} open={open} passed={passed} />;
  return (
    <div className="flex min-w-0 flex-col">
      {onPress === undefined ? (
        <div className="flex w-full items-center gap-3 px-3 py-2.5">{content}</div>
      ) : (
        <button
          aria-expanded={children === undefined ? undefined : open}
          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-line"
          onClick={onPress}
          type="button"
        >
          {content}
        </button>
      )}
      {open && children !== undefined && <div className="min-w-0 pr-3 pb-3 pl-11">{children}</div>}
    </div>
  );
}
