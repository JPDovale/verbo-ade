import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TextArea } from './text-area.primitive';

describe('TextArea', () => {
  test('[TEXTAR-BUS-U01] is a multi-line field named by the label, with the label as placeholder by default', () => {
    const { container } = render(
      <TextArea label="Prompt" onChange={() => {}} value="Revisa PRs." />,
    );
    expect(container.innerHTML).toBe(
      '<div class="relative isolate flex w-full min-w-0 flex-col rounded-md bg-chrome"><textarea aria-label="Prompt" class="w-full min-w-0 text-sm text-text outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted min-h-28 resize-y rounded-md border border-line bg-transparent px-2.5 py-2 focus:border-accent" placeholder="Prompt" rows="5" spellcheck="false">Revisa PRs.</textarea></div>',
    );
  });

  test('[TEXTAR-BUS-U02] shows the placeholder it is given', () => {
    const { container } = render(
      <TextArea label="Prompt" onChange={() => {}} placeholder="Descreva o papel" value="" />,
    );
    expect(within(container).getByLabelText('Prompt').getAttribute('placeholder')).toBe(
      'Descreva o papel',
    );
  });

  test('[TEXTAR-BUS-U03] hands each change to onChange', () => {
    const typed: string[] = [];
    const { container } = render(
      <TextArea label="Prompt" onChange={(value) => typed.push(value)} value="" />,
    );
    fireEvent.change(within(container).getByLabelText('Prompt'), {
      target: { value: 'Linha 1\nLinha 2' },
    });
    expect(typed).toStrictEqual(['Linha 1\nLinha 2']);
  });

  test('[TEXTAR-BUS-U04] Enter hands the text over; Shift+Enter only types; Ctrl+Enter or Cmd+Enter breaks the line where the caret is', () => {
    const submitted: string[] = [];
    const typed: string[] = [];
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={(value) => typed.push(value)}
        onSubmit={() => submitted.push('submit')}
        value="OiTudo"
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Mensagem');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(submitted).toStrictEqual(['submit']);
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    expect(submitted).toStrictEqual(['submit']);
    field.setSelectionRange(2, 2);
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });
    expect(typed).toStrictEqual(['Oi\nTudo', 'Oi\nTudo']);
    expect(submitted).toStrictEqual(['submit']);
  });

  test('[TEXTAR-BUS-U05] bare, has no border nor background and does not resize, to live inside a box', () => {
    const { container } = render(
      <TextArea label="Mensagem" onChange={() => {}} value="" variant="bare" />,
    );
    const field = within(container).getByLabelText('Mensagem');
    expect(field.className).toBe(
      'w-full min-w-0 text-sm text-text outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted field-sizing-content max-h-composer min-h-12 resize-none bg-transparent px-1 py-1',
    );
    expect(field.getAttribute('rows')).toBe('2');
  });

  test('[TEXTAR-BUS-U06] disabled, the field takes no focus, and its placeholder still says why', () => {
    const { container } = render(
      <TextArea disabled label="Mensagem" onChange={() => {}} placeholder="Arquivada" value="" />,
    );
    const field = within(container).getByLabelText('Mensagem');
    field.focus();
    expect(field.hasAttribute('disabled')).toBe(true);
    expect(document.activeElement).toBe(document.body);
    expect(field.getAttribute('placeholder')).toBe('Arquivada');
  });

  test('[TEXTAR-BUS-U07] read only, typing, pasting and dropping change nothing and Enter hands nothing over, but the field still takes focus', () => {
    const typed: string[] = [];
    const submitted: string[] = [];
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={(value) => typed.push(value)}
        onSubmit={() => submitted.push('submit')}
        readOnly
        value="Oi"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    fireEvent.change(field, { target: { value: 'Oi, tudo' } });
    const pasted = fireEvent.paste(field);
    const dropped = fireEvent.drop(field);
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    field.focus();
    expect([
      typed,
      submitted,
      pasted,
      dropped,
      field.hasAttribute('readonly'),
      field.getAttribute('aria-readonly'),
      field.hasAttribute('disabled'),
      document.activeElement === field,
    ]).toStrictEqual([[], [], false, false, true, 'true', false, true]);
  });

  test('[TEXTAR-BUS-U08] provisional, only the text heard shows in the muted tone; the rest keeps the normal one, and the field only shows the caret', () => {
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        provisional={{ start: 4, end: 7 }}
        value="Bom olá dia"
        variant="bare"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    expect([field.className, field.previousElementSibling?.outerHTML]).toStrictEqual([
      'w-full min-w-0 text-sm text-transparent caret-text outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted field-sizing-content max-h-composer min-h-12 resize-none bg-transparent px-1 py-1',
      '<div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10 overflow-y-auto text-sm break-words whitespace-pre-wrap text-text px-1 py-1">Bom <span class="text-muted">olá</span> dia\u200b</div>',
    ]);
  });

  test('[TEXTAR-BUS-U09] tells where the caret is (the end of the selection) at each selection and each change', () => {
    const carets: number[] = [];
    const { container } = render(
      <TextArea
        label="Mensagem"
        onCaret={(position) => carets.push(position)}
        onChange={() => {}}
        value="Oi, tudo bem"
      />,
    );
    const field = within(container).getByLabelText<HTMLTextAreaElement>('Mensagem');
    field.setSelectionRange(2, 2);
    fireEvent.select(field);
    field.setSelectionRange(4, 8);
    fireEvent.select(field);
    fireEvent.change(field, { target: { value: 'Oi, tudo bem?' } });
    expect(carets).toStrictEqual([2, 8, 13]);
  });

  test('[TEXTAR-BUS-U10] with no text heard, there is no layer and the field keeps its color', () => {
    const { container } = render(
      <TextArea label="Mensagem" onChange={() => {}} value="Bom dia" variant="bare" />,
    );
    const field = within(container).getByLabelText('Mensagem');
    expect([
      field.className,
      field.previousElementSibling,
      container.querySelector('[aria-hidden]'),
    ]).toStrictEqual([
      'w-full min-w-0 text-sm text-text outline-none placeholder:text-faint disabled:cursor-default disabled:placeholder:text-muted field-sizing-content max-h-composer min-h-12 resize-none bg-transparent px-1 py-1',
      null,
      null,
    ]);
  });

  test('[TEXTAR-BUS-U11] an empty stretch of text heard mutes nothing', () => {
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        provisional={{ start: 3, end: 3 }}
        value="Bom dia"
        variant="bare"
      />,
    );
    const layer = within(container).getByLabelText('Mensagem').previousElementSibling;
    expect([layer?.querySelector('.text-muted')?.textContent, layer?.textContent]).toStrictEqual([
      '',
      'Bom dia\u200b',
    ]);
  });

  test('[TEXTAR-BUS-U12] the field is the same element before, during and after the text heard (it is never created again)', () => {
    const { container, rerender } = render(
      <TextArea label="Mensagem" onChange={() => {}} value="Bom dia" variant="bare" />,
    );
    const before = within(container).getByLabelText('Mensagem');
    rerender(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        provisional={{ start: 4, end: 7 }}
        value="Bom olá dia"
        variant="bare"
      />,
    );
    const during = within(container).getByLabelText('Mensagem');
    const layered = during.previousElementSibling?.getAttribute('aria-hidden');
    rerender(<TextArea label="Mensagem" onChange={() => {}} value="Bom olá dia" variant="bare" />);
    const after = within(container).getByLabelText('Mensagem');
    expect([
      during === before,
      after === before,
      layered,
      after.previousElementSibling,
    ]).toStrictEqual([true, true, 'true', null]);
  });

  test('[TEXTAR-BUS-U13] with the text heard, read only still holds: typing, pasting and dropping change nothing, and Enter hands nothing over', () => {
    const typed: string[] = [];
    const submitted: string[] = [];
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={(value) => typed.push(value)}
        onSubmit={() => submitted.push('submit')}
        provisional={{ start: 0, end: 2 }}
        readOnly
        value="Oi"
        variant="bare"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    fireEvent.change(field, { target: { value: 'Oi, tudo' } });
    const pasted = fireEvent.paste(field);
    const dropped = fireEvent.drop(field);
    fireEvent.keyDown(field, { key: 'Enter' });
    field.focus();
    expect([
      typed,
      submitted,
      pasted,
      dropped,
      field.hasAttribute('readonly'),
      document.activeElement === field,
    ]).toStrictEqual([[], [], false, false, true, true]);
  });

  test('[TEXTAR-BUS-U14] the layer of the text heard follows the scroll of the field', () => {
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        provisional={{ start: 0, end: 3 }}
        value={'olá\n'.repeat(80)}
        variant="bare"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    field.scrollTop = 120;
    fireEvent.scroll(field);
    expect(field.previousElementSibling?.scrollTop).toBe(120);
  });
});
