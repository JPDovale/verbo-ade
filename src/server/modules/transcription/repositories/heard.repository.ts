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
 * o trecho em aberto, os trechos fechados que esperam o modelo, o que está com ele e os textos. Guarda
 * no máximo uma gravação: juntar o pedaço de outra descarta a anterior, e descartar não deixa
 * referência nenhuma às amostras nem aos textos dela. Cada texto guardado é avisado aos clientes.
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
   */
  keep(id: string, text: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined || !listening.valid) return;
    listening.texts.push(text);
    listening.hearing = undefined;
    this.transport?.publish(
      transcriptionEvents.heard,
      { id, text: listening.texts.filter((heard) => heard !== '').join(' ') },
      id,
    );
  }

  /** O estado deixa de valer (a transcrição vai ler o disco): as amostras e os textos saem. */
  invalidate(id: string): void {
    const listening = this.listening.get(id);
    if (listening === undefined) return;
    listening.valid = false;
    listening.open = NOTHING;
    listening.texts.length = 0;
    listening.waiting.length = 0;
    listening.hearing = undefined;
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
    };
    this.listening.clear();
    this.listening.set(id, listening);
    return listening;
  }
}
