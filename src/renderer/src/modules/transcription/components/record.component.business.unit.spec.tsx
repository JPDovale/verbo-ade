import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { RecordComponent } from './record.component';

afterEach(cleanup);

const MODEL = {
  id: 'parakeet-tdt-0.6b-v3',
  name: 'Parakeet TDT 0.6B v3',
  status: 'missing',
  received: 0,
  total: 670_576_784,
  error: null,
} as const;

const RECORDING = {
  id: 'rec-t1',
  startedAt: '2026-12-08T12:00:00.000Z',
  seconds: 0,
  status: 'recording',
  text: '',
  error: null,
} as const;

/** Um nó do áudio do navegador, que liga e desliga sem fazer nada. */
class FakeNode {
  connect(): void {}
  disconnect(): void {}
}

/** Um analisador que não ouve nada. */
class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  getFloatTimeDomainData(): void {}
}

/** Um contexto de áudio na taxa do modelo, sem som nenhum. */
class FakeContext {
  readonly sampleRate = 16_000;
  readonly destination = new FakeNode();
  createMediaStreamSource(): FakeNode {
    return new FakeNode();
  }
  createScriptProcessor(): FakeNode {
    return new FakeNode();
  }
  createAnalyser(): FakeAnalyser {
    return new FakeAnalyser();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
}

/** O áudio do navegador, com um microfone que abre. */
function microphone(): void {
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: FakeContext });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: () => Promise.resolve({ getTracks: () => [] }) },
  });
}

describe('RecordComponent', () => {
  test('[RECO2-BUS-U01] the microphone says what it does, and stays off while the chat cannot send', () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(MODEL)));
    const view = within(
      render(<RecordComponent disabled onFailure={() => {}} onText={() => {}} />).container,
    );
    const button = view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' });
    expect(button.hasAttribute('disabled')).toBe(true);
  });

  test('[RECO2-BUS-U02] a recording that cannot start says why and the microphone stays there', async () => {
    document.documentElement.lang = 'pt';
    const answers: Record<string, unknown> = {
      'transcription:model': ok({ ...MODEL, status: 'ready' }),
      'transcription:start': fail({ code: 'io-failed', message: 'disco cheio' }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
    const failures: string[] = [];
    const view = within(
      render(
        <RecordComponent
          disabled={false}
          onFailure={(message) => failures.push(message)}
          onText={() => {}}
        />,
      ).container,
    );
    await act(() => Promise.resolve());
    await act(async () => {
      fireEvent.click(
        view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }),
      );
      await Promise.resolve();
    });
    expect(failures).toStrictEqual(['disco cheio']);
    expect(
      view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }).tagName,
    ).toBe('BUTTON');
  });

  test('[RECO2-BUS-U03] without the speech model on this machine, the microphone does not record and says where to download it', async () => {
    document.documentElement.lang = 'pt';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(ok(MODEL));
    });
    const failures: string[] = [];
    const view = within(
      render(
        <RecordComponent
          disabled={false}
          onFailure={(message) => failures.push(message)}
          onText={() => {}}
        />,
      ).container,
    );
    await act(() => Promise.resolve());
    fireEvent.click(view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }));
    expect(failures).toStrictEqual([
      'Baixe o modelo de fala em Configurações › Transcrição para ditar.',
    ]);
    expect(calls).toStrictEqual(['transcription:model']);
  });

  test('[RECO2-BUS-U04] recording, only the wave of the sound and the button that finishes and transcribes show, with no time nor label', async () => {
    document.documentElement.lang = 'pt';
    microphone();
    const answers: Record<string, unknown> = {
      'transcription:model': ok({ ...MODEL, status: 'ready' }),
      'transcription:start': ok(RECORDING),
      'transcription:transcribe': new Promise(() => {}),
    };
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(answers[channel]);
    });
    const { container } = render(
      <RecordComponent disabled={false} onFailure={() => {}} onText={() => {}} />,
    );
    const view = within(container);
    await act(() => Promise.resolve());
    await act(async () => {
      fireEvent.click(
        view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }),
      );
      await Promise.resolve();
    });
    const finish = view.getByRole('button', { name: 'Parar e transcrever' });
    const recording = [
      container.textContent,
      container.firstElementChild?.getAttribute('aria-hidden'),
      container.firstElementChild?.querySelector('svg')?.tagName,
      finish.querySelector('svg')?.getAttribute('data-icon'),
    ];
    await act(async () => {
      fireEvent.click(finish);
      await Promise.resolve();
    });
    expect(recording).toStrictEqual(['', 'true', 'svg', 'finishRecording']);
    expect([calls, container.textContent]).toStrictEqual([
      [
        'transcription:model',
        'transcription:tuning',
        'transcription:start',
        'transcription:transcribe',
      ],
      'Transcrevendo…',
    ]);
  });

  test('[RECO2-BUS-U05] recording, the button left of the finish one cancels: no text, the recording is kept and the microphone comes back', async () => {
    document.documentElement.lang = 'pt';
    microphone();
    const answers: Record<string, unknown> = {
      'transcription:model': ok({ ...MODEL, status: 'ready' }),
      'transcription:start': ok(RECORDING),
      'transcription:cancel': ok({ ...RECORDING, status: 'interrupted' }),
    };
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve(answers[channel]);
    });
    const told: string[] = [];
    const { container } = render(
      <RecordComponent
        disabled={false}
        onCancel={() => told.push('cancel')}
        onFailure={(message) => told.push(message)}
        onStart={() => told.push('start')}
        onText={(text) => told.push(text)}
      />,
    );
    const view = within(container);
    await act(() => Promise.resolve());
    await act(async () => {
      fireEvent.click(
        view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }),
      );
      await Promise.resolve();
    });
    const cancel = view.getByRole('button', {
      name: 'Cancelar o ditado (a gravação fica em Configurações → Transcrição)',
    });
    const buttons = view.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    const shown = [
      cancel.getAttribute('title'),
      cancel.querySelector('svg')?.getAttribute('data-icon'),
      container.textContent,
    ];
    await act(async () => {
      fireEvent.click(cancel);
      await Promise.resolve();
    });
    expect([buttons, shown]).toStrictEqual([
      ['Cancelar o ditado (a gravação fica em Configurações → Transcrição)', 'Parar e transcrever'],
      ['Cancelar o ditado (a gravação fica em Configurações → Transcrição)', 'close', ''],
    ]);
    expect([
      told,
      calls,
      view.getByRole('button', { name: 'Ditar (grava e transcreve nesta máquina)' }).tagName,
    ]).toStrictEqual([
      ['start', 'cancel'],
      [
        'transcription:model',
        'transcription:tuning',
        'transcription:start',
        'transcription:cancel',
      ],
      'BUTTON',
    ]);
  });
});
