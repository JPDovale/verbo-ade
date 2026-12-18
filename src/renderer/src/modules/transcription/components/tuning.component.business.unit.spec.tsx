import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { TuningComponent } from './tuning.component';

afterEach(cleanup);

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function serverAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** As opções da lista aberta, como quem usa o app as vê: o texto e se é a escolhida. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((option) => ({
    text: option.textContent,
    chosen: option.getAttribute('aria-pressed'),
  }));
}

/** Os padrões de uma máquina de 4 núcleos. */
const DEFAULTS = { chunk: 1000, threads: 2, noiseSuppression: true };

/** Os ajustes gravados nela: pedaços de 2 s e 3 threads, com o ruído tirado. */
const tuning = {
  dictation: { chunk: 2000, threads: 3, noiseSuppression: true },
  defaults: DEFAULTS,
  cores: 4,
};

/** A seção com os ajustes lidos, em inglês: o título e as três linhas. */
const READ =
  'DictationAudio chunkShorter: the live text shows up sooner, more work for the server.2 sCPU threadsMore threads hear faster; up to 4, the cores of the server.3Noise suppressionThe microphone takes out the background noise before sending the audio.';

describe('TuningComponent', () => {
  test('[TUNING-BUS-U01] shows the three rows with the tuning read, the chunks in seconds and the threads from 1 to the cores, the default marked', async () => {
    document.documentElement.lang = 'en';
    const calls = serverAnswering({ 'transcription:tuning': ok(tuning) });
    const { container } = render(<TuningComponent />);
    const view = within(container);
    await view.findByText('Dictation');
    expect([
      container.textContent,
      view.getByRole('switch', { name: 'Noise suppression' }).getAttribute('aria-checked'),
    ]).toStrictEqual([READ, 'true']);
    fireEvent.click(view.getByRole('button', { name: 'Audio chunk' }));
    expect(optionsOf(container)).toStrictEqual([
      { text: '0.5 s', chosen: 'false' },
      { text: '1 s', chosen: 'false' },
      { text: '1.5 s', chosen: 'false' },
      { text: '2 s', chosen: 'true' },
      { text: '3 s', chosen: 'false' },
      { text: '4 s', chosen: 'false' },
      { text: '5 s', chosen: 'false' },
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Audio chunk' }));
    fireEvent.click(view.getByRole('button', { name: 'CPU threads' }));
    expect([optionsOf(container), calls]).toStrictEqual([
      [
        { text: '1', chosen: 'false' },
        { text: '2 (default)', chosen: 'false' },
        { text: '3', chosen: 'true' },
        { text: '4', chosen: 'false' },
      ],
      [{ channel: 'transcription:tuning', input: {} }],
    ]);
  });

  test('[TUNING-BUS-U02] each choice saves at once, each one on top of the one before, and shows what was saved', async () => {
    document.documentElement.lang = 'en';
    const saved = { chunk: 500, threads: 4, noiseSuppression: false };
    const calls = serverAnswering({
      'transcription:tuning': ok(tuning),
      'transcription:tune': ok({ ...tuning, dictation: saved }),
    });
    const { container } = render(<TuningComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Audio chunk' }));
    fireEvent.click(view.getByRole('button', { name: '0.5 s' }));
    fireEvent.click(view.getByRole('button', { name: 'CPU threads' }));
    fireEvent.click(view.getByRole('button', { name: '4' }));
    fireEvent.click(view.getByRole('switch', { name: 'Noise suppression' }));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'transcription:tuning', input: {} },
        {
          channel: 'transcription:tune',
          input: { dictation: { chunk: 500, threads: 3, noiseSuppression: true } },
        },
        {
          channel: 'transcription:tune',
          input: { dictation: { chunk: 500, threads: 4, noiseSuppression: true } },
        },
        { channel: 'transcription:tune', input: { dictation: saved } },
      ]),
    );
    await waitFor(() =>
      expect(
        view.getByRole('switch', { name: 'Noise suppression' }).getAttribute('aria-checked'),
      ).toBe('false'),
    );
    expect(container.textContent).toBe(
      'DictationAudio chunkShorter: the live text shows up sooner, more work for the server.0.5 sCPU threadsMore threads hear faster; up to 4, the cores of the server.4Noise suppressionThe microphone takes out the background noise before sending the audio.',
    );
  });

  test('[TUNING-BUS-U03] a save that fails shows its error in the section, and the tuning stays as it was', async () => {
    document.documentElement.lang = 'en';
    serverAnswering({
      'transcription:tuning': ok(tuning),
      'transcription:tune': fail({
        code: 'io-failed',
        message: 'Não deu para gravar o dictation.yaml.',
      }),
    });
    const { container } = render(<TuningComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Audio chunk' }));
    fireEvent.click(view.getByRole('button', { name: '5 s' }));
    await waitFor(() =>
      expect(container.textContent).toBe(`${READ}Não deu para gravar o dictation.yaml.`),
    );
  });

  test('[TUNING-BUS-U04] a reading that fails shows its error in the section, without the rows', async () => {
    document.documentElement.lang = 'en';
    serverAnswering({
      'transcription:tuning': fail({
        code: 'unknown-channel',
        message: 'O servidor não conhece transcription:tuning.',
      }),
    });
    const { container } = render(<TuningComponent />);
    await within(container).findByText('O servidor não conhece transcription:tuning.');
    expect(container.textContent).toBe('DictationO servidor não conhece transcription:tuning.');
  });

  test('[TUNING-BUS-U05] in Portuguese, the seconds have a comma and the default is marked (padrão)', async () => {
    document.documentElement.lang = 'pt';
    serverAnswering({
      'transcription:tuning': ok({ ...tuning, dictation: { ...DEFAULTS, chunk: 1500 } }),
    });
    const { container } = render(<TuningComponent />);
    const view = within(container);
    await view.findByText('Ditado');
    expect(container.textContent).toBe(
      'DitadoPedaço do áudioMais curto: o texto ao vivo aparece mais cedo, mais trabalho para o servidor.1,5 sThreads da CPUMais threads ouvem mais rápido; até 4, os núcleos do servidor.2 (padrão)Supressão de ruídoO microfone tira o ruído de fundo antes de mandar o áudio.',
    );
  });
});
