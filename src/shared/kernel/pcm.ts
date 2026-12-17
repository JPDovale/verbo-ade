/**
 * Áudio PCM de 16 bits, mono, little-endian, como o chat grava: juntar os pedaços (em base64),
 * cortar a fala em trechos que o modelo ouve de uma vez e montar um WAV para ouvir.
 */

/** O maior trecho que o modelo ouve de uma vez, em segundos. */
const LONGEST = 25;
/** O menor trecho antes de procurar onde cortar, em segundos. */
const SHORTEST = 15;
/** A janela em que se mede o silêncio, em segundos. */
const WINDOW = 0.1;
/** Quantos bytes o base64 converte de uma vez (o `String.fromCharCode` não aguenta tudo junto). */
const SLICE = 0x8000;

/** Quantos bytes um pedaço em base64 tem. */
export function pcmBytes(base64: string): number {
  const padding = base64.length - base64.replace(/=+$/, '').length;
  return (base64.length / 4) * 3 - padding;
}

/** Quantos segundos tantos bytes de PCM de 16 bits são, na taxa dada. */
export function pcmSeconds(bytes: number, rate: number): number {
  return bytes / 2 / rate;
}

/** Os bytes de um texto em base64. */
function bytesOf(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** As amostras dos pedaços, na ordem, num só bloco (um byte solto no fim de um pedaço sai). */
export function decodePcm(chunks: readonly string[]): Int16Array {
  const parts = chunks.map(bytesOf);
  const total = parts.reduce((sum, part) => sum + part.length - (part.length % 2), 0);
  const samples = new Int16Array(total / 2);
  let offset = 0;
  for (const part of parts) {
    const view = new DataView(part.buffer, part.byteOffset, part.length - (part.length % 2));
    for (let byte = 0; byte < view.byteLength; byte += 2) {
      samples[offset] = view.getInt16(byte, true);
      offset += 1;
    }
  }
  return samples;
}

/** A energia de uma janela (a soma dos quadrados). */
function energy(samples: Int16Array, start: number, length: number): number {
  let sum = 0;
  for (let index = start; index < start + length; index += 1) {
    const sample = samples[index] ?? 0;
    sum += sample * sample;
  }
  return sum;
}

/** Onde cortar entre `from` e `to`: o meio da janela mais quieta. */
function quietest(samples: Int16Array, from: number, to: number, window: number): number {
  let best = to;
  let lowest = Number.POSITIVE_INFINITY;
  for (let start = from; start + window <= to; start += window) {
    const measured = energy(samples, start, window);
    if (measured < lowest) {
      lowest = measured;
      best = start + Math.floor(window / 2);
    }
  }
  return best;
}

/**
 * Onde fecha o trecho que começa em `start`: na parte mais quieta entre 15 s e 25 s do começo dele,
 * para não partir uma palavra no meio. Enquanto o áudio depois do começo não passa de 25 s (25 s
 * exatos não cortam), não há corte (`undefined`). O corte só olha o áudio até 25 s depois do começo:
 * decidir aos poucos, conforme o áudio chega, dá o mesmo lugar que decidir com o áudio inteiro.
 */
export function speechCut(samples: Int16Array, start: number, rate: number): number | undefined {
  const longest = LONGEST * rate;
  if (samples.length - start <= longest) return undefined;
  const window = Math.max(1, Math.round(WINDOW * rate));
  return quietest(samples, start + SHORTEST * rate, start + longest, window);
}

/** A fala cortada em trechos de até 25 s, cada corte onde `speechCut` o põe. */
export function speechSegments(samples: Int16Array, rate: number): readonly Int16Array[] {
  const segments: Int16Array[] = [];
  let start = 0;
  for (
    let cut = speechCut(samples, 0, rate);
    cut !== undefined;
    cut = speechCut(samples, cut, rate)
  ) {
    segments.push(samples.subarray(start, cut));
    start = cut;
  }
  if (start < samples.length) segments.push(samples.subarray(start));
  return segments;
}

/** Um texto em base64 com os bytes dados. */
function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += SLICE)
    binary += String.fromCharCode(...bytes.subarray(start, start + SLICE));
  return btoa(binary);
}

/** As amostras em PCM de 16 bits little-endian, em base64 (um pedaço para mandar ao servidor). */
export function encodePcm(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, index) => view.setInt16(index * 2, sample, true));
  return base64Of(bytes);
}

/** Um WAV (PCM de 16 bits, mono) com as amostras dadas, em base64. */
export function wavOf(samples: Int16Array, rate: number): string {
  const header = 44;
  const data = samples.length * 2;
  const bytes = new Uint8Array(header + data);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string): void => {
    for (let index = 0; index < value.length; index += 1)
      view.setUint8(offset + index, value.charCodeAt(index));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + data, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, data, true);
  samples.forEach((sample, index) => view.setInt16(header + index * 2, sample, true));
  return base64Of(bytes);
}
