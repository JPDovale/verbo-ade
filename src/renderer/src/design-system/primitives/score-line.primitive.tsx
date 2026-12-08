import type { ReactElement, ReactNode } from 'react';
import { Icon } from './icon.primitive';

/** O veredito no fim da linha, na cor de como terminou. */
const VERDICTS = {
  passed: 'shrink-0 text-xs font-medium text-positive',
  failed: 'shrink-0 text-xs font-medium text-danger',
} as const;

export interface ScoreLineProps {
  /** O que é a rodada (os evals, qual rodada de quantas). */
  readonly title: string;
  readonly passed: boolean;
  /** Como terminou, escrito (todos passaram, alguns falharam). */
  readonly verdict: string;
  /** O que pressionar faz (abrir a execução), no fim da linha; sem `onPress`, não aparece. */
  readonly hint?: string | undefined;
  /** Pressionar o quadro; sem isso, ele só mostra. */
  readonly onPress?: (() => void) | undefined;
  /** Embaixo, na largura toda: o placar (a barra com um pedaço por verificação). */
  readonly children: ReactNode;
}

/** A linha de cima (o selo, o que é, o veredito e o que pressionar faz) e o placar embaixo. */
function Content({
  title,
  passed,
  verdict,
  hint,
  children,
}: Omit<ScoreLineProps, 'onPress'>): ReactElement {
  const tone = passed ? 'passed' : 'failed';
  return (
    <>
      <span className="flex w-full min-w-0 items-center gap-2">
        <Icon name={passed ? 'ok' : 'close'} size="tiny" tone={passed ? 'positive' : 'danger'} />
        <span className="min-w-0 flex-1 truncate text-sm text-text">{title}</span>
        <span className={VERDICTS[tone]}>{verdict}</span>
        {hint !== undefined && (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
            {hint}
            <Icon name="more" size="tiny" />
          </span>
        )}
      </span>
      {children}
    </>
  );
}

/**
 * Uma rodada de verificações que terminou (os evals do agente), num quadro só: o selo, o que ela é e
 * como terminou numa linha, e o placar embaixo. Pressionável, o quadro inteiro acende e diz no fim o
 * que faz (abrir onde ela rodou).
 */
export function ScoreLine({ onPress, hint, ...rest }: ScoreLineProps): ReactElement {
  if (onPress === undefined)
    return (
      <section className="flex w-full min-w-0 flex-col gap-2 rounded-lg px-1 py-1.5">
        <Content {...rest} />
      </section>
    );
  return (
    <button
      className="flex w-full min-w-0 flex-col gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-line"
      onClick={onPress}
      type="button"
    >
      <Content hint={hint} {...rest} />
    </button>
  );
}
