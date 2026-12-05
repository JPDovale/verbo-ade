import type { Wording } from './en.catalog';

export const ptCatalog: Wording = {
  title: (name) => `Terminal · ${name}`,
  output: 'Saída da aplicação',
  report: (run) => `Testes · ${run}`,
  whole: 'Tudo',
  reportOutput: 'Saída dos testes',
  shell: (number) => `Terminal ${number}`,
  newShell: 'Novo terminal',
  closeShell: (number) => `Fechar o terminal ${number}`,
  split: 'Dividir',
  unsplit: 'Desfazer a divisão',
  hide: 'Recolher o terminal',
  resize: 'Redimensionar o terminal',
  maximize: 'Maximizar o terminal',
  restore: 'Restaurar o terminal',
  ended: '[o shell saiu]',
  endedWith: (code) => `[o shell saiu com ${code}]`,
};
