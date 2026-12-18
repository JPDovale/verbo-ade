import { transcriptionEvents } from '../../../../shared/contracts/transcription.contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** O que já se ouviu da gravação no ar. */
interface Listening {
  /** Os números dos pedaços já juntados, na ordem em que chegaram. */
  readonly sequences: number[];
  /** As amostras do trecho em aberto: do último corte até o fim do último pedaço. */
  open: Int16Array;
  /** O texto de cada trecho já ouvido, na ordem. */
  readonly texts: string[];
  /** Os trechos fechados que ainda esperam a vez de ir ao modelo. */
  readonly waiting: Int16Array[];
  /** O trecho que está com o modelo (ou na fila dele), até o texto dele ficar guardado. */
  hearing: Promise<Result<string, AppError>> | undefined;
  /** `false` depois de um pedaço repetido ou fora de ordem, ou de um erro do modelo. */
  valid: boolean;
  /** Quantos cortes já houve (um por trecho fechado). */
  cuts: number;
  /** A prévia do trecho em aberto, só para o texto avisado: o texto final nunca a lê. */
  readonly preview: Preview;
}

/** A prévia do trecho em aberto: ele inteiro, decodificado de novo a cada pedaço, no máximo um por vez. */
interface Preview {
  /** O texto da última prévia do trecho em aberto de agora (vazio antes dela e depois de cada corte). */
  text: string;
  /** Se uma prévia está com o modelo (ou na fila dele). */
  asked: boolean;
  /** Quantos cortes já havia quando a última prévia saiu: uma que volta depois de outro corte é velha. */
  cuts: number;
  /** Quantas amostras a última prévia levou: sem o trecho crescer, não sai outra. */
  samples: number;
  /** Se o texto de um trecho fechado que voltou espera a prévia do trecho em aberto para ser avisado. */
  owed: boolean;
}

/** O que a transcrição leva do que já se ouviu de uma gravação (o estado sai do repository). */
export interface Heard {
  readonly sequences: readonly number[];
  readonly open: Int16Array;
  readonly texts: readonly string[];
  readonly waiting: readonly Int16Array[];
  readonly hearing: Promise<Result<string, AppError>> | undefined;
  readonly valid: boolean;
}

const NOTHING = new Int16Array(0);

/** Duas sequências de amostras, uma depois da outra, num bloco novo. */
function joined(first: Int16Array, second: Int16Array): Int16Array {
  const samples = new Int16Array(first.length + second.length);
  samples.set(first);
  samples.set(second, first.length);
  return samples;
}

/**
 * O que já se ouviu da gravação no ar, só na memória (nada vai para o disco): os pedaços juntados,
 * o trecho em aberto, os trechos fechados que esperam o modelo, o que está com ele, os textos e a
 * prévia do trecho em aberto. Guarda no máximo uma gravação: juntar o pedaço de outra descarta a
 * anterior, e descartar não deixa referência nenhuma às amostras nem aos textos dela. O texto avisado
 * aos clientes é sempre o dos trechos fechados, na ordem, mais a prévia do trecho que vem depois deles.
 */
export class HeardRepository {
  private readonly listening = new Map<string, Listening>();

  constructor(private readonly transport?: TransportProvider) {}

  /**
   * Junta as amostras de um pedaço ao fim do trecho em aberto e devolve o trecho; um pedaço repetido
   * ou fora de ordem invalida o estado (`undefined`, como um estado que já não vale).
   */
  join(id: string, sequence: number, samples: Int16Array): Int16Array | undefined {
    const listening = this.listening.get(id) ?? this.begin(id);
    if (!listening.valid) return undefined;
    const last = listening.sequences.at(-1);
    if (last !== undefined && sequence <= last) {
      this.invalidate(id);
      return undefined;
    }
    listening.sequences.push(sequence);
    listening.open = joined(listening.open, samples);
    return listening.open;
  }

  /** Fecha o trecho em aberto no corte dado: ele vai esperar o modelo. Devolve o novo trecho em aberto. */
  close(id: string, cut: number): Int16Array {
    const listening = this.listening.get(id);
    if (listening === undefined) return NOTHING;
    listening.waiting.push(listening.open.slice(0, cut));
    listening.open = listening.open.slice(cut);
    listening.cuts += 1;
    listening.preview.text = '';
    return listening.open;
  }

  /** O próximo trecho para o modelo, quando o estado vale e nenhum outro está com ele. */
  next(id: string): Int16Array | undefined {
    const listening = this.listening.get(id);
    if (listening === undefined || !listening.valid || listening.hearing !== undefined)
      return undefined;
    return listening.waiting.shift();
  }

