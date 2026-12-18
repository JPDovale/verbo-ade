import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { RecordingsComponent } from './recordings.component';

afterEach(cleanup);

const MISSING = {
  id: 'parakeet-tdt-0.6b-v3',
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;

const WHISPER = {
  id: 'whisper-large-v3-turbo',
  name: 'Whisper large-v3-turbo',
  status: 'ready',
  received: 1_036_613_791,
  total: 1_036_613_791,
  error: null,
} as const;

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada pedido (canal, entrada). */
function serverAnswering(answers: Record<string, unknown>): [string, unknown][] {
  const calls: [string, unknown][] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push([channel, input]);
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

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
  test('[RECO3-BUS-U01] shows the model to download and each recording in a card with its text, state and actions, which opens the whole text', async () => {
    document.documentElement.lang = 'pt';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      const answers: Record<string, unknown> = {
        'transcription:model': ok(MISSING),
        'transcription:models': ok({ selected: MISSING.id, models: [MISSING, WHISPER] }),
        'transcription:list': ok({ recordings: [HEARD, LOST] }),
        'transcription:download': ok({ ...MISSING, status: 'downloading' }),
      };
      return Promise.resolve(answers[channel]);
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() => expect(view.getByText('refatora o parser').tagName).toBe('SPAN'));
    expect([
      view.getByText('640 MB para baixar · o ditado precisa dele').tagName,
      view.getByText('Ainda sem texto').tagName,
      view.getAllByRole('button', { name: 'Copiar o texto' }).length,
      view.getAllByRole('button', { name: 'Transcrever de novo' }).length,
      view.getAllByRole('button', { name: 'Transcrever' }).length,
    ]).toStrictEqual(['SPAN', 'SPAN', 1, 1, 1]);
    const [heard, lost] = view.getAllByRole('button', { name: 'Ver o texto todo e o áudio' });
    expect(lost?.textContent?.endsWith(' · interrompida')).toBe(true);
    fireEvent.click(heard ?? document.body);
    expect(view.getAllByText('refatora o parser').map((found) => found.tagName)).toStrictEqual([
      'SPAN',
      'P',
    ]);
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: 'Baixar' }));
      await Promise.resolve();
    });
    expect(calls.at(-1)).toBe('transcription:download');
  });

  test('[RECO3-BUS-U02] shows a card per model with its size and state, and chooses, downloads and removes each by its id', async () => {
    document.documentElement.lang = 'pt';
    const calls = serverAnswering({
      'transcription:model': ok(WHISPER),
      'transcription:models': ok({ selected: WHISPER.id, models: [MISSING, WHISPER] }),
      'transcription:list': ok({ recordings: [] }),
      'transcription:select': ok({ selected: MISSING.id, models: [MISSING, WHISPER] }),
      'transcription:download': ok({ ...MISSING, status: 'downloading' }),
      'transcription:erase': ok({ ...WHISPER, status: 'missing', received: 0 }),
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() => expect(view.getByText('Whisper large-v3-turbo').tagName).toBe('SPAN'));
    const cards = [
      view.getByText('Parakeet TDT 0.6B v3').tagName,
      view.getByText('640 MB para baixar').tagName,
      view.getByText('989 MB · o áudio não sai desta máquina').tagName,
      view.getByText('Em uso').tagName,
    ];
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: 'Usar este' }));
      fireEvent.click(view.getByRole('button', { name: 'Baixar' }));
      fireEvent.click(view.getByRole('button', { name: 'Remover o modelo' }));
      await Promise.resolve();
    });
    expect([cards, calls.slice(-3)]).toStrictEqual([
      ['SPAN', 'SPAN', 'SPAN', 'SPAN'],
      [
        ['transcription:select', { model: 'parakeet-tdt-0.6b-v3' }],
        ['transcription:download', { model: 'parakeet-tdt-0.6b-v3' }],
        ['transcription:erase', { model: 'whisper-large-v3-turbo' }],
      ],
    ]);
  });

  test('[RECO3-BUS-U03] shows how far a download got, why another stopped, and why the models did not come', async () => {
    document.documentElement.lang = 'pt';
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:models': ok({
        selected: MISSING.id,
        models: [
          { ...MISSING, status: 'failed', error: 'a rede caiu' },
          { ...WHISPER, status: 'downloading', received: 524_288_000 },
        ],
      }),
      'transcription:list': ok({ recordings: [] }),
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() => expect(view.getByText('Baixando: 500 MB de 989 MB').tagName).toBe('SPAN'));
    expect([
      view.getByText('O download parou: a rede caiu').tagName,
      view.getAllByRole('button', { name: 'Tentar de novo' }).length,
      view.queryAllByRole('button', { name: 'Baixar' }).length,
      view.getAllByRole('button', { name: 'Usar este' }).length,
    ]).toStrictEqual(['P', 1, 0, 1]);
    cleanup();
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:models': fail({
        code: 'unknown-channel',
        message: 'O servidor não conhece transcription:models.',
      }),
      'transcription:list': ok({ recordings: [] }),
    });
    const old = within(render(<RecordingsComponent />).container);
    await waitFor(() =>
      expect(old.getByText('O servidor não conhece transcription:models.').tagName).toBe('P'),
    );
  });

  test('[RECO3-BUS-U04] the chosen model is green only when ready, and only it says dictation needs it', async () => {
    document.documentElement.lang = 'pt';
    serverAnswering({
      'transcription:model': ok(MISSING),
      'transcription:models': ok({
        selected: MISSING.id,
        models: [MISSING, { ...WHISPER, status: 'missing', received: 0 }],
      }),
      'transcription:list': ok({ recordings: [] }),
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() =>
      expect(view.getByText('Em uso').className).toBe('min-w-0 truncate text-xs text-muted'),
    );
    const missing = [
      view
        .getByText('Em uso')
        .parentElement?.querySelector('[data-icon="ok"]')
        ?.getAttribute('class'),
      view.getByText('640 MB para baixar · o ditado precisa dele').tagName,
      view.getByText('989 MB para baixar').tagName,
    ];
    cleanup();
    serverAnswering({
      'transcription:model': ok(WHISPER),
      'transcription:models': ok({ selected: WHISPER.id, models: [MISSING, WHISPER] }),
      'transcription:list': ok({ recordings: [] }),
    });
    const ready = within(render(<RecordingsComponent />).container);
    await waitFor(() =>
      expect(ready.getByText('Em uso').className).toBe('min-w-0 truncate text-xs text-positive'),
    );
    expect([
      missing,
      ready
        .getByText('Em uso')
        .parentElement?.querySelector('[data-icon="ok"]')
        ?.getAttribute('class'),
    ]).toStrictEqual([
      ['lucide lucide-check shrink-0 size-3.5 text-faint', 'SPAN', 'SPAN'],
      'lucide lucide-check shrink-0 size-3.5 text-positive',
    ]);
  });

  test('[RECO3-BUS-U05] a removal refused shows in the card of its model, not above the list', async () => {
    document.documentElement.lang = 'pt';
    serverAnswering({
      'transcription:model': ok(WHISPER),
      'transcription:models': ok({
        selected: WHISPER.id,
        models: [{ ...MISSING, status: 'ready', received: MISSING.total }, WHISPER],
      }),
      'transcription:list': ok({ recordings: [] }),
      'transcription:erase': fail({ code: 'busy', message: 'Esse modelo está baixando.' }),
    });
    const view = within(render(<RecordingsComponent />).container);
    await waitFor(() =>
      expect(view.getAllByRole('button', { name: 'Remover o modelo' }).length).toBe(2),
    );
    await act(async () => {
      fireEvent.click(
        view.getAllByRole('button', { name: 'Remover o modelo' })[0] ?? document.body,
      );
      await Promise.resolve();
    });
    const card = within(
      view.getByText('Esse modelo está baixando.').parentElement?.parentElement ?? document.body,
    );
    expect([
      card.getAllByText('Parakeet TDT 0.6B v3').length,
      card.queryAllByText('Whisper large-v3-turbo').length,
    ]).toStrictEqual([1, 0]);
  });
});
