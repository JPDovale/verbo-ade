import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Highlight } from './highlight.primitive';

/** Desenha uma imagem que mora na pasta do chat (`attachments/…`), que a página não lê sozinha. */
type Picture = (path: string, description: string) => ReactNode;

/** Uma imagem do texto: da pasta do chat (por quem sabe lê-la), da web, embutida, ou só o texto alternativo. */
function imageOf(src: unknown, alt: string | undefined, picture: Picture | undefined): ReactNode {
  if (typeof src !== 'string') return <span className="text-faint">{alt}</span>;
  if (picture && /^attachments\/[\w.-]+$/.test(src)) return picture(src, alt ?? '');
  if (/^(?:https?:|data:image\/)/.test(src))
    return (
      <img
        alt={alt ?? ''}
        className="max-h-80 max-w-full rounded-lg border border-line"
        draggable={false}
        src={src}
      />
    );
  return <span className="text-faint">{alt}</span>;
}

/** O botão que copia um bloco de código, de quem usa o texto (com o nome dele na língua da pessoa). */
type Copy = (text: string) => ReactNode;

/** O que vem de quem usa o texto, para os elementos (que são fixos) acharem. */
interface Extras {
  readonly picture: Picture | undefined;
  readonly copy: Copy | undefined;
}

const Supplied = createContext<Extras>({ picture: undefined, copy: undefined });

/** Uma imagem do texto, com quem desenha as da pasta do chat. */
function TextImage({
  src,
  alt,
}: {
  readonly src: unknown;
  readonly alt?: string | undefined;
}): ReactNode {
  return imageOf(src, alt, useContext(Supplied).picture);
}

/** O endereço de mentira que marca a menção a um agente no começo do texto. */
const MENTION = '#mention';

