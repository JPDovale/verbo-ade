import { useId, type ReactElement } from 'react';

/** Um feixe, do polo para fora: estreito junto da estrela, abrindo e se apagando na ponta. */
const BEAM = 'M1.8 -0.7 L12 -3.2 Q13 0 12 3.2 L1.8 0.7 Z';

/**
 * O sinal de trabalhando: uma estrela pulsar, a estrela de nêutrons que gira e varre o céu com dois
 * feixes de luz. No centro, o núcleo quente; dos polos saem os dois feixes, cônicos, que se apagam
 * para fora, e em volta ficam as linhas do campo magnético. Feixes e campo giram juntos, inclinados,
 * e a cada meia volta, quando um feixe passa por quem olha, a estrela dá um clarão curto: o pulso.
 * Sem movimento (quem pede menos animação), fica a estrela parada, com os feixes e o campo.
 */
export function Pulsar({ label }: { readonly label: string }): ReactElement {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const halo = `pulsar-${id}-halo`;
  const beam = `pulsar-${id}-beam`;
  return (
    <output aria-label={label} className="inline-flex size-5 shrink-0">
      <svg
        aria-hidden="true"
        className="size-full overflow-visible text-accent"
        viewBox="-12 -12 24 24"
      >
        <defs>
          <radialGradient id={halo}>
            <stop offset="0" stopColor="currentColor" stopOpacity="0.9" />
            <stop offset="0.45" stopColor="currentColor" stopOpacity="0.3" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={beam} x1="1.8" x2="12" y1="0" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="1" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle
          className="origin-center transform-fill motion-safe:animate-pulsar-flash"
          fill={`url(#${halo})`}
          r="8"
        />
        <g className="origin-center transform-fill motion-safe:animate-pulsar-spin">
          <g transform="rotate(-30)">
            <g fill="none" stroke="currentColor" strokeOpacity="0.4" strokeWidth="0.5">
              <ellipse cy="-2.6" rx="4.6" ry="2.6" />
              <ellipse cy="2.6" rx="4.6" ry="2.6" />
            </g>
            <path d={BEAM} fill={`url(#${beam})`} />
            <path d={BEAM} fill={`url(#${beam})`} transform="rotate(180)" />
          </g>
        </g>
        <circle fill="currentColor" r="2.6" />
        <circle
          className="origin-center transform-fill text-mascot-glint motion-safe:animate-pulsar-flash"
          fill="currentColor"
          r="1.4"
        />
      </svg>
    </output>
  );
}
