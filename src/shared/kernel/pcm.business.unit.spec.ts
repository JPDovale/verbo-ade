import { describe, expect, test } from 'vitest';
import {
  decodePcm,
  encodePcm,
  pcmBytes,
  pcmSeconds,
  speechCut,
  speechSegments,
  wavOf,
} from './pcm';

/** 40 s de voz a 16 kHz com um respiro de 0,1 s aos 20 s. */
function speech(): Int16Array {
  const samples = new Int16Array(40 * 16_000).fill(1000);
  samples.fill(0, 320_000, 321_600);
  return samples;
}

/**
 * 70 s de voz a 16 kHz em quatro trechos: um respiro de 0,1 s aos 20 s e outro de 0,2 s aos 40 s
 * (o terceiro trecho, sem respiro, corta no começo da janela de 15 s a 25 s).
 */
function long(): Int16Array {
  const samples = new Int16Array(70 * 16_000).fill(1000);
  samples.fill(0, 320_000, 321_600);
  samples.fill(0, 640_000, 643_200);
  return samples;
}

/** O áudio em pedaços de 2 s em base64, como o microfone manda; o sexto leva um byte solto no fim. */
function inPieces(samples: Int16Array): readonly string[] {
  const all = Array.from({ length: samples.length / 32_000 }, (_, index) =>
    encodePcm(samples.subarray(index * 32_000, (index + 1) * 32_000)),
  );
  return all.with(5, btoa(`${atob(encodePcm(samples.subarray(160_000, 192_000)))}\u0007`));
}

/** Os pedaços do áudio longo, como chegam ao servidor. */
const PIECES = inPieces(long());

/** As amostras que chegaram até o pedaço `count` (exclusive). */
function heardUntil(count: number): Int16Array {
  return decodePcm(PIECES.slice(0, count));
}

describe('pcm', () => {
  test('[PCM-BUS-U01] counts the bytes of a piece in base64, padding included', () => {
    expect([pcmBytes('AAAAAA=='), pcmBytes('AAAAAAA='), pcmBytes('AAAA')]).toStrictEqual([4, 5, 3]);
  });

  test('[PCM-BUS-U02] turns bytes of 16-bit audio into seconds at the given rate', () => {
    expect(pcmSeconds(64_000, 16_000)).toBe(2);
  });

  test('[PCM-BUS-U03] joins the pieces back into the samples, in order and little-endian', () => {
    const pieces = [encodePcm(Int16Array.of(1, -2)), encodePcm(Int16Array.of(32_767, -32_768))];
    expect(Array.from(decodePcm(pieces))).toStrictEqual([1, -2, 32_767, -32_768]);
  });

  test('[PCM-BUS-U04] a short dictation is heard in one go', () => {
    expect(
      speechSegments(new Int16Array(10 * 16_000), 16_000).map((part) => part.length),
    ).toStrictEqual([160_000]);
  });

  test('[PCM-BUS-U05] a long dictation is cut at the quietest moment, between 15 s and 25 s', () => {
    expect(speechSegments(speech(), 16_000).map((part) => part.length)).toStrictEqual([
      320_800, 319_200,
    ]);
  });

  test('[PCM-BUS-U06] packs the samples in a mono 16-bit WAV', () => {
    const wav = atob(wavOf(Int16Array.of(1, 2), 16_000));
    expect([wav.length, wav.slice(0, 4), wav.slice(8, 16), wav.slice(36, 40)]).toStrictEqual([
      48,
      'RIFF',
      'WAVEfmt ',
      'data',
    ]);
  });

  test('[PCM-BUS-U07] no cut while the segment has up to 25 s, 25 s exactly included', () => {
    expect([
      speechCut(new Int16Array(24 * 16_000), 0, 16_000),
      speechCut(new Int16Array(25 * 16_000), 0, 16_000),
      speechCut(new Int16Array(35 * 16_000), 10 * 16_000, 16_000),
    ]).toStrictEqual([undefined, undefined, undefined]);
  });

  test('[PCM-BUS-U08] one sample past 25 s cuts at the quietest moment between 15 s and 25 s', () => {
    expect([
      speechCut(speech().subarray(0, 25 * 16_000 + 1), 0, 16_000),
      speechCut(speech(), 0, 16_000),
    ]).toStrictEqual([320_800, 320_800]);
  });

  test('[PCM-BUS-U09] cutting piece by piece gives the samples and the segments of the whole audio', () => {
    expect([
      encodePcm(Int16Array.from(PIECES.flatMap((piece) => Array.from(decodePcm([piece]))))),
      [
        speechCut(heardUntil(12), 0, 16_000),
        speechCut(heardUntil(13), 0, 16_000),
        speechCut(heardUntil(22), 320_800, 16_000),
        speechCut(heardUntil(23).subarray(320_800), 0, 16_000),
        speechCut(heardUntil(32), 641_600, 16_000),
        speechCut(heardUntil(33), 641_600, 16_000),
        speechCut(heardUntil(35), 882_400, 16_000),
      ],
      speechSegments(decodePcm(PIECES), 16_000).map((part) => part.length),
    ]).toStrictEqual([
      encodePcm(long()),
      [undefined, 320_800, undefined, 320_800, undefined, 882_400, undefined],
      [320_800, 320_800, 240_800, 237_600],
    ]);
  });
});
