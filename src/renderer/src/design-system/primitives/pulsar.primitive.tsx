import type { ReactElement } from 'react';

/**
 * O sinal de trabalhando: uma estrela pulsar. O núcleo pulsa, dois feixes giram em volta dele e, a
 * cada pulso, um anel se abre e se apaga, tudo dentro do próprio quadrado. Sem movimento (quem pede
 * menos animação), fica só a estrela parada com os feixes.
 */
export function Pulsar({ label }: { readonly label: string }): ReactElement {
  return (
    <output
      aria-label={label}
      className="relative inline-flex size-5 shrink-0 items-center justify-center"
    >
      <span className="absolute inset-0.5 rounded-full border border-accent opacity-0 motion-safe:animate-pulsar-ring" />
      <span className="absolute flex w-5 items-center justify-between motion-safe:animate-pulsar-beam">
        <span className="h-px w-1.5 rounded-full bg-mascot-amber" />
        <span className="h-px w-1.5 rounded-full bg-mascot-amber" />
      </span>
      <span className="size-1.5 rounded-full bg-accent motion-safe:animate-pulsar-core" />
    </output>
  );
}
