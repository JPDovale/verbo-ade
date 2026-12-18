import type { RecordingStatus } from '../../../../../shared/schemas/transcription.schema';

/** Os textos da transcrição de voz: o botão de gravar no chat e a página das gravações. */
export interface Wording {
  /** O botão do microfone, parado. */
  readonly record: string;
  /** O mesmo botão, gravando: para e transcreve. */
  readonly stop: string;
  /** Ao lado dele, gravando: para sem transcrever (o rótulo e a dica do botão, sem texto visível). */
  readonly cancel: string;
  readonly transcribing: string;
  /** O microfone sem o modelo de fala nesta máquina: onde baixá-lo. */
  readonly needsModel: string;
  /** O microfone não abriu (o motivo do sistema). */
  readonly microphoneFailed: (reason: string) => string;
  readonly modelTitle: string;
  /** Baixado: quanto ocupa (já escrito) e que o áudio não sai da máquina. */
  readonly modelAbout: (size: string) => string;
  /** O modelo que o ditado usa (a marca no cartão dele). */
  readonly modelInUse: string;
  /** Escolher o modelo do cartão para o ditado. */
  readonly useModel: string;
  /** Remover os arquivos do modelo desta máquina (o rótulo do botão, sem texto visível). */
  readonly eraseModel: string;
  /** O escolhido ainda por baixar: quanto (já escrito), e que o ditado precisa dele. */
  readonly modelMissing: (size: string) => string;
  /** Um modelo não escolhido ainda por baixar: só quanto (já escrito). */
  readonly modelToDownload: (size: string) => string;
  /** Quanto do download já chegou (já escrito). */
  readonly modelDownloading: (received: string, total: string) => string;
  readonly modelFailed: (reason: string) => string;
  readonly download: string;
  readonly downloadAgain: string;
  readonly recordings: string;
  readonly empty: string;
  /** Pressionar a gravação abre o texto todo e o áudio. */
  readonly show: string;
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
  cancel: 'Cancel dictation (the recording stays in Settings → Transcription)',
  transcribing: 'Transcribing…',
  needsModel: 'Download the speech model in Settings › Transcription to dictate.',
  microphoneFailed: (reason) => `The microphone did not open: ${reason}`,
  modelTitle: 'Speech model',
  modelAbout: (size) => `${size} · the audio never leaves this machine`,
  modelInUse: 'In use',
  useModel: 'Use this one',
  eraseModel: 'Remove the model',
  modelMissing: (size) => `${size} to download · dictation needs it`,
  modelToDownload: (size) => `${size} to download`,
  modelDownloading: (received, total) => `Downloading: ${received} of ${total}`,
  modelFailed: (reason) => `The download stopped: ${reason}`,
  download: 'Download',
  downloadAgain: 'Try again',
  recordings: 'Recordings',
  empty: 'No recordings yet. Dictate with the microphone in the chat.',
  show: 'Show the whole text and the audio',
  recordingOf: (when, length) => `${when} · ${length}`,
  statuses: {
    recording: 'recording',
    interrupted: 'interrupted',
    transcribing: 'transcribing',
    transcribed: 'transcribed',
    failed: 'failed',
  },
  noText: 'No text yet',
  listen: 'Listen',
  transcribe: 'Transcribe',
  transcribeAgain: 'Transcribe again',
  copy: 'Copy the text',
  copied: 'Copied',
  remove: 'Delete the recording',
};
