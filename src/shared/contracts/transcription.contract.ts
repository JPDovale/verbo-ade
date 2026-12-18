import { z } from 'zod';
import { defineContract } from '../kernel/contract';
import { defineEvents } from '../kernel/events';
import {
  dictationSchema,
  pcmChunkSchema,
  recordingIdSchema,
  recordingSchema,
  speechModelSchema,
  tuningSchema,
} from '../schemas/transcription.schema';

const byId = z.strictObject({ id: recordingIdSchema });

/**
 * A transcrição de voz: a pessoa grava no chat, o áudio vai em pedaços para o servidor (gravados no
 * disco assim que chegam) e, ao parar, o modelo de fala desta máquina o transforma em texto. As
 * gravações ficam guardadas: uma que se perdeu (o app caiu, a transcrição falhou) é achada e
 * transcrita de novo em Configurações.
 */
export const transcriptionContract = defineContract('transcription', {
  /** O modelo de fala nesta máquina: se já foi baixado, e quanto do download já chegou. */
  model: { input: z.strictObject({}), output: speechModelSchema },
  /** Começa a baixar o modelo (uma vez só, mesmo com dois pedidos), e devolve como ele está. */
  download: { input: z.strictObject({}), output: speechModelSchema },
  /** Começa uma gravação nova; uma que ainda estava gravando fica interrompida. */
  start: { input: z.strictObject({}), output: recordingSchema },
  /** Um pedaço de áudio da gravação, na ordem (`sequence` começa em 0). */
  append: {
    input: byId.extend({ sequence: z.number().int().min(0), data: pcmChunkSchema }),
    output: recordingSchema,
  },
  /**
   * Transcreve a gravação com o que chegou dela: parar de gravar é isso. Também serve para
   * transcrever de novo uma que falhou ou foi interrompida. Devolve a gravação já com o texto.
   */
  transcribe: { input: byId, output: recordingSchema },
  /** As gravações guardadas, da mais nova para a mais velha. */
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ recordings: z.array(recordingSchema) }),
  },
  /** O áudio de uma gravação, num WAV em base64, para ouvir. */
  audio: { input: byId, output: z.strictObject({ data: z.string() }) },
  /** Apaga a gravação: o áudio e o texto. */
  remove: { input: byId, output: byId },
  /**
   * Para a gravação no ar sem transcrever: o que se ouviu dela é esquecido, e o áudio fica guardado,
   * com a gravação interrompida, para recuperar em Configurações. Uma que já estava interrompida
   * volta como está. Devolve a gravação.
   */
  cancel: { input: byId, output: recordingSchema },
  /** Os ajustes do ditado nesta máquina (sem o `dictation.yaml`, os padrões), os padrões e os núcleos. */
  tuning: { input: z.strictObject({}), output: tuningSchema },
  /**
   * Grava os ajustes do ditado (o arquivo inteiro) e devolve como ficaram; threads acima dos núcleos
   * desta máquina são recusadas (`too-many-threads`). Valem no próximo ditado.
   */
  tune: { input: z.strictObject({ dictation: dictationSchema }), output: tuningSchema },
});

/**
 * O que o servidor avisa: `changed`, uma gravação, o modelo ou os ajustes do ditado mudaram (quem
 * mostra relê); `heard`, o texto que já se ouviu da gravação no ar, a cada trecho ouvido.
 */
export const transcriptionEvents = defineEvents('transcription', {
  changed: z.strictObject({}),
  /**
   * Todo o texto ouvido da gravação até agora (os trechos juntos, na ordem), não só o último trecho.
   * É provisório: o texto final, ao parar, sai de `transcribe` e pode diferir dele.
   */
  heard: z.strictObject({ id: recordingIdSchema, text: z.string() }),
});
