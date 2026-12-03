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
      <img alt={alt ?? ''} className="max-h-80 max-w-full rounded-lg" draggable={false} src={src} />
    );
  return <span className="text-faint">{alt}</span>;
}

/** Quem desenha as imagens da pasta do chat, para o elemento de imagem (que é fixo) achar. */
const Pictures = createContext<Picture | undefined>(undefined);

/** Uma imagem do texto, com quem desenha as da pasta do chat. */
function TextImage({
  src,
  alt,
}: {
  readonly src: unknown;
  readonly alt?: string | undefined;
}): ReactNode {
  return imageOf(src, alt, useContext(Pictures));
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
    <a className="text-accent underline" href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  );
}

/** Cada elemento do Markdown no estilo do app (o HTML cru do texto não é renderizado, só escapado). */
const ELEMENTS: Components = {
  h1: ({ children }) => <h1 className="mt-2 text-lg font-medium text-text">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-2 text-base font-medium text-text">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-1 text-sm font-medium text-text">{children}</h3>,
  h4: ({ children }) => <h4 className="text-sm font-medium text-muted">{children}</h4>,
  p: ({ children }) => <p className="leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  a: ({ children, href }) => <TextLink href={href}>{children}</TextLink>,
  strong: ({ children }) => <strong className="font-medium text-text">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  blockquote: ({ children }) => (
    <blockquote className="border-l border-line-strong pl-3 text-muted">{children}</blockquote>
  ),
  hr: () => <hr className="border-line" />,
  img: ({ src, alt }) => <TextImage alt={alt} src={src} />,
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-lg border border-line bg-chrome p-3 font-mono text-xs leading-relaxed">
      {children}
    </pre>
  ),
  code: ({ children, className, node }) =>
    className === undefined && node?.position?.start.line === node?.position?.end.line ? (
      <code className="rounded bg-line px-1 py-0.5 font-mono text-xs">{children}</code>
    ) : (
      <code className="font-mono">
        <Highlight language={className?.replace('language-', '')} text={String(children ?? '')} />
      </code>
    ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line-strong px-2 py-1 font-medium">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-line px-2 py-1">{children}</td>,
};

/**
 * Um texto em Markdown (a resposta de um assistente), com GFM: títulos, listas, listas de tarefas,
 * tabelas, citações, blocos de código e imagens (as da pasta do chat por quem sabe lê-las, as da web
 * ou embutidas; de outro lugar, só o texto alternativo), nas cores e tamanhos do tema.
 */
export function Markdown({
  children,
  renderPicture,
  mention,
}: {
  readonly children: string;
  /** A quem o texto é dirigido: o nome aparece na frente, como uma menção. */
  readonly mention?: string | undefined;
  /** Quem desenha as imagens da pasta do chat (`attachments/…`). */
  readonly renderPicture?: Picture;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm break-words text-text select-text">
      <Pictures value={renderPicture}>
        <ReactMarkdown components={ELEMENTS} remarkPlugins={[remarkGfm]}>
          {mentioning(structured(children), mention)}
        </ReactMarkdown>
      </Pictures>
    </div>
  );
}
