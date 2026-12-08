import type { ReactElement } from 'react';
import { Icon, type IconName } from './icon.primitive';

/** A cor do estado no fim da linha. */
const STATES = {
  positive: 'shrink-0 text-xs font-medium text-positive',
  danger: 'shrink-0 text-xs font-medium text-danger',
  accent: 'shrink-0 text-xs font-medium text-accent',
  faint: 'shrink-0 text-xs font-medium text-faint',
} as const;

/** A linha inteira: pressionável (acende), um link (acende) ou só para ver. */
const LINE = 'flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-1.5 text-left';
const PRESSABLE = `${LINE} transition-colors hover:bg-line`;

export interface ToolLineProps {
  /** O que a ferramenta mexeu (um sandbox, os testes, um pull request). */
  readonly icon: IconName;
  /** O que ela é (o nome do sandbox, a execução, o PR). */
  readonly title: string;
  /** Ao lado do título, discreto (a branch, de onde para onde). */
  readonly detail?: string | undefined;
  /** Como ficou, escrito, na cor do estado; sem ele (a ferramenta ainda roda), o giro de carregando. */
  readonly state?: { readonly text: string; readonly tone: keyof typeof STATES } | undefined;
  /** O que pressionar faz, no fim da linha (abrir a execução, o sandbox). */
  readonly hint?: string | undefined;
  readonly onPress?: (() => void) | undefined;
  /** Um endereço de fora (o PR no GitHub), aberto no navegador da pessoa. */
  readonly href?: string | undefined;
}

/** O ícone, o título, o detalhe, o estado e o que pressionar faz. */
function Content({ icon, title, detail, state, hint }: ToolLineProps): ReactElement {
  return (
    <>
      <Icon name={icon} size="small" tone="faint" />
      <span className="shrink-0 text-sm text-text">{title}</span>
      <span className="min-w-0 flex-1 truncate text-xs text-faint">{detail}</span>
      {state === undefined ? (
        <Icon name="loading" size="tiny" tone="faint" />
      ) : (
        <span className={STATES[state.tone]}>{state.text}</span>
      )}
      {hint !== undefined && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
          {hint}
          <Icon name="more" size="tiny" />
        </span>
      )}
    </>
  );
}

/**
 * Uma ferramenta do próprio app que o agente usou (subir um sandbox, rodar os testes, abrir um PR),
 * numa linha da conversa, como a rodada dos evals: o que ela mexeu, como ficou e, pressionada, abre
 * o que mostra (numa janela ao lado, ou no navegador).
 */
export function ToolLine(props: ToolLineProps): ReactElement {
  const { onPress, href } = props;
  if (href !== undefined)
    return (
      <a className={PRESSABLE} href={href} rel="noreferrer" target="_blank">
        <Content {...props} />
      </a>
    );
  if (onPress !== undefined)
    return (
      <button className={PRESSABLE} onClick={onPress} type="button">
        <Content {...props} />
      </button>
    );
  // Sem como abrir, a linha só mostra: o que pressionar faria não aparece.
  return (
    <div className={LINE}>
      <Content {...props} hint={undefined} />
    </div>
  );
}
