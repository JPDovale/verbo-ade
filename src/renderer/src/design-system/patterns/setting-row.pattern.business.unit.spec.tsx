import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SettingRow } from './setting-row.pattern';

describe('SettingRow', () => {
  test('[SETROW-BUS-U01] is a card row: the title and the faint description on the left, the control on the right', () => {
    const { container } = render(
      <SettingRow description="As cores do app." title="Tema">
        <span>controle</span>
      </SettingRow>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5">' +
        '<div class="flex flex-col gap-0 items-start">' +
        '<span class="min-w-0 truncate text-xs text-text">Tema</span>' +
        '<span class="min-w-0 truncate text-xs text-faint">As cores do app.</span></div>' +
        '<div aria-hidden="true" class="flex-1"></div><span>controle</span></div>',
    );
  });

  test('[SETROW-BUS-U02] cut at the end, the title and the description take the room left on the line, each entire on hover', () => {
    const branch = 'verbo/cartoes-de-hover-com-texto-longo-que-nao-cabe-na-largura-do-cartao';
    const { container } = render(
      <SettingRow cut="end" description={branch} title="Branch">
        <span>valor</span>
      </SettingRow>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5">' +
        '<div class="flex flex-col gap-0 items-stretch min-w-0 flex-1">' +
        '<span class="min-w-0 truncate text-xs text-text" title="Branch">Branch</span>' +
        `<span class="min-w-0 truncate text-xs text-faint" title="${branch}">${branch}</span></div>` +
        '<span>valor</span></div>',
    );
  });

  test('[SETROW-BUS-U03] cut at the start, the description (a path) keeps its end in sight and shows itself entire on hover', () => {
    const path = '/home/ana/.verbo-ade/sandboxes/limites-globais-e-painel-inferior-legivel-8f8ef6';
    const { container } = render(
      <SettingRow cut="start" description={path} title="Pasta">
        <span>login</span>
      </SettingRow>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5">' +
        '<div class="flex flex-col gap-0 items-stretch min-w-0 flex-1">' +
        '<span class="min-w-0 truncate text-xs text-text" title="Pasta">Pasta</span>' +
        `<span class="block min-w-0 truncate text-left text-xs text-faint" dir="rtl" title="${path}"><bdi>${path}</bdi></span></div>` +
        '<span>login</span></div>',
    );
  });
});
