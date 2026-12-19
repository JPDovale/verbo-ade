import type { Language } from '../../../../../shared/schemas/settings.schema';
import { enCatalog, type Wording as Catalog } from '../catalogs/en.catalog';
import { ptCatalog } from '../catalogs/pt.catalog';
import { useFormats } from '../../language/hooks/use-formats.hook';
import { useText } from '../../language/hooks/use-text.hook';

/** Os textos da transcrição, com os tempos, as datas e os tamanhos ainda por escrever. */
export interface Wording extends Omit<
  Catalog,
  | 'modelAbout'
  | 'modelMissing'
  | 'modelToDownload'
  | 'modelDownloading'
  | 'recordingOf'
  | 'dictation'
> {
  readonly modelAbout: (bytes: number) => string;
  readonly modelMissing: (bytes: number) => string;
  readonly modelToDownload: (bytes: number) => string;
  readonly modelDownloading: (received: number, total: number) => string;
  /** Uma gravação: quando começou (ISO) e quantos segundos tem. */
  readonly recordingOf: (startedAt: string, seconds: number) => string;
  /** Os ajustes do ditado, com o pedaço em ms e os núcleos ainda por escrever. */
  readonly dictation: Omit<Catalog['dictation'], 'seconds' | 'threadsHint'> & {
    readonly seconds: (ms: number) => string;
    readonly threadsHint: (cores: number) => string;
  };
}

const CATALOGS: Readonly<Record<Language, Catalog>> = { en: enCatalog, pt: ptCatalog };

/** Os textos da transcrição de voz, no idioma da interface. */
export function useWording(): Wording {
  const catalog = CATALOGS[useText().locale];
  const { elapsed, memory, date, decimal, number } = useFormats();
  return {
    ...catalog,
    modelAbout: (bytes) => catalog.modelAbout(memory(bytes)),
    modelMissing: (bytes) => catalog.modelMissing(memory(bytes)),
    modelToDownload: (bytes) => catalog.modelToDownload(memory(bytes)),
    modelDownloading: (received, total) =>
      catalog.modelDownloading(memory(received), memory(total)),
    recordingOf: (startedAt, seconds) =>
      catalog.recordingOf(date(Date.parse(startedAt)), elapsed(Math.round(seconds))),
    dictation: {
      ...catalog.dictation,
      seconds: (ms) => catalog.dictation.seconds(decimal(ms / 1000)),
      threadsHint: (cores) => catalog.dictation.threadsHint(number(cores)),
    },
  };
}
