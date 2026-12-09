import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording', () => {
  test('[USEW0-BUS-U01] the words of dictation in each language, with times and sizes written', () => {
    document.documentElement.lang = 'en';
    const en = renderHook(() => useWording()).result.current;
    expect([
      en.recording(65.4),
      en.modelDownloading(100 * 1024 ** 2, 670_576_784),
      en.statuses.interrupted,
      en.recordingOf('2026-12-08T12:00:00.000Z', 30).endsWith(' · 30s'),
    ]).toStrictEqual(['Recording · 1min 5s', 'Downloading: 100 MB of 640 MB', 'interrupted', true]);
    document.documentElement.lang = 'pt';
    const pt = renderHook(() => useWording()).result.current;
    expect([
      pt.recording(65.4),
      pt.modelDownloading(100 * 1024 ** 2, 670_576_784),
      pt.statuses.interrupted,
      pt.modelAbout(670_576_784),
      pt.modelMissing(670_576_784),
    ]).toStrictEqual([
      'Gravando · 1min 5s',
      'Baixando: 100 MB de 640 MB',
      'interrompida',
      '640 MB · o áudio não sai desta máquina',
      '640 MB para baixar · o ditado precisa dele',
    ]);
  });
});
