/** A pasta de configuração de um projeto, dentro da raiz dele. */
const VERBO = '.verbo';

/**
 * Onde a `.verbo` de um projeto fica, relativo à raiz do disco (`/`, ou `C:\` no Windows): o caminho
 * que um provider de documentos com raiz no disco aceita. As barras do Windows viram `/`.
 */
export function verboFolderOf(project: string): string {
  const inside = project
    .replace(/^(?:[A-Za-z]:)?[\\/]+/, '')
    .replace(/\\/g, '/')
    .replace(/\/+$/, '');
  return inside === '' ? VERBO : `${inside}/${VERBO}`;
}

/**
 * Onde ficam os arquivos de um lugar: a pasta de configuração (`~/.verbo-ade`) ou a `.verbo` de um
 * projeto, lida pelo provider com raiz no disco.
 */
export interface Place {
  /** Se o lugar é lido pelo provider com raiz no disco (um projeto). */
  readonly disk: boolean;
  /** O caminho até a pasta do lugar, para pôr antes de `agents/`, `rooms/`… (vazio ou com `/` no fim). */
  readonly base: string;
  /** De onde é um problema achado ali. */
  readonly scope: 'config' | 'project';
  /** Como um problema mostra o caminho: relativo à pasta de configuração, ou à raiz do projeto. */
  readonly shown: string;
}

/** O lugar de um projeto (o caminho da raiz dele) ou, sem projeto, a pasta de configuração. */
export function placeOf(project?: string): Place {
  if (project === undefined) return { disk: false, base: '', scope: 'config', shown: '' };
  return { disk: true, base: `${verboFolderOf(project)}/`, scope: 'project', shown: `${VERBO}/` };
}
