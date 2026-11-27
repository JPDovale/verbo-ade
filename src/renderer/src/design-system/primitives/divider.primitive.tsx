import type { ReactElement, ReactNode } from 'react';

/** Uma linha que divide a conversa, com um aviso discreto no meio (o chat passou a rodar diferente). */
export function Divider({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex items-center gap-3 text-xs text-faint">
      <hr className="min-w-6 flex-1 border-line" />
      <span className="max-w-md shrink text-center">{children}</span>
      <hr className="min-w-6 flex-1 border-line" />
    </div>
  );
}
