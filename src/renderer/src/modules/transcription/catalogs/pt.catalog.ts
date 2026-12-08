import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  record: 'Ditar (grava e transcreve nesta máquina)',
  stop: 'Parar e transcrever',
  recording: (elapsed) => `Gravando · ${elapsed}`,
  transcribing: 'Transcrevendo…',
  microphoneFailed: (reason) => `O microfone não abriu: ${reason}`,
  modelTitle: 'Modelo de fala',
  modelAbout: (name, size) =>
    `${name}: transforma o que você fala no chat em texto, aqui nesta máquina, sem mandar o áudio para lugar nenhum. Baixado uma vez (${size}).`,
  modelReady: 'Pronto nesta máquina.',
  modelMissing: 'Ainda não baixado: o ditado precisa dele.',
  modelDownloading: (received, total) => `Baixando: ${received} de ${total}`,
  modelFailed: (reason) => `O download parou: ${reason}`,
  download: 'Baixar',
  downloadAgain: 'Tentar de novo',
  recordings: 'Gravações',
  recordingsAbout:
    'Todo ditado fica guardado aqui, com o áudio e o texto. Se um se perdeu (o app fechou no meio da gravação, a transcrição falhou), transcreva de novo e copie o texto.',
  empty: 'Nenhuma gravação ainda. Dite pelo microfone na caixa do chat.',
  recordingOf: (when, length) => `${when} · ${length}`,
  statuses: {
    recording: 'gravando',
    interrupted: 'interrompida',
    transcribing: 'transcrevendo',
    transcribed: 'transcrita',
    failed: 'falhou',
  },
  noText: 'Ainda sem texto.',
  listen: 'Ouvir',
  transcribe: 'Transcrever',
  transcribeAgain: 'Transcrever de novo',
  copy: 'Copiar o texto',
  copied: 'Copiado',
  remove: 'Apagar a gravação',
};
