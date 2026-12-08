import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { RecordingsComponent } from './recordings.component';

afterEach(cleanup);

const MISSING = {
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;

const LOST = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 12,
  status: 'interrupted',
  text: '',
  error: null,
} as const;

const HEARD = { ...LOST, id: 'rec-t2', status: 'transcribed', text: 'refatora o parser' } as const;

describe('RecordingsComponent', () => {
  test('[RECO3-BUS-U01] shows the model to download and each recording with its state, text and actions', async () => {
    document.documentElement.lang = 'pt';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      const answers: Record<string, unknown> = {
        'transcription:model': ok(MISSING),
        'transcription:list': ok({ recordings: [HEARD, LOST] }),
        'transcription:download': ok({ ...MISSING, status: 'downloading' }),
      };
      return Promise.resolve(answers[channel]);
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() => expect(view.getByText('refatora o parser').tagName).toBe('P'));
    expect([
      view.getByText('transcrita').tagName,
      view.getByText('interrompida').tagName,
      view.getByText('Ainda sem texto.').tagName,
      view.getAllByRole('button', { name: 'Copiar o texto' }).length,
      view.getAllByRole('button', { name: 'Transcrever de novo' }).length,
      view.getAllByRole('button', { name: 'Transcrever' }).length,
    ]).toStrictEqual(['SPAN', 'SPAN', 'P', 1, 1, 1]);
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: 'Baixar' }));
      await Promise.resolve();
    });
    expect(calls.at(-1)).toBe('transcription:download');
  });
});
