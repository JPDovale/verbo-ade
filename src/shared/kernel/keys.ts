/** Uma tecla apertada, como o protocolo do Chromium (`Input.dispatchKeyEvent`) a recebe. */
export interface Keystroke {
  readonly key: string;
  readonly code: string;
  /** O código de tecla do Windows (o Chromium o usa para os atalhos e as teclas de controle). */
  readonly keyCode: number;
  /** A soma dos modificadores: Alt 1, Ctrl 2, Meta 4, Shift 8. */
  readonly modifiers: number;
  /** O texto que a tecla escreve (sem modificador de atalho), se escreve. */
  readonly text?: string;
}

const MODIFIERS: Readonly<Record<string, number>> = {
  alt: 1,
  option: 1,
  ctrl: 2,
  control: 2,
  meta: 4,
  cmd: 4,
  command: 4,
  super: 4,
  shift: 8,
};

/** As teclas com nome: a tecla, o código, o código do Windows e o texto que escrevem. */
const NAMED: Readonly<Record<string, readonly [string, string, number, string?]>> = {
  enter: ['Enter', 'Enter', 13, '\r'],
  return: ['Enter', 'Enter', 13, '\r'],
  tab: ['Tab', 'Tab', 9],
  escape: ['Escape', 'Escape', 27],
  esc: ['Escape', 'Escape', 27],
  backspace: ['Backspace', 'Backspace', 8],
  delete: ['Delete', 'Delete', 46],
  space: [' ', 'Space', 32, ' '],
  arrowup: ['ArrowUp', 'ArrowUp', 38],
  up: ['ArrowUp', 'ArrowUp', 38],
  arrowdown: ['ArrowDown', 'ArrowDown', 40],
  down: ['ArrowDown', 'ArrowDown', 40],
  arrowleft: ['ArrowLeft', 'ArrowLeft', 37],
  left: ['ArrowLeft', 'ArrowLeft', 37],
  arrowright: ['ArrowRight', 'ArrowRight', 39],
  right: ['ArrowRight', 'ArrowRight', 39],
  home: ['Home', 'Home', 36],
  end: ['End', 'End', 35],
  pageup: ['PageUp', 'PageUp', 33],
  pagedown: ['PageDown', 'PageDown', 34],
  insert: ['Insert', 'Insert', 45],
};

/** Uma tecla de função (F1 a F12). */
function functionKey(name: string): readonly [string, string, number] | undefined {
  const number = /^f(\d{1,2})$/.exec(name)?.[1];
  const index = Number(number);
  if (number === undefined || index < 1 || index > 12) return undefined;
  return [`F${String(index)}`, `F${String(index)}`, 111 + index];
}

/** Uma tecla de um caractere só: a letra, o dígito ou o símbolo. */
function characterKey(char: string, shifted: boolean): readonly [string, string, number, string] {
  const upper = char.toUpperCase();
  if (/^[a-z]$/i.test(char)) {
    const key = shifted ? upper : char.toLowerCase();
    return [key, `Key${upper}`, upper.charCodeAt(0), key];
  }
  if (/^\d$/.test(char)) return [char, `Digit${char}`, char.charCodeAt(0), char];
  return [char, '', 0, char];
}

/** Os pedaços de um atalho; `+` sozinho (ou no fim, como em `ctrl++`) é a própria tecla. */
function partsOf(combo: string): string[] {
  if (!combo.endsWith('+')) return combo.split('+');
  const held = combo.slice(0, -1).replace(/\+$/, '');
  return [...(held === '' ? [] : held.split('+')), '+'];
}

/** A tecla pelo nome: uma com nome, uma de função ou um caractere. */
function keyOf(
  name: string,
  shifted: boolean,
): readonly [string, string, number, string?] | undefined {
  const lower = name.toLowerCase();
  const named = NAMED[lower] ?? functionKey(lower);
  if (named) return named;
  return name.length === 1 ? characterKey(name, shifted) : undefined;
}

/**
 * A tecla de um atalho escrito por gente (`Enter`, `ctrl+a`, `Shift+Tab`, `F5`, `/`): a tecla, o
 * código e os modificadores. Com Ctrl, Alt ou Meta a tecla não escreve nada (é um atalho).
 * `undefined` quando o atalho não tem tecla ou a tecla não existe.
 */
export function keystrokeOf(combo: string): Keystroke | undefined {
  const parts = partsOf(combo);
  const name = parts.at(-1)?.trim() ?? '';
  const held = parts.slice(0, -1).map((part) => part.trim().toLowerCase());
  if (name === '' || held.some((part) => MODIFIERS[part] === undefined)) return undefined;
  const modifiers = held.reduce((sum, part) => sum | (MODIFIERS[part] ?? 0), 0);
  const found = keyOf(name, (modifiers & 8) !== 0);
  if (!found) return undefined;
  const [key, code, keyCode, text] = found;
  // Com Ctrl, Alt ou Meta a tecla é um atalho: não escreve nada.
  const writes = text !== undefined && (modifiers & 7) === 0;
  return { key, code, keyCode, modifiers, ...(writes ? { text } : {}) };
}
