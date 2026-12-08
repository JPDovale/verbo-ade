import { describe, expect, test } from 'vitest';
import { decodePcm, encodePcm, pcmBytes, pcmSeconds, speechSegments, wavOf } from './pcm';

/** 40 s de voz a 16 kHz com um respiro de 0,1 s aos 20 s. */
function speech(): Int16Array {
  const samples = new Int16Array(40 * 16_000).fill(1000);
  samples.fill(0, 320_000, 321_600);
  return samples;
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
});
