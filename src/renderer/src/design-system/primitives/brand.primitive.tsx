import { useId, type ReactElement } from 'react';

/**
 * As marcas dos harnesses, com o desenho intacto: a moldura em volta é um eclipse (um disco escuro
 * com a coroa de luz). Os desenhos vêm do @lobehub/icons (licença MIT).
 */
const MARKS = {
  'claude-code': {
    title: 'Claude Code',
    path: 'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z',
  },
  codex: {
    title: 'Codex',
    path: 'M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z',
  },
  /** A marca do GitHub (do Simple Icons, CC0): é dele que vêm as contas do git, não um harness. */
  github: {
    title: 'GitHub',
    path: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  },
} as const;

/* A cor de cada uma: o eclipse pinta com currentColor. */
const COLORS = {
  'claude-code': 'text-mascot-coral',
  codex: 'text-mascot-indigo',
  github: 'text-mascot-glint',
} as const;

const SIZES = {
  small: 'size-5',
  medium: 'size-6',
  /** No lugar do rosto pequeno (o cabeçalho de um chat): o mesmo quadrado, sem os detalhes. */
  mini: 'size-5',
  /** No lugar do rosto de um agente (um chat na barra lateral). */
  large: 'size-10',
} as const;

/** As marcas e as cores por um id qualquer: o que um adapter declara pode não ter marca aqui. */
const MARKS_BY_ID: Readonly<Record<string, { readonly title: string; readonly path: string }>> =
  MARKS;
const COLORS_BY_ID: Readonly<Record<string, string>> = COLORS;

export interface BrandProps {
  /** O id do fornecedor (o de um harness, o da hospedagem do código): sem marca, nada é desenhado. */
  readonly name: string;
  readonly size?: keyof typeof SIZES;
  /** Um número no canto, separando contas do mesmo provedor (a segunda assinatura do Codex). */
  readonly badge?: string | undefined;
  /**
   * Onde o número fica: no canto, por cima da marca (o padrão), ou ao lado dela, dentro da linha
   * (num botão que corta o que passa da borda, como o seletor da caixa de mensagem).
   */
  readonly badgeAt?: 'corner' | 'beside';
}

const BADGE =
  'flex size-3.5 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-micro font-medium text-chrome tabular-nums';

/**
 * O eclipse em volta do logo: a coroa (só no desenho grande), o disco escuro, a borda acesa por cima
 * e o logo na cor da marca, com um brilho. O traço do logo é de 24 × 24, no centro do quadro de 64.
 */
function Eclipse({
  logo,
  detail,
}: {
  readonly logo: string;
  readonly detail: boolean;
}): ReactElement {
  /* Ids só deste desenho (o do React, sem os sinais que o url() não aceita). */
  const prefix = `eclipse-${useId().replace(/[^a-zA-Z0-9]/g, '')}-`;
  return (
    <g transform="translate(32 32) scale(1.14) translate(-32 -32)">
      <defs>
        <radialGradient id={`${prefix}halo`}>
          <stop offset="0.4" stopColor="currentColor" stopOpacity="0.75" />
          <stop offset="0.62" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${prefix}rim`} x1="0" x2="0" y1="0" y2="1">
          <stop className="text-mascot-glint" offset="0" stopColor="currentColor" />
          <stop offset="0.35" stopColor="currentColor" stopOpacity="0.9" />
          <stop offset="0.75" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {detail && <circle cx="32" cy="32" fill={`url(#${prefix}halo)`} opacity="0.5" r="40" />}
      <circle className="text-mascot-ink" cx="32" cy="32" fill="currentColor" r="21" />
      <circle
        cx="32"
        cy="32"
        fill="none"
        opacity="0.4"
        r="21"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <g fill="none" stroke={`url(#${prefix}rim)`} transform="rotate(-30 32 32)">
        <circle cx="32" cy="32" opacity="0.3" r="21.6" strokeWidth="7" />
        <circle cx="32" cy="32" r="21" strokeWidth="3" />
      </g>
      <g fill="currentColor" transform="translate(17.6 17.6) scale(1.2)">
        <path d={logo} fillRule="evenodd" />
        <path className="text-mascot-glint" d={logo} fillRule="evenodd" opacity="0.6" />
      </g>
    </g>
  );
}

/**
 * A marca de um fornecedor (um harness, a hospedagem do código), num eclipse na cor dela e, com várias contas dele, o número da conta no canto. Um id sem marca não desenha
 * nada.
 */
export function Brand({
  name,
  size = 'medium',
  badge,
  badgeAt = 'corner',
}: BrandProps): ReactElement | null {
  const mark = MARKS_BY_ID[name];
  if (mark === undefined) return null;
  const drawing = (
    <svg
      aria-label={mark.title}
      className={`shrink-0 overflow-visible ${COLORS_BY_ID[name] ?? ''} ${SIZES[size]}`}
      role="img"
      viewBox="0 0 64 64"
    >
      <Eclipse detail={size !== 'mini'} logo={mark.path} />
    </svg>
  );
  if (badge === undefined) return drawing;
  if (badgeAt === 'beside')
    return (
      <span className="flex shrink-0 items-center gap-0.5">
        {drawing}
        <span className={BADGE}>{badge}</span>
      </span>
    );
  return (
    <span className="relative flex shrink-0">
      {drawing}
      <span className={`absolute -right-1.5 -bottom-1.5 border border-canvas ${BADGE}`}>
        {badge}
      </span>
    </span>
  );
}
