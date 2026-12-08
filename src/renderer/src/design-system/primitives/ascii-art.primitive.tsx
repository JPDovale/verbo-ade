import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';

/** Os caracteres, do mais leve ao mais denso: a luz de cada ponto escolhe um deles. */
const RAMP = ' .:;+*x%#@';

/**
 * As camadas da imagem, cada uma numa cor do tema e meio apagada (o fundo não pode pesar): o brilho
 * do eclipse no destaque, a aurora num tom frio e o resto (a poeira, as bordas) no tom apagado.
 */
const LAYERS = {
  faint: 'text-faint opacity-50',
  cool: 'text-syntax-property opacity-35',
  warm: 'text-accent opacity-55',
} as const;

type Layer = keyof typeof LAYERS;

/** Abaixo desta luz, a célula fica vazia: sem ela, a coroa e a aurora viram um pontilhado na tela toda. */
const FLOOR = 0.07;

/** Os caracteres da amostra que mede a célula (a largura de um e a altura da linha). */
const PROBE = 'MMMMMMMMMM';

/** A grade de caracteres que cobre a janela: colunas, linhas e a largura da célula sobre a altura. */
interface Grid {
  readonly cols: number;
  readonly rows: number;
  readonly aspect: number;
}

/** Um número de 0 a 1 fixo para cada célula: a mesma imagem toda vez, sem sorteio. */
function grainOf(x: number, y: number): number {
  let hash = Math.imul(x, 374_761_393) + Math.imul(y, 668_265_263);
  hash = Math.imul(hash ^ (hash >>> 13), 1_274_126_177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296;
}

/** De 0 a 1 entre `from` e `to`, suave nas pontas. */
function ease(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** A luz de um ponto: a do eclipse (anel e coroa) e a da aurora, cada uma de 0 a 1. */
interface Light {
  readonly warm: number;
  readonly cool: number;
}

/**
 * A luz de um ponto da imagem (em alturas de linha): um eclipse à direita do centro, o disco escuro
 * com um anel fino de luz e a coroa em raios que se apaga para fora; e faixas de aurora em diagonal,
 * mais fracas à esquerda (onde fica a barra lateral) e nunca dentro do disco.
 */
function lightAt(px: number, py: number, width: number, height: number): Light {
  const size = Math.min(width, height);
  const dx = px - width * 0.7;
  const dy = py - height * 0.52;
  const radius = size * 0.27;
  const edge = Math.hypot(dx, dy) - radius;
  const angle = Math.atan2(dy, dx);
  const ring = Math.exp(-((edge / (size * 0.02)) ** 2));
  const rays = 0.55 + 0.45 * Math.sin(angle * 7 + Math.sin(angle * 3) * 2);
  const corona = edge > 0 ? Math.exp(-edge / (size * 0.14)) * rays * 0.85 : 0;
  const wave = 0.5 + 0.5 * Math.sin(px * 0.06 + py * 0.16 + 2.4 * Math.sin(px * 0.03 - py * 0.05));
  const reach = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(px * 0.025 - 0.8));
  const outside = ease(-size * 0.01, size * 0.06, edge);
  const cool = wave ** 8 * reach * ease(0.12, 0.45, px / width) * outside;
  return { warm: Math.max(ring, corona), cool };
}

/** O caractere e a camada de uma célula, ou nada (um espaço em todas as camadas). */
function cellOf(x: number, y: number, grid: Grid): { char: string; layer: Layer } | undefined {
  const width = grid.cols * grid.aspect;
  const { warm, cool } = lightAt((x + 0.5) * grid.aspect, y + 0.5, width, grid.rows);
  const grain = grainOf(x, y);
  const dust = grain > 0.985 ? 0.25 : 0;
  const level = Math.max(warm, cool, dust);
  if (level < FLOOR) return undefined;
  const char = RAMP[Math.min(RAMP.length - 1, Math.floor(level * (RAMP.length - 1) + grain * 0.8))];
  if (char === undefined || char === ' ') return undefined;
  if (warm >= cool && warm > 0.22) return { char, layer: 'warm' };
  if (cool > warm && cool > 0.18) return { char, layer: 'cool' };
  return { char, layer: 'faint' };
}

/** A imagem inteira, uma folha de texto por camada (espaço onde a célula é de outra camada). */
function artOf(grid: Grid): Readonly<Record<Layer, string>> {
  const sheets: Record<Layer, string[]> = { faint: [], cool: [], warm: [] };
  for (let y = 0; y < grid.rows; y += 1) {
    const lines: Record<Layer, string[]> = { faint: [], cool: [], warm: [] };
    for (let x = 0; x < grid.cols; x += 1) {
      const cell = cellOf(x, y, grid);
      lines.faint.push(cell?.layer === 'faint' ? cell.char : ' ');
      lines.cool.push(cell?.layer === 'cool' ? cell.char : ' ');
      lines.warm.push(cell?.layer === 'warm' ? cell.char : ' ');
    }
    sheets.faint.push(lines.faint.join(''));
    sheets.cool.push(lines.cool.join(''));
    sheets.warm.push(lines.warm.join(''));
  }
  return {
    faint: sheets.faint.join('\n'),
    cool: sheets.cool.join('\n'),
    warm: sheets.warm.join('\n'),
  };
}

/**
 * O fundo do app feito de caracteres (ASCII art): um eclipse com a coroa de luz e faixas de aurora,
 * nas cores do tema e meio apagado, preso atrás de tudo na janela inteira. É o que o vidro das
 * janelas deixa ver. Mede a célula da fonte e refaz a grade quando a janela muda de tamanho.
 */
export function AsciiArt(): ReactElement {
  const probe = useRef<HTMLSpanElement>(null);
  const [grid, setGrid] = useState<Grid>({ cols: 0, rows: 0, aspect: 0.5 });
  useEffect(() => {
    const measure = (): void => {
      const box = probe.current?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      const cell = box.width / PROBE.length;
      setGrid({
        cols: Math.ceil(window.innerWidth / cell),
        rows: Math.ceil(window.innerHeight / box.height),
        aspect: cell / box.height,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const art = useMemo(() => artOf(grid), [grid]);
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden font-mono text-xs leading-3.5 whitespace-pre select-none"
    >
      <span className="invisible absolute" ref={probe}>
        {PROBE}
      </span>
      <pre className={`absolute inset-0 m-0 font-mono ${LAYERS.faint}`}>{art.faint}</pre>
      <pre className={`absolute inset-0 m-0 font-mono ${LAYERS.cool}`}>{art.cool}</pre>
      <pre className={`absolute inset-0 m-0 font-mono ${LAYERS.warm}`}>{art.warm}</pre>
    </div>
  );
}
