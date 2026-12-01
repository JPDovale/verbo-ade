import type { ReactElement, ReactNode } from 'react';
import { Icon, type IconName } from './icon.primitive';

const VARIANTS = {
  /** No meio de um texto: discreto, sublinha ao passar o mouse. */
  text: 'text-xs text-muted underline-offset-2 hover:text-text hover:underline',
  /** Só o ícone, num quadrado que acende ao passar o mouse (o PR de um chat na barra). */
  icon: 'flex size-6 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-text',
  /** Uma linha de lista inteira, que acende ao passar o mouse (um PR na seção lateral). */
  row: 'flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-xs text-muted transition-colors hover:bg-line hover:text-text',
} as const;

export interface LinkProps {
  /** O texto; sem ele, só o ícone (com o nome em `label`). */
  readonly children?: ReactNode;
  /** Uma página de fora: abre no navegador do sistema. */
  readonly href: string;
  readonly label?: string | undefined;
  readonly icon?: IconName;
  readonly variant?: keyof typeof VARIANTS;
  /** Mostra o nome como dica do navegador; desligue quando um HoverCard em volta já mostra mais. */
  readonly hint?: boolean;
}

/** Um link para fora do app: discreto no texto, só o ícone ou uma linha de lista. */
export function Link({
  children,
  href,
  label,
  icon,
  variant = 'text',
  hint = true,
}: LinkProps): ReactElement {
  const inline = variant === 'text' && icon ? 'inline-flex shrink-0 items-center gap-1.5 ' : '';
  return (
    <a
      aria-label={label}
      className={`${inline}${VARIANTS[variant]}`}
      href={href}
      rel="noreferrer"
      target="_blank"
      title={hint ? label : undefined}
    >
      {icon && <Icon name={icon} size="tiny" />}
      {children}
    </a>
  );
}
