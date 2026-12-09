import { useEffect, useRef, useState, type ReactElement } from 'react';

/** Os caracteres, do mais leve ao mais denso: a luz de cada ponto escolhe um deles. */
const RAMP = ' .:;+*x%#@';

/**
 * As camadas da imagem, cada uma numa cor do tema e meio apagada, para o fundo não pesar: a poeira
 * de estrelas no tom apagado, a nebulosa (o anel do vento, as ondas e os jatos) num segundo tom, as
 * linhas do campo e os anéis do pulso no destaque fraco, os feixes, o halo e as faíscas no destaque
 * forte, e a estrela na cor do texto (clara no tema escuro, escura no claro).
 */
const LAYERS = {
  faint: 'text-faint opacity-50',
  nebula: 'text-syntax-keyword opacity-40',
  field: 'text-accent opacity-45',
  warm: 'text-accent opacity-65',
  core: 'text-text opacity-80',
} as const;

type Layer = keyof typeof LAYERS;

const ORDER: readonly Layer[] = ['faint', 'nebula', 'field', 'warm', 'core'];

/** Abaixo desta luz, a célula fica vazia: sem ela, o halo vira um pontilhado na tela toda. */
const FLOOR = 0.07;

/** Os caracteres da amostra que mede a célula (a largura de um e a altura da linha). */
const PROBE = 'MMMMMMMMMM';

/** Quanto tempo, no mínimo, entre dois quadros (uns 12 por segundo: o desfoque das janelas acompanha). */
const FRAME = 1000 / 12;

/** Uma volta da estrela, em segundos: bem mais lenta que a do sinal de trabalhando, para não distrair. */
const TURN = 18;

/** O instante mostrado sem movimento (quem pede menos animação): os feixes abertos na diagonal. */
const REST = TURN * 0.3;

/* A cena, em unidades do tamanho do pulsar na tela (1 é o lado menor da janela). */
/** O raio da estrela. */
const RADIUS = 0.05;
/** Até onde vão os feixes. */
const BEAM = 0.95;
/** O quanto o feixe abre (a tangente do meio ângulo do cone). */
const CONE = 0.16;
/** As camadas de linhas do campo (a distância máxima de cada uma) e quantas há em volta do eixo. */
const SHELLS = [0.15, 0.24, 0.35, 0.5] as const;
const MERIDIANS = 8;
/** O anel do vento no equador (dois fios) e até onde vão os jatos dos polos de rotação. */
const TORUS = [0.44, 0.52] as const;
const JET = 0.6;
/** Os anéis do pulso: a velocidade com que se abrem e quanto tempo duram, em segundos. */
const RING_SPEED = 0.085;
const RING_LIFE = 8;
/** As faíscas que correm por cada feixe. */
const SPARKS = 28;
/** Onde fica a estrela, em frações da tela (x, y): à direita e um pouco abaixo, longe da barra lateral. */
const CENTER = [0.78, 0.58] as const;
/** Até que fração da largura, a partir da esquerda, a poeira de estrelas vai rareando. */
const CLEAR = 0.45;

type Vec = readonly [number, number, number];

/** A grade de caracteres que cobre a janela: colunas, linhas e a largura da célula sobre a altura. */
interface Grid {
  readonly cols: number;
  readonly rows: number;
  readonly aspect: number;
}

/** A folha de um quadro: a luz, a camada e o caractere desenhado (de uma linha) de cada célula. */
interface Sheet {
  readonly grid: Grid;
  /** O centro do pulsar e o tamanho dele, em alturas de linha. */
  readonly cx: number;
  readonly cy: number;
  readonly size: number;
  readonly level: Float32Array;
  readonly layer: Uint8Array;
  readonly glyph: string[];
}

