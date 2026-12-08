import type { RecordingStatus } from '../../../../../shared/schemas/transcription.schema';

/** Os textos da transcrição de voz: o botão de gravar no chat e a página das gravações. */
export interface Wording {
  /** O botão do microfone, parado. */
  readonly record: string;
  /** O mesmo botão, gravando: para e transcreve. */
  readonly stop: string;
  /** Quanto já foi gravado (o tempo já escrito). */
  readonly recording: (elapsed: string) => string;
  readonly transcribing: string;
  /** O microfone não abriu (o motivo do sistema). */
  readonly microphoneFailed: (reason: string) => string;
  readonly modelTitle: string;
  /** O que o modelo é e quanto ocupa (o nome e o tamanho já escritos). */
  readonly modelAbout: (name: string, size: string) => string;
  readonly modelReady: string;
  readonly modelMissing: string;
  /** Quanto do download já chegou (já escrito). */
  readonly modelDownloading: (received: string, total: string) => string;
  readonly modelFailed: (reason: string) => string;
  readonly download: string;
  readonly downloadAgain: string;
  readonly recordings: string;
  readonly recordingsAbout: string;
  readonly empty: string;
  /** Uma gravação: quando começou e quanto durou (já escritos). */
  readonly recordingOf: (when: string, length: string) => string;
  readonly statuses: Readonly<Record<RecordingStatus, string>>;
  readonly noText: string;
  readonly listen: string;
  readonly transcribe: string;
  readonly transcribeAgain: string;
  readonly copy: string;
  readonly copied: string;
  readonly remove: string;
}

export const enCatalog: Wording = {
  record: 'Dictate (records and transcribes on this machine)',
  stop: 'Stop and transcribe',
  recording: (elapsed) => `Recording · ${elapsed}`,
  transcribing: 'Transcribing…',
  microphoneFailed: (reason) => `The microphone did not open: ${reason}`,
  modelTitle: 'Speech model',
  modelAbout: (name, size) =>
    `${name}: turns what you say in the chat into text, here on this machine, without sending the audio anywhere. Downloaded once (${size}).`,
  modelReady: 'Ready on this machine.',
  modelMissing: 'Not downloaded yet: dictation needs it.',
  modelDownloading: (received, total) => `Downloading: ${received} of ${total}`,
  modelFailed: (reason) => `The download stopped: ${reason}`,
  download: 'Download',
  downloadAgain: 'Try again',
  recordings: 'Recordings',
  recordingsAbout:
    'Every dictation stays saved here, audio and text. If one got lost (the app closed while recording, the transcription failed), transcribe it again and copy the text.',
  empty: 'No recordings yet. Dictate with the microphone in the chat box.',
  recordingOf: (when, length) => `${when} · ${length}`,
  statuses: {
    recording: 'recording',
    interrupted: 'interrupted',
    transcribing: 'transcribing',
    transcribed: 'transcribed',
    failed: 'failed',
  },
  noText: 'No text yet.',
  listen: 'Listen',
  transcribe: 'Transcribe',
  transcribeAgain: 'Transcribe again',
  copy: 'Copy the text',
  copied: 'Copied',
  remove: 'Delete the recording',
};
