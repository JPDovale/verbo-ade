import { useEffect, useState } from 'react';
import { transcriptionEvents } from '../../../../../shared/contracts/transcription.contract';
import type { Recording } from '../../../../../shared/schemas/transcription.schema';
import { useResources, type Resource } from '../../../shared/hooks/use-resources.hook';

const KEY = 'transcription/recordings';

/** As gravações (`null`: não deu para ler), relidas a cada aviso da transcrição. */
function resourceOf(): Resource<readonly Recording[] | null> {
  return {
    load: () =>
      window.verbo.transcription
        .list({})
        .then((listed) => (listed.ok ? listed.value.recordings : null)),
    watch: [{ channel: transcriptionEvents.changed.channel }],
  };
}

/** Os bytes de um texto em base64. */
function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** O áudio aberto para ouvir: de qual gravação e o endereço dele na página. */
interface Playing {
  readonly id: string;
  readonly source: string;
}

export interface Recordings {
  /** As gravações, da mais nova para a mais velha (`undefined` enquanto não vieram). */
  readonly list: readonly Recording[] | undefined;
  /** A última ação não deu (o motivo). */
  readonly failed: string | undefined;
  /** A gravação que a pessoa abriu para ouvir. */
  readonly playing: Playing | undefined;
  readonly transcribe: (id: string) => Promise<void>;
  readonly listen: (id: string) => Promise<void>;
  readonly remove: (id: string) => Promise<void>;
}

/** As gravações guardadas: transcrever de novo, ouvir e apagar. */
export function useRecordings(): Recordings {
  const resources = useResources([KEY], resourceOf);
  const [failed, setFailed] = useState<string>();
  const [playing, setPlaying] = useState<Playing>();
  // O áudio que sai de cena libera a memória dele.
  useEffect(() => {
    if (!playing) return;
    return () => URL.revokeObjectURL(playing.source);
  }, [playing]);
  return {
    list: resources.values.get(KEY) ?? undefined,
    failed,
    playing,
    transcribe: async (id) => {
      const heard = await window.verbo.transcription.transcribe({ id });
      setFailed(heard.ok ? undefined : heard.error.message);
    },
    listen: async (id) => {
      const audio = await window.verbo.transcription.audio({ id });
      setFailed(audio.ok ? undefined : audio.error.message);
      if (!audio.ok) return;
      const blob = new Blob([bytesOf(audio.value.data)], { type: 'audio/wav' });
      setPlaying({ id, source: URL.createObjectURL(blob) });
    },
    remove: async (id) => {
      const removed = await window.verbo.transcription.remove({ id });
      setFailed(removed.ok ? undefined : removed.error.message);
      if (removed.ok && playing?.id === id) setPlaying(undefined);
    },
  };
}