/** O pulsar num instante: o eixo magnético, o par que o rodeia e a força do clarão. */
interface Moment {
  readonly seconds: number;
  readonly pole: Vec;
  readonly around: readonly [Vec, Vec];
  readonly flash: number;
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function scaled(a: Vec, k: number): Vec {
  return [a[0] * k, a[1] * k, a[2] * k];
}

function sum(a: Vec, b: Vec): Vec {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit(a: Vec): Vec {
  return scaled(a, 1 / Math.hypot(a[0], a[1], a[2]));
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** A parte depois da vírgula. */
function fraction(value: number): number {
  return value - Math.floor(value);
}

/**
 * O eixo de rotação (x para a direita, y para baixo, z para quem olha): para cima e um pouco para
 * quem olha. Com ele, os dois lados do plano do equador.
 */
const SPIN = unit([0.16, -1, 0.34]);
const SIDE = unit(cross(SPIN, [0, 0, 1]));
const BACK = cross(SPIN, SIDE);
/** O ângulo entre o eixo magnético (o dos feixes) e o de rotação. */
const TILT = 0.9;

/** O eixo magnético numa fase da volta: gira em volta do de rotação, inclinado. */
function poleAt(phase: number): Vec {
  const swing = sum(scaled(SIDE, Math.cos(phase)), scaled(BACK, Math.sin(phase)));
  return unit(sum(scaled(SPIN, Math.cos(TILT)), scaled(swing, Math.sin(TILT))));
}

/** A fase (de 0 a 1 da volta) em que um polo mais aponta para quem olha, e o quanto aponta. */
interface Peak {
  readonly at: number;
  readonly z: number;
}

/** O pico de cada polo, achado volta afora: o do norte (o eixo) e o do sul (o oposto). */
function peaksOf(): { readonly north: Peak; readonly south: Peak } {
  let north: Peak = { at: 0, z: -1 };
  let south: Peak = { at: 0, z: -1 };
  for (let step = 0; step < 720; step += 1) {
    const at = step / 720;
    const z = poleAt(at * Math.PI * 2)[2];
    if (z > north.z) north = { at, z };
    if (-z > south.z) south = { at, z: -z };
  }
  return { north, south };
}

const PEAKS = peaksOf();

/** O quanto um feixe aponta para quem olha (de 0 a 1, só bem perto do máximo): o clarão. */
function facing(z: number, peak: number): number {
  return clamp((z - 0.2) / (peak - 0.2)) ** 6;
}

function momentAt(seconds: number): Moment {
  const pole = poleAt((seconds / TURN) * Math.PI * 2);
  const first = unit(cross(pole, SPIN));
  return {
    seconds,
    pole,
    around: [first, cross(pole, first)],
    flash: Math.max(facing(pole[2], PEAKS.north.z), facing(-pole[2], PEAKS.south.z)),
  };
}

/** Um número de 0 a 1 fixo para cada célula: a mesma poeira toda vez, sem sorteio. */
function grainOf(x: number, y: number): number {
  let hash = Math.imul(x, 374_761_393) + Math.imul(y, 668_265_263);
  hash = Math.imul(hash ^ (hash >>> 13), 1_274_126_177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296;
}

/** O caractere de um traço na direção dada (na tela, em unidades da cena): `-`, `\`, `|` ou `/`. */
function strokeOf(dx: number, dy: number, aspect: number): string {
  const angle = fraction(Math.atan2(dy, dx / aspect) / Math.PI);
  if (angle < 0.125 || angle >= 0.875) return '-';
  if (angle < 0.375) return '\\';
  if (angle < 0.625) return '|';
  return '/';
}

/** A luz de um traço: quanta, em que camada e (numa linha) o caractere dela. */
interface Ink {
  readonly level: number;
  readonly layer: Layer;
  readonly glyph?: string;
}

/** O pincel de uma curva: a luz em cada ponto dela (de 0 a 1) e a camada. */
interface Brush {
  readonly level: (t: number) => number;
  readonly layer: Layer;
}

/** Acende uma célula se a luz dada for mais forte que a que ela já tem. */
function light(sheet: Sheet, index: number, { level, layer, glyph = '' }: Ink): void {
  if (level <= (sheet.level[index] ?? 0)) return;
  sheet.level[index] = level;
  sheet.layer[index] = ORDER.indexOf(layer);
  sheet.glyph[index] = glyph;
}

/**
 * Desenha um ponto da cena (em 3D) como um traço na direção do próximo: escondido atrás da
 * estrela, e mais fraco do lado de trás.
 */
function stroke(sheet: Sheet, at: Vec, next: Vec, { level, layer }: Ink): void {
  if (at[2] < 0 && Math.hypot(at[0], at[1]) < RADIUS) return;
  const { grid, cx, cy, size } = sheet;
  const col = Math.round((cx + at[0] * size) / grid.aspect - 0.5);
  const row = Math.round(cy + at[1] * size - 0.5);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return;
  const depth = 0.7 + 0.3 * Math.sign(at[2]);
  const glyph = strokeOf(next[0] - at[0], next[1] - at[1], grid.aspect);
  light(sheet, row * grid.cols + col, { level: level * depth, layer, glyph });
}

/** Uma curva da cena, amostrada em `steps` pontos (de 0 a 1), desenhada traço a traço. */
function curve(sheet: Sheet, steps: number, point: (t: number) => Vec, brush: Brush): void {
  for (let step = 0; step < steps; step += 1) {
    const t = step / steps;
    stroke(sheet, point(t), point(t + 1 / steps), { level: brush.level(t), layer: brush.layer });
  }
}

/**
 * As linhas do campo magnético: as do dipolo (r = L·sen²θ), em várias camadas e em volta do eixo
 * magnético, saindo de um polo e voltando no outro, com uma corrente de luz que anda por elas.
 */
function field(sheet: Sheet, moment: Moment): void {
  const [first, second] = moment.around;
  SHELLS.forEach((shell, layer) => {
    const start = Math.asin(Math.sqrt(RADIUS / shell));
    for (let meridian = 0; meridian < MERIDIANS; meridian += 1) {
      const turn = (meridian / MERIDIANS) * Math.PI * 2 + layer * 0.4;
      const out = sum(scaled(first, Math.cos(turn)), scaled(second, Math.sin(turn)));
      curve(
        sheet,
        Math.round(shell * 320),
        (t) => {
          const theta = start + t * (Math.PI - 2 * start);
          const r = shell * Math.sin(theta) ** 2;
          return sum(scaled(moment.pole, r * Math.cos(theta)), scaled(out, r * Math.sin(theta)));
        },
        {
          level: (t) =>
            (0.5 - shell * 0.35) * (0.7 + 0.3 * Math.sin(t * 18 - moment.seconds * 2.2 + meridian)),
          layer: 'field',
        },
      );
    }
  });
}

/** Um anel no plano do equador, do raio dado, ondulando devagar. */
function ringOf(radius: number, seconds: number): (t: number) => Vec {
  return (t) => {
    const angle = t * Math.PI * 2;
    const r = radius * (1 + 0.04 * Math.sin(angle * 3 + seconds * 0.4));
    return sum(scaled(SIDE, r * Math.cos(angle)), scaled(BACK, r * Math.sin(angle)));
  };
}

/**
 * A nebulosa do vento do pulsar: dois fios de anel no equador, que ondulam devagar; as ondas que
 * nascem perto da estrela e se afastam por ele; e os dois jatos que saem pelos polos de rotação.
 */
function nebula(sheet: Sheet, seconds: number): void {
  TORUS.forEach((radius) =>
    curve(sheet, 420, ringOf(radius, seconds), { level: () => 0.4, layer: 'nebula' }),
  );
  for (let wisp = 0; wisp < 3; wisp += 1) {
    const age = fraction(seconds * 0.025 + wisp / 3);
    curve(sheet, 300, ringOf(0.12 + age * 0.3, seconds), {
      level: () => 0.38 * (1 - age),
      layer: 'nebula',
    });
  }
  [1, -1].forEach((side) =>
    curve(
      sheet,
      90,
      (t) => {
        const along = RADIUS + t * (JET - RADIUS);
        const wiggle = 0.012 * Math.sin(along * 40 - seconds * 3);
        return sum(scaled(SPIN, side * along), scaled(SIDE, wiggle));
      },
      { level: (t) => 0.5 * (1 - t), layer: 'nebula' },
    ),
  );
}

/** As faíscas que correm pelos dois feixes, para fora, cada uma no próprio passo e lugar do cone. */
function sparks(sheet: Sheet, moment: Moment): void {
  const [first, second] = moment.around;
  for (let spark = 0; spark < SPARKS * 2; spark += 1) {
    const side = spark % 2 === 0 ? 1 : -1;
    const pace = 0.08 + fraction(spark * 0.371) * 0.1;
    const travel = fraction(spark * 0.618 + moment.seconds * pace);
    const along = RADIUS + travel * (BEAM - RADIUS);
    const turn = spark * 2.4;
    const off = (fraction(spark * 0.731) - 0.5) * 1.4 * CONE * along;
    const across = sum(scaled(first, Math.cos(turn) * off), scaled(second, Math.sin(turn) * off));
    const at = sum(scaled(moment.pole, side * along), across);
    const ahead = sum(scaled(moment.pole, side * (along + 0.02)), across);
    stroke(sheet, at, ahead, { level: 0.95 * (1 - travel), layer: 'warm' });
  }
}

/** A luz dos feixes num ponto da tela: o cone de cada polo, com nós de luz que correm para fora. */
function beamAt(qx: number, qy: number, moment: Moment): number {
  const [px, py, pz] = moment.pole;
  const reach = px * px + py * py;
  if (reach < 1e-4) return 0;
  const along = (qx * px + qy * py) / reach;
  const distance = Math.abs(along);
  if (distance < RADIUS || distance > BEAM) return 0;
  if (Math.sign(along) * pz < 0 && Math.hypot(qx, qy) < RADIUS * 1.2) return 0;
  const across = Math.hypot(qx - along * px, qy - along * py);
  const spread = CONE * distance + 0.006;
  if (across > spread) return 0;
  const out = (distance - RADIUS) / (BEAM - RADIUS);
  const knots = 0.72 + 0.28 * Math.sin(distance * 48 - moment.seconds * 5);
  const strands = 0.85 + 0.15 * Math.sin((across / spread) * 9 + distance * 12);
  const shape = (1 - across / spread) ** 1.4 * (1 - out) ** 1.2;
  return shape * knots * strands * (0.8 + 0.5 * moment.flash);
}

/** A luz dos anéis do pulso num ponto: um anel nasce a cada clarão e se abre, apagando. */
function ringsAt(distance: number, seconds: number): number {
  let best = 0;
  for (const peak of [PEAKS.north.at, PEAKS.south.at]) {
    const latest = Math.floor(seconds / TURN - peak);
    for (let turn = latest; turn >= latest - Math.ceil(RING_LIFE / TURN); turn -= 1) {
      const age = seconds - (turn + peak) * TURN;
      if (age < 0 || age > RING_LIFE) continue;
      const radius = RADIUS + age * RING_SPEED;
      const band = 0.008 + age * 0.002;
      const fade = (1 - age / RING_LIFE) ** 1.5;
      best = Math.max(best, Math.exp(-(((distance - radius) / band) ** 2)) * 0.6 * fade);
    }
  }
  return best;
}

/** A estrela num ponto do disco: a esfera sombreada, com as calotas dos polos magnéticos acesas. */
function starAt(qx: number, qy: number, distance: number, moment: Moment): number {
  const depth = Math.sqrt(1 - (distance / RADIUS) ** 2);
  const normal: Vec = [qx / RADIUS, qy / RADIUS, depth];
  const toward = dot(normal, moment.pole);
  const caps = Math.max(0, toward) ** 8 + Math.max(0, -toward) ** 8;
  return Math.min(1, 0.3 + 0.5 * depth + 0.7 * caps);
}

/**
 * A poeira de estrelas de uma célula: cintila e acende quando o feixe passa por cima. Rareia para a
 * esquerda, onde fica a barra lateral, e some na beirada.
 */
function dust(sheet: Sheet, index: number, beam: number, seconds: number): void {
  const { cols } = sheet.grid;
  const col = index % cols;
  const grain = grainOf(col, Math.floor(index / cols));
  const left = Math.min(1, col / (cols * CLEAR));
  if (grain <= 1 - 0.016 * left) return;
  const twinkle = 0.14 + 0.12 * (0.5 + 0.5 * Math.sin(seconds * 1.7 + grain * 900));
  light(sheet, index, {
    level: twinkle + beam * 0.8,
    layer: beam > 0.2 ? 'warm' : 'faint',
    glyph: '+',
  });
}

/** A luz de cada célula que não vem de uma linha: a estrela, o halo, os feixes, os anéis e a poeira. */
function glow(sheet: Sheet, moment: Moment): void {
  const { grid, cx, cy, size } = sheet;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const index = row * grid.cols + col;
      const qx = ((col + 0.5) * grid.aspect - cx) / size;
      const qy = (row + 0.5 - cy) / size;
      const distance = Math.hypot(qx, qy);
      if (distance < RADIUS) {
        light(sheet, index, { level: starAt(qx, qy, distance, moment), layer: 'core' });
        continue;
      }
      const reach = 0.025 + 0.06 * moment.flash;
      const halo = Math.exp(-(distance - RADIUS) / reach) * (0.22 + 0.78 * moment.flash);
      const beam = beamAt(qx, qy, moment);
      light(sheet, index, { level: Math.max(halo, beam), layer: 'warm' });
      const ring = ringsAt(distance, moment.seconds);
      if (ring > 0.05)
        light(sheet, index, { level: ring, layer: 'field', glyph: strokeOf(-qy, qx, grid.aspect) });
      dust(sheet, index, beam, moment.seconds);
    }
  }
}

/** O caractere de uma célula: vazio no escuro, o traço da linha que passa ou o da luz que ela tem. */
function charOf(sheet: Sheet, index: number, col: number, row: number): string {
  const level = sheet.level[index] ?? 0;
  if (level < FLOOR) return ' ';
  const glyph = sheet.glyph[index] ?? '';
  if (glyph !== '' && level > 0.2) return glyph;
  const step = Math.floor(level * (RAMP.length - 1) + grainOf(col, row) * 0.8);
  return RAMP[Math.min(RAMP.length - 1, step)] ?? ' ';
}

/** O texto de cada camada, a partir da folha: espaço onde a célula é de outra camada (ou escura). */
function textOf(sheet: Sheet): Readonly<Record<Layer, string>> {
  const { grid } = sheet;
  const lines: Record<Layer, string[]> = { faint: [], nebula: [], field: [], warm: [], core: [] };
  for (let row = 0; row < grid.rows; row += 1) {
    const cells: Record<Layer, string[]> = { faint: [], nebula: [], field: [], warm: [], core: [] };
    for (let col = 0; col < grid.cols; col += 1) {
      const index = row * grid.cols + col;
      const owner = ORDER[sheet.layer[index] ?? 0] ?? 'faint';
      const char = charOf(sheet, index, col, row);
      ORDER.forEach((layer) => cells[layer].push(layer === owner ? char : ' '));
    }
    ORDER.forEach((layer) => lines[layer].push(cells[layer].join('')));
  }
  return {
    faint: lines.faint.join('\n'),
    nebula: lines.nebula.join('\n'),
    field: lines.field.join('\n'),
    warm: lines.warm.join('\n'),
    core: lines.core.join('\n'),
  };
}

/** O quadro de um instante: a cena inteira desenhada na grade, uma folha de texto por camada. */
function artOf(grid: Grid, seconds: number): Readonly<Record<Layer, string>> {
  const width = grid.cols * grid.aspect;
  const cells = grid.cols * grid.rows;
  const sheet: Sheet = {
    grid,
    cx: width * CENTER[0],
    cy: grid.rows * CENTER[1],
    size: Math.min(width, grid.rows) * 0.95,
    level: new Float32Array(cells),
    layer: new Uint8Array(cells),
    glyph: Array.from({ length: cells }, () => ''),
  };
  const moment = momentAt(seconds);
  nebula(sheet, seconds);
  field(sheet, moment);
  sparks(sheet, moment);
  glow(sheet, moment);
  return textOf(sheet);
}

/**
 * O fundo do app feito de caracteres (ASCII art): o pulsar em grande e em detalhe, do qual o sinal
 * de trabalhando é a versão reduzida. Uma estrela de nêutrons em 3D: a esfera com as calotas
 * quentes, o eixo magnético inclinado girando em volta do de rotação, os feixes que encurtam e
 * clareiam quando apontam para quem olha (o clarão), com nós de luz e faíscas correndo para fora,
 * as linhas do campo do dipolo, os anéis do pulso que se abrem a cada clarão, a nebulosa do vento
 * (o anel do equador, as ondas e os jatos) e as estrelas, que cintilam e acendem quando o feixe
 * passa. Nas cores do tema e meio apagado, preso atrás de tudo; é o que o vidro das janelas deixa
 * ver. Refaz a grade quando a janela muda de tamanho; quem pede menos animação vê um quadro parado.
 */
export function AsciiArt(): ReactElement {
  const probe = useRef<HTMLSpanElement>(null);
  const sheets = useRef<Partial<Record<Layer, HTMLPreElement | null>>>({});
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
  useEffect(() => {
    if (grid.cols === 0) return;
    const draw = (seconds: number): void => {
      const art = artOf(grid, seconds);
      ORDER.forEach((layer) => {
        const sheet = sheets.current[layer];
        if (sheet) sheet.textContent = art[layer];
      });
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(REST);
      return;
    }
    let frame = 0;
    let last = -FRAME;
    const tick = (now: number): void => {
      if (now - last >= FRAME) {
        last = now;
        draw(now / 1000);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [grid]);
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden font-mono text-xs leading-3.5 whitespace-pre select-none"
    >
      <span className="invisible absolute" ref={probe}>
        {PROBE}
      </span>
      {ORDER.map((layer) => (
        <pre
          className={`absolute inset-0 m-0 font-mono ${LAYERS[layer]}`}
          key={layer}
          ref={(sheet) => {
            sheets.current[layer] = sheet;
          }}
        />
      ))}
    </div>
  );
}
