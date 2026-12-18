import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording', () => {
  test('[USEW0-BUS-U01] the words of dictation in each language, with times and sizes written', () => {
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    expect([
      en.modelDownloading(100 * 1024 ** 2, 670_576_784),
      en.statuses.interrupted,
      en.recordingOf('2026-12-08T12:00:00.000Z', 30).endsWith(' · 30s'),
    ]).toStrictEqual(['Downloading: 100 MB of 640 MB', 'interrupted', true]);
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    expect([
      pt.modelDownloading(100 * 1024 ** 2, 670_576_784),
      pt.statuses.interrupted,
      pt.modelAbout(670_576_784),
      pt.modelMissing(670_576_784),
    ]).toStrictEqual([
      'Baixando: 100 MB de 640 MB',
      'interrompida',
      '640 MB · o áudio não sai desta máquina',
      '640 MB para baixar · o ditado precisa dele',
    ]);
  });

  test('[USEW0-BUS-U02] a model not chosen only says how much there is to download, in each language', () => {
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    expect([
      en.modelToDownload(1_036_613_791),
      en.modelMissing(1_036_613_791),
      pt.modelToDownload(1_036_613_791),
    ]).toStrictEqual([
      '989 MB to download',
      '989 MB to download · dictation needs it',
      '989 MB para baixar',
    ]);
  });
});