  /** O trecho que foi ao modelo (o seguinte espera ele voltar). */
  hear(id: string, hearing: Promise<Result<string, AppError>>): void {
    const listening = this.listening.get(id);
    if (listening !== undefined) listening.hearing = hearing;
  }

  /**
   * Guarda o texto do trecho que voltou do modelo e avisa os clientes de todo o texto ouvido até aqui
   * (`transcription:heard`); num estado que já não vale, ou que já saiu, não guarda nem avisa nada.
   * Com outro trecho fechado esperando, ou com áudio no trecho em aberto, o aviso espera: o texto não
   * encolhe até a prévia do trecho em aberto voltar.
   */
  keep(id: string, text: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined || !listening.valid) return;
    listening.texts.push(text);
    listening.hearing = undefined;
    listening.preview.owed = listening.waiting.length > 0 || listening.open.length > 0;
    if (!listening.preview.owed) this.tell(id, listening);
  }

  /**
   * O trecho em aberto inteiro, para a prévia: só quando o estado vale, nenhum trecho fechado espera
   * nem está com o modelo, nenhuma prévia está no ar e ele tem áudio que a última prévia não levou
   * (`undefined` senão). A prévia fica no ar até voltar (`preview`) ou falhar (`unseen`).
   */
  tail(id: string): Int16Array | undefined {
    const listening = this.listening.get(id);
    if (
      listening === undefined ||
      !listening.valid ||
      listening.waiting.length > 0 ||
      listening.hearing !== undefined ||
      listening.preview.asked ||
      listening.open.length === 0 ||
      (listening.preview.cuts === listening.cuts &&
        listening.preview.samples === listening.open.length)
    )
      return undefined;
    listening.preview.asked = true;
    listening.preview.cuts = listening.cuts;
    listening.preview.samples = listening.open.length;
    return listening.open;
  }

  /**
   * Guarda a prévia que voltou do modelo e avisa os textos fechados mais ela. Uma prévia velha (houve
   * um corte depois que ela saiu), ou de um estado que já não vale ou já saiu, não avisa nada.
   */
  preview(id: string, text: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined || !listening.valid) return;
    listening.preview.asked = false;
    if (listening.preview.cuts !== listening.cuts) return;
    listening.preview.text = text;
    listening.preview.owed = false;
    this.tell(id, listening);
  }

  /**
   * A prévia não voltou (o modelo falhou nela): o estado continua valendo, porque o texto final não
   * depende dela. Um texto fechado que a esperava é avisado sem ela.
   */
  unseen(id: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined || !listening.valid) return;
    listening.preview.asked = false;
    if (listening.preview.cuts !== listening.cuts || !listening.preview.owed) return;
    listening.preview.owed = false;
    this.tell(id, listening);
  }

  /** O estado deixa de valer (a transcrição vai ler o disco): as amostras, os textos e a prévia saem. */
  invalidate(id: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined) return;
    listening.valid = false;
    listening.open = NOTHING;
    listening.texts.length = 0;
    listening.waiting.length = 0;
    listening.hearing = undefined;
    listening.preview.text = '';
    listening.preview.asked = false;
    listening.preview.owed = false;
  }

  /** Leva o estado da gravação para a transcrição: ele sai daqui e nada mais vai ao modelo. */
  take(id: string): Heard | undefined {
    const listening = this.listening.get(id);
    this.listening.delete(id);
    return listening;
  }

  /** Esquece a gravação dada (sem ela, qualquer uma). */
  discard(id?: string): void {
    if (id === undefined) this.listening.clear();
    else this.listening.delete(id);
  }

  /** Quantas gravações estão guardadas (no máximo uma: a do ar). */
  size(): number {
    return this.listening.size;
  }

  /** Começa o estado de uma gravação, descartando o de qualquer outra. */
  private begin(id: string): Listening {
    const listening: Listening = {
      sequences: [],
      open: NOTHING,
      texts: [],
      waiting: [],
      hearing: undefined,
      valid: true,
      cuts: 0,
      preview: { text: '', asked: false, cuts: 0, samples: 0, owed: false },
    };
    this.listening.clear();
    this.listening.set(id, listening);
    return listening;
  }

  /** Avisa os clientes dos textos fechados, na ordem, mais a prévia do trecho em aberto. */
  private tell(id: string, listening: Listening): void {
    this.transport?.publish(
      transcriptionEvents.heard,
      {
        id,
        text: [...listening.texts, listening.preview.text]
          .filter((heard) => heard !== '')
          .join(' '),
      },
      id,
    );
  }
}
