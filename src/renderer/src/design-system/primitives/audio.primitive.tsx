import type { ReactElement } from 'react';

export interface AudioProps {
  /** O endereço do áudio na página (um blob). */
  readonly source: string;
  /** O que é o áudio, para quem não vê o player. */
  readonly label: string;
}

/** Um player de áudio com os controles do sistema, na largura toda, tocando assim que aparece. */
export function Audio({ source, label }: AudioProps): ReactElement {
  return (
    <audio aria-label={label} autoPlay className="h-8 w-full" controls src={source}>
      <track kind="captions" />
    </audio>
  );
}
