import type { ReactElement, ReactNode } from 'react';

/**
 * O que fica atrás do texto principal (as ferramentas que o agente chamou numa conversa): mais
 * transparente, para o texto sobressair; acende inteiro com o mouse em cima ou o foco dentro.
 */
export function Recede({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col opacity-60 transition-opacity focus-within:opacity-100 hover:opacity-100">
      {children}
    </div>
  );
}
