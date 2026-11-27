import type { ReactElement } from 'react';

export interface TextAreaProps {
  /** O que o campo pede, para quem não o vê. */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Um exemplo do que escrever, enquanto o campo está vazio. */
  readonly placeholder?: string;
  /** Ctrl+Enter (Cmd+Enter no Mac) entrega o texto, como num chat. */
  readonly onSubmit?: () => void;
}

/** Um campo de texto de várias linhas (o prompt de um agente, a mensagem de um chat), que cresce para baixo se arrastado. */
export function TextArea({
  label,
  value,
  onChange,
  placeholder = label,
  onSubmit,
}: TextAreaProps): ReactElement {
  return (
    <textarea
      aria-label={label}
      className="min-h-28 w-full min-w-0 resize-y rounded-md border border-line bg-chrome px-2.5 py-2 text-sm text-text outline-none placeholder:text-faint focus:border-accent"
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (!onSubmit || event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        onSubmit();
      }}
      placeholder={placeholder}
      rows={5}
      spellCheck={false}
      value={value}
    />
  );
}
