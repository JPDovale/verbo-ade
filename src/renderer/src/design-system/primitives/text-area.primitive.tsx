import type { ReactElement } from 'react';

const VARIANTS = {
  /** Um campo com borda própria (o prompt de um agente). */
  boxed:
    'min-h-28 resize-y rounded-md border border-line bg-chrome px-2.5 py-2 focus:border-accent',
  /** Com borda própria e em fonte monoespaçada (um script). */
  code: 'min-h-28 resize-y rounded-md border border-line bg-chrome px-2.5 py-2 font-mono text-xs focus:border-accent',
  /**
   * Um documento em fonte monoespaçada, sem borda, dentro de uma caixa (o prompt de um agente em
   * Markdown): ocupa a altura que sobra (nunca menos que 18rem) e rola por dentro.
   */
  sheet: 'min-h-72 flex-1 resize-none bg-transparent px-2 py-1.5 font-mono leading-relaxed',
  /**
   * Sem borda nem fundo, para morar dentro de uma caixa (a mensagem de um chat): cresce com o texto,
   * até mais da metade da janela.
   */
  bare: 'field-sizing-content max-h-composer min-h-12 resize-none bg-transparent px-1 py-1',
} as const;

/** O tom do texto: o de sempre, ou o apagado do texto provisório (o mesmo `muted` do `Text`). */
const TONES = {
  final: 'text-text',
  provisional: 'text-muted',
} as const;

export interface TextAreaProps {
  /** O que o campo pede, para quem não o vê. */
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Um exemplo do que escrever, enquanto o campo está vazio. */
  readonly placeholder?: string;
  /** Enter entrega o texto, como num chat; Ctrl+Enter (Cmd+Enter no Mac) ou Shift+Enter quebra a linha. */
  readonly onSubmit?: () => void;
  readonly variant?: keyof typeof VARIANTS;
  /** Desligado, o campo não recebe foco nem texto; o convite continua legível (ele diz o porquê). */
  readonly disabled?: boolean | undefined;
  /**
   * Só leitura: digitar, colar e soltar não mudam o texto, e Enter não entrega nada; ao contrário de
   * `disabled`, o campo continua focável e o texto legível.
   */
  readonly readOnly?: boolean | undefined;
  /** O texto ainda não é o definitivo (um ditado em curso): ele aparece apagado. */
  readonly provisional?: boolean | undefined;
  /** A posição do cursor (o fim da seleção), a cada mudança da seleção ou do texto. */
  readonly onCaret?: ((position: number) => void) | undefined;
}

/** Um campo de texto de várias linhas (o prompt de um agente, a mensagem de um chat), que cresce para baixo se arrastado. */
export function TextArea({
  label,
  value,
  onChange,
  placeholder = label,
  onSubmit,
  variant = 'boxed',
  disabled = false,
  readOnly = false,
  provisional = false,
  onCaret,
}: TextAreaProps): ReactElement {
  return (
    <textarea
      aria-label={label}
      aria-readonly={readOnly || undefined}
      className={`w-full min-w-0 text-sm ${TONES[provisional ? 'provisional' : 'final']} outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted ${VARIANTS[variant]}`}
      disabled={disabled}
      onChange={(event) => {
        if (readOnly) return;
        onChange(event.target.value);
        onCaret?.(event.target.selectionEnd);
      }}
      onDrop={(event) => {
        if (readOnly) event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (readOnly || !onSubmit || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        if (event.shiftKey) return;
        event.preventDefault();
        if (!(event.ctrlKey || event.metaKey)) return onSubmit();
        const field = event.currentTarget;
        const start = field.selectionStart;
        onChange(`${value.slice(0, start)}\n${value.slice(field.selectionEnd)}`);
        requestAnimationFrame(() => field.setSelectionRange(start + 1, start + 1));
      }}
      onPaste={(event) => {
        if (readOnly) event.preventDefault();
      }}
      onSelect={(event) => onCaret?.(event.currentTarget.selectionEnd)}
      placeholder={placeholder}
      readOnly={readOnly}
      rows={variant === 'bare' ? 2 : 5}
      spellCheck={false}
      value={value}
    />
  );
}
