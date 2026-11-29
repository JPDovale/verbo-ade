import { useText } from '../../language/hooks/use-text.hook';

/** Os textos do terminal integrado. */
export interface Wording {
  readonly title: (name: string) => string;
  readonly output: string;
  /** A saída de uma execução de testes. */
  readonly report: (run: string) => string;
  readonly whole: string;
  readonly reportOutput: string;
  readonly shell: (number: number) => string;
  readonly newShell: string;
  readonly closeShell: (number: number) => string;
  readonly split: string;
  readonly unsplit: string;
  readonly hide: string;
  readonly resize: string;
  readonly maximize: string;
  readonly restore: string;
  readonly ended: (code: number | null) => string;
}

const EN: Wording = {
  title: (name) => `Terminal · ${name}`,
  output: 'Application output',
  report: (run) => `Tests · ${run}`,
  whole: 'Everything',
  reportOutput: 'Test output',
  shell: (number) => `Terminal ${String(number)}`,
  newShell: 'New terminal',
  closeShell: (number) => `Close terminal ${String(number)}`,
  split: 'Split',
  unsplit: 'Close the split',
  hide: 'Hide the terminal',
  resize: 'Resize the terminal',
  maximize: 'Maximize the terminal',
  restore: 'Restore the terminal',
  ended: (code) => `[the shell exited${code === null ? '' : ` with ${String(code)}`}]`,
};

const PT: Wording = {
  title: (name) => `Terminal · ${name}`,
  output: 'Saída da aplicação',
  report: (run) => `Testes · ${run}`,
  whole: 'Tudo',
  reportOutput: 'Saída dos testes',
  shell: (number) => `Terminal ${String(number)}`,
  newShell: 'Novo terminal',
  closeShell: (number) => `Fechar o terminal ${String(number)}`,
  split: 'Dividir',
  unsplit: 'Desfazer a divisão',
  hide: 'Recolher o terminal',
  resize: 'Redimensionar o terminal',
  maximize: 'Maximizar o terminal',
  restore: 'Restaurar o terminal',
  ended: (code) => `[o shell saiu${code === null ? '' : ` com ${String(code)}`}]`,
};

/** Os textos no idioma da interface. */
export function useWording(): Wording {
  return useText().locale === 'pt' ? PT : EN;
}
