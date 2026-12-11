import { useEffect, useRef, useState, type ReactElement } from 'react';

/** A espessura de uma barra e o espaço até a próxima, em pixels: os mesmos em qualquer largura. */
const BAR = 3;
const GAP = 2;
const STEP = BAR + GAP;
/**
 * A folga mínima de cada lado, em pixels, dentro do desenho (e não numa margem): a parede respira ao
 * lado dos vizinhos e ainda encolhe até zero, sem empurrar ninguém.
 */
const INSET = 4;
/** A altura de uma barra no silêncio (um ponto redondo): nenhum trecho da parede some. */
const FLOOR = BAR;
/** De quanto em quanto tempo uma barra nova entra na ponta, em milissegundos (umas 20 por segundo). */
const PACE = 45;
/** Quanto do caminho até o som de agora o nível anda a cada quadro: sobe rápido e desce devagar. */
const RISE = 0.5;
const FALL = 0.1;
/** Abaixo deste nível, a barra fica na cor do silêncio. */
const QUIET = 0.02;
/** O perfil das barras paradas (quem pede menos animação), repetido pela largura e escalado pelo nível. */
const PROFILE = [0.5, 0.75, 1, 0.75, 0.25, 0.5, 1, 0.25] as const;

/** A cor de uma barra: acesa com som, apagada no silêncio. */
const TONES = { loud: 'fill-accent', quiet: 'fill-line-strong' } as const;

/** O tamanho da área da parede, em pixels. */
interface Size {
  readonly width: number;
  readonly height: number;
}

export interface WaveformProps {
  /** O nível do som de agora, de 0 a 1: lido a cada quadro. */
  readonly sample: () => number;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Um número com uma casa depois da vírgula, como vai num atributo do desenho. */
function attributeOf(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** Quantas barras cabem na largura, de ponta a ponta, deixando a folga dos lados. */
function countOf(width: number): number {
  return Math.max(0, Math.floor((width - INSET * 2 + GAP) / STEP));
}

/** O nível suavizado num quadro: vai na direção do som de agora, mais depressa subindo. */
function smoothed(level: number, heard: number): number {
  return level + (heard - level) * (heard > level ? RISE : FALL);
}

/** As últimas `count` barras da história (as que faltam, no silêncio), da mais velha à mais nova. */
function fitted(history: readonly number[], count: number): number[] {
  return Array.from({ length: count }, (_, index) => history[history.length - count + index] ?? 0);
}

/** Escreve as alturas no desenho, direto no DOM: cada barra no meio da altura, do ponto ao todo. */
function paint(drawing: SVGSVGElement, levels: readonly number[], height: number): void {
  Array.from(drawing.children).forEach((bar, index) => {
    const level = levels[index] ?? 0;
    const tall = Math.min(height, FLOOR + (height - FLOOR) * level);
    bar.setAttribute('height', attributeOf(tall));
    bar.setAttribute('y', attributeOf((height - tall) / 2));
    bar.setAttribute('class', level > QUIET ? TONES.loud : TONES.quiet);
  });
}

/**
 * A parede de ondas do som de agora (o ditado gravando): barras em pé, de espessura e espaço fixos,
 * que preenchem a largura que a linha der (mais largura, mais barras). A cada quadro, lê o nível,
 * suaviza e escreve as alturas direto no desenho, sem render: a barra nova entra pela direita e as
 * antigas correm para a esquerda. Quem pede menos animação vê as barras paradas, num perfil fixo que
 * sobe e desce com o som. Só desenho: quem não vê tem o botão ao lado.
 */
export function Waveform({ sample }: WaveformProps): ReactElement {
  const box = useRef<HTMLDivElement>(null);
  const drawing = useRef<SVGSVGElement>(null);
  const read = useRef(sample);
  const history = useRef<number[]>([]);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    read.current = sample;
  });
  useEffect(() => {
    const area = box.current;
    if (!area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const width = Math.floor(area.getBoundingClientRect().width);
      const height = Math.floor(area.getBoundingClientRect().height);
      setSize((now) => (now.width === width && now.height === height ? now : { width, height }));
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  const count = countOf(size.width);
  const { height } = size;
  useEffect(() => {
    const target = drawing.current;
    if (!target || count === 0) return;
    const bars = fitted(history.current, count);
    history.current = bars;
    const still =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let level = 0;
    let last: number | undefined;
    let frame = 0;
    const tick = (now: number): void => {
      level = smoothed(level, clamp(read.current()));
      last ??= now;
      if (still) {
        paint(
          target,
          bars.map((_, index) => level * (PROFILE[index % PROFILE.length] ?? 1)),
          height,
        );
        frame = requestAnimationFrame(tick);
        return;
      }
      if (now - last >= PACE) {
        bars.shift();
        bars.push(level);
        last = now;
      }
      bars[count - 1] = level;
      paint(target, bars, height);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [count, height]);
  const offset = (size.width - (count * STEP - GAP)) / 2;
  return (
    <div aria-hidden className="relative h-5 min-w-0 flex-1 overflow-hidden" ref={box}>
      <svg className="absolute inset-0 size-full" ref={drawing}>
        {Array.from({ length: count }, (_, index) => (
          <rect
            className={TONES.quiet}
            height={FLOOR}
            key={index}
            rx={BAR / 2}
            width={BAR}
            x={offset + index * STEP}
            y={(height - FLOOR) / 2}
          />
        ))}
      </svg>
    </div>
  );
}
