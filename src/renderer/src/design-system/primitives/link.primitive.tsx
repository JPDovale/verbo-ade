import type { ReactElement, ReactNode } from 'react';

export interface LinkProps {
  readonly children: ReactNode;
  /** Uma página de fora: abre no navegador do sistema. */
  readonly href: string;
}

/** Um link para fora do app, discreto. */
export function Link({ children, href }: LinkProps): ReactElement {
  return (
    <a
      className="text-xs text-muted underline-offset-2 hover:text-text hover:underline"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {children}
    </a>
  );
}
