import { z } from 'zod';
import { storedFile } from '../kernel/stored';

/** A taxa do áudio gravado: 16 kHz, mono, PCM de 16 bits (a que o modelo de fala ouve). */
export const SAMPLE_RATE = 16_000;

/** O id de uma gravação: `rec-` e um sufixo aleatório. */
export const recordingIdSchema = z.string().regex(/^rec-[a-z0-9-]+$/);

/**
 * Em que pé uma gravação está:
 * - `recording`: o áudio ainda está chegando;
 * - `interrupted`: parou sem a pessoa parar (o app ou o servidor caiu, outra gravação começou);
 *   o áudio que chegou está no disco e dá para transcrever;
 * - `transcribing`: o modelo está ouvindo;
 * - `transcribed`: o texto está pronto;
 * - `failed`: a transcrição não deu (o motivo vai em `error`).
 */
const recordingStatusSchema = z.enum([
  'recording',
  'interrupted',
  'transcribing',
  'transcribed',
  'failed',
]);

export type RecordingStatus = z.infer<typeof recordingStatusSchema>;

/**
 * Uma gravação, em `<pasta privada>/recordings/<id>/recording.json`: quando começou, quanto áudio
 * chegou (em segundos), em que pé ela está, o texto e o erro da última transcrição. O áudio fica ao
 * lado, um arquivo por pedaço (`chunks/<número>.pcm`), gravado assim que chega: um app que cai no
 * meio da fala não perde o que já foi dito.
 */
const recordingFileSchema = z.strictObject({
  version: z.literal(1),
  id: recordingIdSchema,
  startedAt: z.iso.datetime(),
  seconds: z.number().min(0),
  status: recordingStatusSchema,
  text: z.string(),
  error: z.string().nullable(),
});

export const recordingFileStored = storedFile(recordingFileSchema, 1, {});

export type RecordingFile = z.infer<typeof recordingFileSchema>;

/** Uma gravação como a interface a vê. */
export const recordingSchema = recordingFileSchema.omit({ version: true });

export type Recording = z.infer<typeof recordingSchema>;

/**
 * Os modelos de fala que o app sabe baixar, na ordem em que aparecem: o Parakeet TDT 0.6B v3 (o
 * padrão) e o Whisper large-v3-turbo.
 */
export const speechModelIdSchema = z.enum(['parakeet-tdt-0.6b-v3', 'whisper-large-v3-turbo']);

export type SpeechModelId = z.infer<typeof speechModelIdSchema>;

/**
 * Um modelo de fala nesta máquina: `missing` (ainda não baixado), `downloading` (com quanto já
 * chegou, em bytes, de quanto), `ready` ou `failed` (o download não deu; `error` diz por quê).
 */
export const speechModelSchema = z.strictObject({
  id: speechModelIdSchema,
  name: z.string(),
  status: z.enum(['missing', 'downloading', 'ready', 'failed']),
  received: z.number().int().min(0),
  total: z.number().int().min(0),
  error: z.string().nullable(),
});

export type SpeechModel = z.infer<typeof speechModelSchema>;

/** Os modelos de fala, na ordem do catálogo, e o escolhido (o que o ditado usa). */
export const speechModelsSchema = z.strictObject({
  selected: speechModelIdSchema,
  models: z.array(speechModelSchema),
});

export type SpeechModels = z.infer<typeof speechModelsSchema>;

/**
 * O modelo de fala escolhido nesta máquina, em `<pasta privada>/transcription.yaml` (sem ele, o
 * Parakeet). Fica na pasta privada, como os modelos baixados: a escolha é desta máquina.
 */
const speechChoiceFileSchema = z.strictObject({
  version: z.literal(1),
  model: speechModelIdSchema.optional(),
});

export const speechChoiceFileStored = storedFile(speechChoiceFileSchema, 1, {});

/**
 * Os ajustes do ditado nesta máquina: de quanto em quanto áudio (em ms) um pedaço vai ao servidor,
 * quantas threads da CPU o modelo de fala usa e se o microfone tira o ruído.
 */
export const dictationSchema = z.strictObject({
  chunk: z.number().int().min(500).max(5000),
  threads: z.number().int().min(1).max(256),
  noiseSuppression: z.boolean(),
});

export type Dictation = z.infer<typeof dictationSchema>;

/**
 * Os ajustes do ditado como o servidor os dá: os escolhidos, os padrões desta máquina e quantos
 * núcleos ela tem (o teto das threads).
 */
export const tuningSchema = z.strictObject({
  dictation: dictationSchema,
  defaults: dictationSchema,
  cores: z.number().int().min(1),
});

export type Tuning = z.infer<typeof tuningSchema>;

/**
 * O que o gravador usa quando não consegue ler os ajustes (um servidor de antes deles): pedaços de
 * 1 s, com o ruído tirado.
 */
export const DICTATION_DEFAULTS: Omit<Dictation, 'threads'> = {
  chunk: 1000,
  noiseSuppression: true,
};

/**
 * O `dictation.yaml` da pasta privada (nunca versionado: as threads valem para os núcleos desta
 * máquina): cada ajuste opcional, e um ausente é o padrão.
 */
const dictationFileSchema = z.strictObject({
  version: z.literal(1),
  chunk: dictationSchema.shape.chunk.optional(),
  threads: dictationSchema.shape.threads.optional(),
  noiseSuppression: dictationSchema.shape.noiseSuppression.optional(),
});

export const dictationFileStored = storedFile(dictationFileSchema, 1, {});

/** Um pedaço de áudio: PCM de 16 bits, 16 kHz, mono, em base64 (até uns 30 s por pedaço). */
export const pcmChunkSchema = z
  .string()
  .min(1)
  .max(1_400_000)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/);
