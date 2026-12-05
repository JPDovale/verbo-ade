/** Os textos do terminal integrado. */
export interface Wording {
  readonly title: (name: string) => string;
  readonly output: string;
  /** A saída de uma execução de testes. */
  readonly report: (run: string) => string;
  readonly whole: string;
  readonly reportOutput: string;
  /** O nome de um terminal pelo número dele (já escrito). */
  readonly shell: (number: string) => string;
  readonly newShell: string;
  readonly closeShell: (number: string) => string;
  readonly split: string;
  readonly unsplit: string;
  readonly hide: string;
  readonly resize: string;
  readonly maximize: string;
  readonly restore: string;
  /** O fim do shell, sem código e com ele (já escrito). */
  readonly ended: string;
  readonly endedWith: (code: string) => string;
}

export const enCatalog: Wording = {
  title: (name) => `Terminal · ${name}`,
  output: 'Application output',
  report: (run) => `Tests · ${run}`,
  whole: 'Everything',
  reportOutput: 'Test output',
  shell: (number) => `Terminal ${number}`,
  newShell: 'New terminal',
  closeShell: (number) => `Close terminal ${number}`,
  split: 'Split',
  unsplit: 'Close the split',
  hide: 'Hide the terminal',
  resize: 'Resize the terminal',
  maximize: 'Maximize the terminal',
  restore: 'Restore the terminal',
  ended: '[the shell exited]',
  endedWith: (code) => `[the shell exited with ${code}]`,
};
