import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { usePreferences } from './use-preferences.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  localStorage.clear();
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Como a página está: o tema, o idioma e a fonte aplicados ao <html>. */
function page() {
  const root = document.documentElement;
  return {
    theme: root.dataset['theme'],
    language: root.lang,
    font: root.style.getPropertyValue('--font-app'),
  };
}

/** Uma página com sobras de outra aparência, para ver o hook trocá-las. */
function stale(): void {
  const root = document.documentElement;
  root.dataset['theme'] = 'antigo';
  root.lang = 'xx';
  root.style.setProperty('--font-app', '"Antiga", sans-serif');
}

const DEFAULTS = { theme: 'verbo-dark', language: 'en', font: '' };

describe('usePreferences', () => {
  test('[APAPPK-BUS-U01] starts on the defaults, applied to the page, then adopts the saved appearance', async () => {
    stale();
    const calls = mainAnswering({
      'settings:appearance': ok({ theme: 'nord', font: 'Fira Sans', language: 'pt' }),
    });
    const { result } = renderHook(() => usePreferences());
    expect(calls).toStrictEqual([{ channel: 'settings:appearance', input: {} }]);
    expect(result.current.theme).toBe('verbo-dark');
    await waitFor(() => expect(result.current.theme).toBe('nord'));
    expect(result.current.font).toBe('Fira Sans');
    expect(result.current.language).toBe('pt');
    expect(page()).toStrictEqual({
      theme: 'nord',
      language: 'pt',
      font: '"Fira Sans", sans-serif',
    });
  });

  test('[APAPPK-BUS-U02] with nothing saved, keeps Verbo Dark, English and the default font', async () => {
    stale();
    const calls = mainAnswering({ 'settings:appearance': ok({}) });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([{ channel: 'settings:appearance', input: {} }]);
    expect(result.current.font).toBe(undefined);
    expect(page()).toStrictEqual(DEFAULTS);
  });

  test('[APAPPK-BUS-U03] a failed read keeps the defaults', async () => {
    stale();
    mainAnswering({
      'settings:appearance': fail({ code: 'settings-unreadable', message: 'Sem pasta.' }),
    });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    expect(result.current.theme).toBe('verbo-dark');
    expect(page()).toStrictEqual(DEFAULTS);
  });

  test('[APAPPK-BUS-U04] chooseTheme applies the theme at once and saves it', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({}),
      'settings:theme': ok({ theme: 'dracula' }),
    });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    act(() => result.current.chooseTheme('dracula'));
    expect(result.current.theme).toBe('dracula');
    expect(page().theme).toBe('dracula');
    expect(calls).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:theme', input: { theme: 'dracula' } },
    ]);
  });

  test('[APAPPK-BUS-U05] chooseFont applies the font at once and saves it; null goes back to the default', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({ theme: 'nord' }),
      'settings:font': ok({ theme: 'nord' }),
    });
    const { result } = renderHook(() => usePreferences());
    await waitFor(() => expect(result.current.theme).toBe('nord'));
    act(() => result.current.chooseFont('Cantarell'));
    expect(result.current.font).toBe('Cantarell');
    expect(page().font).toBe('"Cantarell", sans-serif');
    act(() => result.current.chooseFont(null));
    expect(result.current.font).toBe(undefined);
    expect(page().font).toBe('');
    expect(result.current.theme).toBe('nord');
    expect(calls.filter((call) => call.channel === 'settings:font')).toStrictEqual([
      { channel: 'settings:font', input: { font: 'Cantarell' } },
      { channel: 'settings:font', input: { font: null } },
    ]);
  });

  test('[APAPPK-BUS-U06] chooseLanguage puts the language on the page at once and saves it', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({}),
      'settings:language': ok({ language: 'pt' }),
    });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    act(() => result.current.chooseLanguage('pt'));
    expect(result.current.language).toBe('pt');
    expect(page().language).toBe('pt');
    expect(calls).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:language', input: { language: 'pt' } },
    ]);
  });

  test('[APAPPK-BUS-U08] starts on the appearance remembered on this device, already on the page before the server answers', async () => {
    stale();
    const answer = Promise.withResolvers<unknown>();
    mainAnswering({ 'settings:appearance': answer.promise });
    localStorage.setItem('verbo-ade.appearance', JSON.stringify({ theme: 'nord', language: 'pt' }));
    const { result } = renderHook(() => usePreferences());
    expect(result.current.settled).toBe(true);
    expect(result.current.theme).toBe('nord');
    expect(page()).toStrictEqual({ theme: 'nord', language: 'pt', font: '' });
    await act(() => answer.resolve(ok({ theme: 'dracula', language: 'pt' })));
    expect(page().theme).toBe('dracula');
    expect(localStorage.getItem('verbo-ade.appearance')).toBe(
      '{"theme":"dracula","language":"pt"}',
    );
  });

  test('[APAPPK-BUS-U09] the first time on this device it is not settled until the server answers, and then remembers it and each choice', async () => {
    const answer = Promise.withResolvers<unknown>();
    mainAnswering({
      'settings:appearance': answer.promise,
      'settings:language': ok({ language: 'en' }),
    });
    const { result } = renderHook(() => usePreferences());
    expect(result.current.settled).toBe(false);
    expect(localStorage.getItem('verbo-ade.appearance')).toBe(null);
    await act(() => answer.resolve(ok({ language: 'pt' })));
    expect(result.current.settled).toBe(true);
    expect(localStorage.getItem('verbo-ade.appearance')).toBe('{"language":"pt"}');
    act(() => result.current.chooseLanguage('en'));
    expect(localStorage.getItem('verbo-ade.appearance')).toBe('{"language":"en"}');
  });

  test('[APAPPK-BUS-U10] a remembered appearance that does not serve is ignored, and a failed read settles on the defaults without remembering them', async () => {
    stale();
    mainAnswering({
      'settings:appearance': fail({ code: 'settings-unreadable', message: 'Sem pasta.' }),
    });
    localStorage.setItem('verbo-ade.appearance', '{"theme": "Nord!"}');
    const broken = renderHook(() => usePreferences());
    expect(broken.result.current.settled).toBe(false);
    expect(page()).toStrictEqual(DEFAULTS);
    await act(() => Promise.resolve());
    expect(broken.result.current.settled).toBe(true);
    expect(localStorage.getItem('verbo-ade.appearance')).toBe('{"theme": "Nord!"}');
    localStorage.setItem('verbo-ade.appearance', '{nem json');
    const garbled = renderHook(() => usePreferences());
    expect(garbled.result.current.theme).toBe('verbo-dark');
  });

  test('[APAPPK-BUS-U11] with no glass chosen, the windows are Liquid Glass over the ASCII art backdrop', async () => {
    mainAnswering({ 'settings:appearance': ok({}) });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    expect(result.current.glass).toStrictEqual({ transparency: 55, blur: 60 });
    expect(result.current.backdrop).toBe('ascii');
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--glass-opacity')).toBe('0.45');
    expect(style.getPropertyValue('--glass-blur')).toBe('24px');
    expect(style.getPropertyValue('--glass-solid')).toBe('0');
  });

  test('[APAPPK-BUS-U12] previewGlass shows the glass without saving it, and chooseGlass saves it', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({}),
      'settings:glass': ok({ glass: { transparency: 0, blur: 30 } }),
    });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    act(() => result.current.previewGlass({ transparency: 80, blur: 30 }));
    expect(document.documentElement.style.getPropertyValue('--glass-opacity')).toBe('0.2');
    act(() => result.current.chooseGlass({ transparency: 0, blur: 30 }));
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--glass-opacity')).toBe('1');
    expect(style.getPropertyValue('--glass-blur')).toBe('0px');
    expect(style.getPropertyValue('--glass-solid')).toBe('1');
    expect(calls).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:glass', input: { glass: { transparency: 0, blur: 30 } } },
    ]);
  });

  test('[APAPPK-BUS-U13] chooseBackdrop swaps the backdrop at once and saves it', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({ backdrop: 'ascii' }),
      'settings:backdrop': ok({ backdrop: 'plain' }),
    });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    act(() => result.current.chooseBackdrop('plain'));
    expect(result.current.backdrop).toBe('plain');
    expect(calls).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:backdrop', input: { backdrop: 'plain' } },
    ]);
  });

  test('[APAPPK-BUS-U14] with the image as backdrop, reads the wallpaper as a data URL; picking another saves it and shows it at once', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({ backdrop: 'image' }),
      'settings:wallpaper': ok({ mediaType: 'image/png', data: 'iVBORw0KGgo=' }),
      'settings:pickWallpaper': ok({ backdrop: 'image' }),
    });
    const { result } = renderHook(() => usePreferences());
    await waitFor(() =>
      expect(result.current.wallpaper).toBe('data:image/png;base64,iVBORw0KGgo='),
    );
    act(() => result.current.pickWallpaper({ mediaType: 'image/jpeg', data: '/9j/4AAQ' }));
    await waitFor(() => expect(result.current.wallpaper).toBe('data:image/jpeg;base64,/9j/4AAQ'));
    expect(calls.filter((call) => call.channel === 'settings:pickWallpaper')).toStrictEqual([
      {
        channel: 'settings:pickWallpaper',
        input: { wallpaper: { mediaType: 'image/jpeg', data: '/9j/4AAQ' } },
      },
    ]);
  });

  test('[APAPPK-BUS-U15] with another backdrop, there is no wallpaper and it is not read', async () => {
    const calls = mainAnswering({ 'settings:appearance': ok({ backdrop: 'plain' }) });
    const { result } = renderHook(() => usePreferences());
    await act(() => Promise.resolve());
    expect(result.current.wallpaper).toBe(undefined);
    expect(calls).toStrictEqual([{ channel: 'settings:appearance', input: {} }]);
  });
});
