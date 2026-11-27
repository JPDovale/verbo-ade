import type { ReactElement, ReactNode } from 'react';

export interface DialogProps {
  readonly children: ReactNode;
  /** O nome do diálogo, para quem não o vê. */
  readonly label: string;
  /** O nome do fundo escurecido, que fecha o diálogo, para quem não o vê. */
  readonly closeLabel: string;
  /** Fecha (clique fora ou Esc). */
  readonly onClose: () => void;
}

/** Um diálogo sobre o app: o fundo escurece (clicar nele fecha) e o conteúdo fica numa caixa no centro. */
export function Dialog({ children, label, closeLabel, onClose }: DialogProps): ReactElement {
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center">
      <button
        aria-label={closeLabel}
        className="absolute inset-0 cursor-default bg-chrome opacity-80"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <dialog
        aria-label={label}
        aria-modal
        className="relative m-0 flex w-80 flex-col gap-4 rounded-xl border border-line-strong bg-canvas p-4 text-text"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
        open
      >
        {children}
      </dialog>
    </div>
  );
}
