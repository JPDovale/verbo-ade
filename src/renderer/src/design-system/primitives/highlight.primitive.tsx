import { common, createLowlight } from 'lowlight';
import type { ReactElement, ReactNode } from 'react';

/** A saída de um comando ou de uma ferramenta: o que se reconhece num texto sem linguagem. */
const lowlight = createLowlight({
  ...common,
  log: () => ({
    case_insensitive: true,
    contains: [
      { scope: 'link', match: /https?:\/\/[^\s"'<>)\]]+/ },
      { scope: 'string', match: /"(?:[^"\\\n]|\\.)*"/ },
      {
        scope: 'deletion',
        match: /\b(?:errors?|erros?|fail(?:ed|ure|s)?|falh(?:ou|a)|fatal)\b|[✗✘×]/,
      },
      { scope: 'addition', match: /\b(?:ok|pass(?:ed)?|success|done)\b|[✓✔]/ },
      { scope: 'number', match: /\bwarn(?:ing)?s?\b|⚠/ },
      { scope: 'title', match: /(?:\.{1,2}\/|\/|\b[\w@-]+\/)[\w./@-]*\w(?::\d+){0,2}/ },
      { scope: 'number', match: /\b\d+(?:[.,:]\d+)*(?:ms|s|kb|mb|gb|%)?(?![\w])/ },
      { scope: 'keyword', match: /\b(?:true|false|null|undefined)\b/ },
    ],
  }),
});

/** A cor (um token do tema) de cada tipo de trecho que o highlight marca. */
const SCOPES: Readonly<Record<string, string>> = {
  'hljs-keyword': 'text-syntax-keyword',
  'hljs-built_in': 'text-syntax-function',
  'hljs-type': 'text-syntax-property',
  'hljs-literal': 'text-syntax-number',
  'hljs-number': 'text-syntax-number',
  'hljs-symbol': 'text-syntax-number',
  'hljs-string': 'text-syntax-string',
  'hljs-regexp': 'text-syntax-string',
  'hljs-code': 'text-syntax-string',
  'hljs-attr': 'text-syntax-property',
  'hljs-attribute': 'text-syntax-property',
  'hljs-property': 'text-syntax-property',
  'hljs-variable': 'text-syntax-property',
  'hljs-template-variable': 'text-syntax-property',
  'hljs-title': 'text-syntax-function',
  'hljs-name': 'text-syntax-function',
  'hljs-selector-tag': 'text-syntax-keyword',
  'hljs-selector-class': 'text-syntax-function',
  'hljs-selector-id': 'text-syntax-function',
  'hljs-section': 'font-medium text-syntax-function',
  'hljs-strong': 'font-medium text-text',
  'hljs-emphasis': 'italic',
  'hljs-bullet': 'text-syntax-keyword',
  'hljs-link': 'text-syntax-property underline',
  'hljs-comment': 'text-faint',
  'hljs-quote': 'text-faint',
  'hljs-meta': 'text-faint',
  'hljs-addition': 'text-positive',
  'hljs-deletion': 'text-danger',
};

/** As cores do terminal (códigos SGR), nos tokens do tema. */
const ANSI: Readonly<Record<number, string>> = {
  30: 'text-faint',
  31: 'text-danger',
  32: 'text-positive',
  33: 'text-syntax-number',
  34: 'text-syntax-function',
  35: 'text-syntax-keyword',
  36: 'text-syntax-property',
  37: 'text-text',
  90: 'text-faint',
  91: 'text-danger',
  92: 'text-positive',
  93: 'text-syntax-number',
  94: 'text-syntax-function',
  95: 'text-syntax-keyword',
  96: 'text-syntax-property',
  97: 'text-text',
};

/** Acima disto o texto vai sem cor: colorir uma saída enorme travaria a tela. */
const LIMIT = 100_000;

/** O começo de uma sequência de controle do terminal. */
const ESCAPE = '\u001b[';

/** Um bloco de código cercado: a abertura (com a linguagem), o corpo e o fechamento. */
const FENCE = /(^```[^\n]*\n)([\s\S]*?)(^```)/m;

/** O texto como JSON (objeto ou lista), se ele inteiro for um. */
function jsonOf(text: string): object | undefined {
  if (!/^\s*[[{]/.test(text)) return undefined;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : undefined;
  } catch {
    return undefined;
  }
}

/** A linguagem de um texto que não disse a dele, pelo jeito que ele tem. */
function shapeOf(text: string): string {
  // Um JSON cortado no meio, ou vários seguidos, também é JSON.
  if (jsonOf(text) !== undefined || /^\s*[[{]\s*["[{]/.test(text)) return 'json';
  if (/^(?:diff --git |@@ -)/m.test(text)) return 'diff';
  if (/^(?:```|#{2,4} \S)/m.test(text)) return 'markdown';
  return 'log';
}

/** Um JSON escrito numa linha só, aberto em várias (os números longos ficam como vieram). */
function indented(text: string): string {
  if (text.trim().includes('\n') || /\d{16}/.test(text)) return text;
  const value = jsonOf(text);
  return value === undefined ? text : JSON.stringify(value, null, 2);
}

type Nodes = ReturnType<typeof lowlight.highlight>['children'];

/** A árvore do highlight em elementos, cada trecho na cor dele. */
function drawn(nodes: Nodes): ReactNode[] {
  return nodes.map((node, index) => {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return null;
    const names = node.properties['className'];
    const scope = Array.isArray(names) ? String(names[0]) : '';
    return (
      <span className={SCOPES[scope]} key={index}>
        {drawn(node.children)}
      </span>
    );
  });
}

/** O texto de um Markdown, com cada bloco de código na linguagem dele. */
function markdown(text: string): ReactNode[] {
  const pieces = text.split(new RegExp(FENCE, 'gm'));
  return pieces.map((piece, index) => {
    const part = index % 4;
    if (part === 0)
      return <span key={index}>{drawn(lowlight.highlight('markdown', piece).children)}</span>;
    if (part !== 2)
      return (
        <span className="text-faint" key={index}>
          {piece}
        </span>
      );
    const language = (pieces[index - 1] ?? '').slice(3).trim();
    return <span key={index}>{colored(piece, language)}</span>;
  });
}

/** O texto colorido na linguagem dada ou, sem uma conhecida, na que ele aparenta. */
function colored(text: string, language: string | undefined): ReactNode[] {
  const known = language && lowlight.registered(language) ? language : shapeOf(text);
  if (known === 'markdown' && FENCE.test(text)) return markdown(text);
  return drawn(lowlight.highlight(known, known === 'json' ? indented(text) : text).children);
}

/** A cor depois de uma sequência `m`: a nova, nenhuma (vazia, no reset) ou a que já estava. */
function colorAfter(codes: string, current: string): string {
  // As cores estendidas (256 e RGB) não têm token: o trecho fica sem cor.
  if (/^[34]8;/.test(codes)) return '';
  return codes.split(';').reduce((color, code) => {
    const value = Number(code);
    if (value === 0 || value === 39) return '';
    return ANSI[value] ?? color;
  }, current);
}

/** A saída de um comando que já veio colorida pelo terminal: as cores dele, sem os códigos. */
function terminal(text: string): ReactNode[] {
  const [first = '', ...chunks] = text.split(ESCAPE);
  let color = '';
  const painted = chunks.map((chunk, index) => {
    const sequence = /^([0-9;?]*)([A-Za-z])/.exec(chunk);
    if (!sequence) return chunk;
    const [whole, codes = '', command] = sequence;
    // Só o `m` muda a cor; os outros comandos (mover o cursor, apagar) somem.
    if (command === 'm') color = colorAfter(codes, color);
    return (
      <span className={color || undefined} key={index}>
        {chunk.slice(whole.length)}
      </span>
    );
  });
  return [first, ...painted];
}

/**
 * Um texto com o realce de sintaxe, para dentro de um bloco monoespaçado: na linguagem dada ou, sem
 * ela, na que o texto aparenta (JSON, diff, Markdown ou a saída de um comando). Um JSON de uma linha
 * aparece aberto, e uma saída com as cores do terminal mantém as dele.
 */
export function Highlight({
  text,
  language,
}: {
  readonly text: string;
  readonly language?: string | undefined;
}): ReactElement {
  if (text.length > LIMIT) return <>{text}</>;
  return <>{text.includes(ESCAPE) ? terminal(text) : colored(text, language)}</>;
}
