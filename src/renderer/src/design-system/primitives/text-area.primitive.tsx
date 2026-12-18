import { useRef, type ReactElement } from 'react';

/**
 * O campo de cada variante. O fundo de todas é transparente: o das variantes com fundo mora na
 * moldura (`FRAMES`), para a camada do texto ouvido, entre os dois, aparecer através do campo.
 */
const VARIANTS = {
  /** Um campo com borda própria (o prompt de um agente). */
  boxed:
    'min-h-28 resize-y rounded-md border border-line bg-transparent px-2.5 py-2 focus:border-accent',
  /** Com borda própria e em fonte monoespaçada (um script). */
  code: 'min-h-28 resize-y rounded-md border border-line bg-transparent px-2.5 py-2 font-mono text-xs focus:border-accent',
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

/**
 * O que envolve o campo em cada variante: o lugar que ele ocupa (o `sheet` ocupa a altura que sobra),
 * o fundo da variante e a referência da camada do texto ouvido, que fica entre o fundo e o campo
 * (`isolate`). Existe sempre, para o campo nunca ser recriado.
 */
const FRAMES = {
  boxed: 'relative isolate flex w-full min-w-0 flex-col rounded-md bg-chrome',
  code: 'relative isolate flex w-full min-w-0 flex-col rounded-md bg-chrome',
  sheet: 'relative isolate flex w-full min-w-0 flex-1 flex-col',
  bare: 'relative isolate flex w-full min-w-0 flex-col',
} as const;

/** A camada do texto ouvido em cada variante: a mesma borda, o mesmo padding e a mesma fonte do campo. */
const LAYERS = {
  boxed: 'border border-transparent px-2.5 py-2',
  code: 'border border-transparent px-2.5 py-2 font-mono text-xs',
  sheet: 'px-2 py-1.5 font-mono leading-relaxed',
  bare: 'px-1 py-1',
} as const;

/**
 * O tom do texto do campo: o de sempre, ou transparente com o texto ouvido (a camada atrás dele pinta
 * o texto; o campo mostra o cursor e a seleção nativa, com o texto selecionado na cor dela).
 */
const TONES = {
  final: 'text-text',
  provisional: 'text-transparent caret-text',
} as const;

/** Onde o texto ouvido está no valor (`start` incluído, `end` não). */
interface Heard {
  readonly start: number;
  readonly end: number;
}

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
  /**
   * Onde está o texto que ainda não é o definitivo (o ouvido num ditado em curso): só ele aparece
   * apagado, numa camada atrás do campo, sem eventos de ponteiro; o resto mantém a cor de sempre.
   */
  readonly provisional?: Heard | undefined;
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
  provisional,
  onCaret,
}: TextAreaProps): ReactElement {
  const box = useRef<HTMLTextAreaElement>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  return (
    <div className={FRAMES[variant]}>
      {provisional && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 -z-10 overflow-y-auto text-sm break-words whitespace-pre-wrap text-text ${LAYERS[variant]}`}
          ref={(mirror) => {
            layer.current = mirror;
            if (mirror && box.current) mirror.scrollTop = box.current.scrollTop;
          }}
        >
          {value.slice(0, provisional.start)}
          <span className="text-muted">{value.slice(provisional.start, provisional.end)}</span>
          {value.slice(provisional.end)}
          {/* Uma quebra de linha no fim do campo abre mais uma linha nele; na camada, só com algo depois. */}
          {'\u200b'}
        </div>
      )}
      <textarea
        aria-label={label}
        aria-readonly={readOnly || undefined}
        className={`w-full min-w-0 text-sm ${TONES[provisional === undefined ? 'final' : 'provisional']} outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted ${VARIANTS[variant]}`}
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
          if (readOnly || !onSubmit || event.key !== 'Enter' || event.nativeEvent.isComposing)
            return;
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
        onScroll={(event) => {
          if (layer.current) layer.current.scrollTop = event.currentTarget.scrollTop;
        }}
        onSelect={(event) => onCaret?.(event.currentTarget.selectionEnd)}
        placeholder={placeholder}
        readOnly={readOnly}
        ref={box}
        rows={variant === 'bare' ? 2 : 5}
        spellCheck={false}
        value={value}
      />
    </div>
  );
}
