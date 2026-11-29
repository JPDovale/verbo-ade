import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef, type ReactElement } from 'react';

/** Onde a saída é escrita: o texto como o shell manda, com as cores e os movimentos dele. */
interface Screen {
  readonly write: (data: string) => void;
  /** Apaga tudo (a saída recomeçou). */
  readonly reset: () => void;
}

export interface ConsoleProps {
  /** O nome da tela, para quem não a vê. */
  readonly label: string;
  /** Liga a tela à fonte da saída e devolve como desligar. Mudar de função religa do começo. */
  readonly connect: (screen: Screen) => () => void;
  /** O que a pessoa digita; sem ele, a tela é só de leitura. */
  readonly onInput?: ((data: string) => void) | undefined;
  /** A tela fica na linha que começa assim (quando a saída a tem), até a pessoa rolar. */
  readonly mark?: string | undefined;
  /** O tamanho da tela, em caracteres, ao abrir e quando muda. */
  readonly onResize?: ((cols: number, rows: number) => void) | undefined;
}

/** As cores da tela, lidas do tema em uso (o terminal desenha as próprias, não por classes). */
function themeOf(element: HTMLElement): Record<string, string> {
  const styles = getComputedStyle(element);
  const color = (name: string): string => styles.getPropertyValue(`--color-${name}`).trim();
  return {
    background: color('chrome'),
    foreground: color('text'),
    cursor: color('accent'),
    cursorAccent: color('chrome'),
    selectionBackground: color('line-strong'),
  };
}

/**
 * Uma tela de terminal (xterm), que ocupa o espaço que recebe: mostra a saída ligada por `connect` e,
 * com `onInput`, recebe o que a pessoa digita.
 */
export function Console({ label, connect, onInput, onResize, mark }: ConsoleProps): ReactElement {
  const host = useRef<HTMLElement>(null);
  // Guardados à parte: trocar de função não desmonta a tela.
  const input = useRef(onInput);
  const resize = useRef(onResize);
  useEffect(() => {
    input.current = onInput;
    resize.current = onResize;
  });
  const readOnly = onInput === undefined;
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const terminal = new Terminal({
      theme: themeOf(element),
      fontFamily: getComputedStyle(element).fontFamily,
      fontSize: 12,
      cursorBlink: !readOnly,
      disableStdin: readOnly,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    // Ctrl+Shift+C copia a seleção (o Ctrl+C continua interrompendo o que roda).
    terminal.attachCustomKeyEventHandler((event) => {
      if (!event.ctrlKey || !event.shiftKey || event.code !== 'KeyC') return true;
      if (event.type === 'keydown') void navigator.clipboard?.writeText(terminal.getSelection());
      event.preventDefault();
      return false;
    });
    terminal.open(element);
    terminal.onData((data) => input.current?.(data));
    terminal.onResize(({ cols, rows }) => resize.current?.(cols, rows));
    fit.fit();
    resize.current?.(terminal.cols, terminal.rows);
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => fit.fit());
    observer?.observe(element);
    // Só de leitura, sem cursor (apagar a tela o traz de volta, então some de novo).
    const quiet = readOnly ? '\x1b[?25l' : '';
    terminal.write(quiet);
    // A linha pedida fica no topo (a tela que muda de tamanho voltaria ao fim) até a pessoa rolar.
    const pin = { on: mark !== undefined };
    const seek = (): void => {
      if (!pin.on || mark === undefined) return;
      const { active } = terminal.buffer;
      for (let line = 0; line < active.length; line += 1) {
        if (!active.getLine(line)?.translateToString(true).startsWith(mark)) continue;
        return terminal.scrollToLine(line);
      }
    };
    const release = (): void => {
      pin.on = false;
    };
    element.addEventListener('wheel', release, { capture: true, passive: true });
    element.addEventListener('pointerdown', release, true);
    element.addEventListener('keydown', release, true);
    terminal.onResize(() => setTimeout(seek));
    const disconnect = connect({
      write: (data) => terminal.write(data, seek),
      // Pela própria fila de escrita: o que já foi mandado não reaparece depois de apagar.
      reset: () => terminal.write(`\x1bc${quiet}`),
    });
    if (!readOnly) terminal.focus();
    return () => {
      disconnect();
      observer?.disconnect();
      element.removeEventListener('wheel', release, true);
      element.removeEventListener('pointerdown', release, true);
      element.removeEventListener('keydown', release, true);
      terminal.dispose();
    };
  }, [connect, readOnly, mark]);
  return (
    <section
      aria-label={label}
      className="min-h-0 min-w-0 flex-1 overflow-hidden bg-chrome py-1 pl-2 font-terminal"
      ref={host}
    />
  );
}