/** Se o texto começa com um bloco (título, lista, citação, código), que a menção não pode prefixar. */
const BLOCK = /^\s*(?:#|[-*+>|]\s|\d+\.\s|```|~~~)/;

/** Um texto que é inteiro um JSON (uma estrutura devolvida pelo assistente) vira um bloco de código. */
function structured(text: string): string {
  const trimmed = text.trim();
  if (!/^(?:\{[\s\S]*\}|\[\s*[[{][\s\S]*\])$/.test(trimmed)) return text;
  return `\`\`\`json\n${trimmed}\n\`\`\``;
}

/** O texto com a menção na frente: na primeira linha ou, antes de um bloco, numa linha própria. */
function mentioning(text: string, mention: string | undefined): string {
  if (mention === undefined) return text;
  const separator = BLOCK.test(text) ? '\n\n' : ' ';
  return `[@${mention.replace(/[[\]]/g, '')}](${MENTION})${separator}${text}`;
}

/** Um link do texto ou, para a menção, o nome do agente destacado (não leva a lugar nenhum). */
function TextLink({
  href,
  children,
}: {
  readonly href?: string | undefined;
  readonly children?: ReactNode;
}): ReactElement {
  if (href === MENTION)
    return <span className="rounded bg-line px-1 py-0.5 font-medium text-accent">{children}</span>;
  return (
    <a
      className="text-accent underline decoration-line-strong underline-offset-2 transition-colors hover:decoration-accent"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {children}
    </a>
  );
}

/**
 * Um bloco de código: a faixa de cima com a linguagem e o botão de copiar (de quem usa o texto) e o
 * código colorido embaixo, que rola para o lado quando a linha é longa.
 */
function CodeBlock({
  language,
  text,
}: {
  readonly language: string | undefined;
  readonly text: string;
}): ReactElement {
  const { copy } = useContext(Supplied);
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-chrome">
      <div className="flex h-8 items-center justify-between gap-2 border-b border-line bg-surface pr-1 pl-3">
        <span className="font-mono text-xs text-faint">{language}</span>
        {copy?.(text)}
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
        <code>
          <Highlight language={language} text={text} />
        </code>
      </pre>
    </div>
  );
}

/** As células do cabeçalho, no alinhamento que a tabela pede para a coluna (`:--:`, `--:`). */
const HEADS = {
  none: 'px-3 py-2 text-xs font-medium whitespace-nowrap text-muted',
  left: 'px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-muted',
  center: 'px-3 py-2 text-center text-xs font-medium whitespace-nowrap text-muted',
  right: 'px-3 py-2 text-right text-xs font-medium whitespace-nowrap text-muted',
} as const;

/** As células do corpo, no alinhamento da coluna. */
const CELLS = {
  none: 'px-3 py-2 align-top',
  left: 'px-3 py-2 text-left align-top',
  center: 'px-3 py-2 text-center align-top',
  right: 'px-3 py-2 text-right align-top',
} as const;

/** O alinhamento de uma célula, pelo estilo que o Markdown dá a ela. */
function alignOf(style: { readonly textAlign?: unknown } | undefined): keyof typeof CELLS {
  const align = style?.textAlign;
  return align === 'left' || align === 'center' || align === 'right' ? align : 'none';
}

/** Se a lista é de tarefas (`- [ ]`, `- [x]`): sem marcador, a caixa no lugar dele. */
function tasky(className: string | undefined, kind: string): boolean {
  return className?.split(' ').includes(kind) === true;
}

/** Cada elemento do Markdown no estilo do app (o HTML cru do texto não é renderizado, só escapado). */
const ELEMENTS: Components = {
  h1: ({ children }) => <h1 className="mt-3 text-xl font-semibold text-text">{children}</h1>,
  h2: ({ children }) => (
    <h2 className="mt-3 border-b border-line pb-1.5 text-lg font-semibold text-text">{children}</h2>
  ),
  h3: ({ children }) => <h3 className="mt-2 text-base font-semibold text-text">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-1 text-sm font-semibold text-muted">{children}</h4>,
  p: ({ children }) => <p className="leading-relaxed">{children}</p>,
  ul: ({ children, className }) =>
    tasky(className, 'contains-task-list') ? (
      <ul className="flex list-none flex-col gap-1.5">{children}</ul>
    ) : (
      <ul className="flex list-disc flex-col gap-1.5 pl-5">{children}</ul>
    ),
  ol: ({ children }) => <ol className="flex list-decimal flex-col gap-1.5 pl-5">{children}</ol>,
  li: ({ children, className }) =>
    tasky(className, 'task-list-item') ? (
      <li className="flex items-start gap-2 leading-relaxed">{children}</li>
    ) : (
      <li className="pl-1 leading-relaxed marker:text-faint">{children}</li>
    ),
  input: ({ checked }) => (
    <input
      checked={checked === true}
      className="mt-1 size-3.5 shrink-0 accent-accent"
      disabled
      readOnly
      type="checkbox"
    />
  ),
  a: ({ children, href }) => <TextLink href={href}>{children}</TextLink>,
  strong: ({ children }) => <strong className="font-semibold text-text">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="text-faint">{children}</del>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 rounded-r-lg border-l-2 border-accent bg-surface py-2 pr-3 pl-3 text-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-1 border-line" />,
  img: ({ src, alt }) => <TextImage alt={alt} src={src} />,
  pre: ({ children }) => <>{children}</>,
  code: ({ children, className, node }) =>
    className === undefined && node?.position?.start.line === node?.position?.end.line ? (
      <code className="rounded-md border border-line bg-surface px-1 py-0.5 font-mono text-xs text-text">
        {children}
      </code>
    ) : (
      <CodeBlock
        language={className?.replace('language-', '')}
        text={String(children ?? '').replace(/\n$/, '')}
      />
    ),
  table: ({ children }) => (
    <div className="min-w-0 overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-surface">{children}</thead>,
  tbody: ({ children }) => (
    <tbody className="divide-y divide-line border-t border-line">{children}</tbody>
  ),
  tr: ({ children }) => <tr className="transition-colors hover:bg-surface">{children}</tr>,
  th: ({ children, style }) => {
    const align = alignOf(style);
    return <th className={HEADS[align]}>{children}</th>;
  },
  td: ({ children, style }) => {
    const align = alignOf(style);
    return <td className={CELLS[align]}>{children}</td>;
  },
};

/**
 * Um texto em Markdown (a resposta de um assistente), com GFM, feito para ler: títulos com respiro,
 * listas e listas de tarefas, tabelas num quadro com o cabeçalho destacado e as colunas alinhadas como
 * o texto pede, citações, blocos de código com a linguagem e o botão de copiar (de quem usa o texto) e
 * imagens (as da pasta do chat por quem sabe lê-las, as da web ou embutidas; de outro lugar, só o
 * texto alternativo), nas cores e tamanhos do tema.
 */
export function Markdown({
  children,
  renderPicture,
  renderCopy,
  mention,
}: {
  readonly children: string;
  /** A quem o texto é dirigido: o nome aparece na frente, como uma menção. */
  readonly mention?: string | undefined;
  /** Quem desenha as imagens da pasta do chat (`attachments/…`). */
  readonly renderPicture?: Picture;
  /** O botão que copia um bloco de código; sem ele, o bloco não tem botão. */
  readonly renderCopy?: Copy;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm leading-relaxed break-words text-text select-text">
      <Supplied value={{ picture: renderPicture, copy: renderCopy }}>
        <ReactMarkdown components={ELEMENTS} remarkPlugins={[remarkGfm]}>
          {mentioning(structured(children), mention)}
        </ReactMarkdown>
      </Supplied>
    </div>
  );
}
