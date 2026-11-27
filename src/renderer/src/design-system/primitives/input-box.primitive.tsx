import type { ReactElement, ReactNode } from 'react';

/**
 * Uma caixa de entrada com tudo dentro (a mensagem de um chat): o campo sem borda, os anexos e a
 * linha de controles. A borda acende quando algo dentro dela está em foco.
 */
export function InputBox({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-chrome p-2 transition-colors focus-within:border-accent">
      {children}
    </div>
  );
}
