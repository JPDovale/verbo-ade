import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ActivityBarComponent, type Section } from './activity-bar.component';

/** As seções como quem usa o app as vê: o nome, o desenho, se está ativa e o estilo. */
function sectionsOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button')
    .map((button) => ({
      label: button.getAttribute('aria-label'),
      pressed: button.getAttribute('aria-pressed'),
      icon: button.querySelector('svg')?.getAttribute('class'),
      className: button.className,
    }));
}

const SQUARE =
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-8 rounded-md';
const ACTIVE = `${SQUARE} bg-line text-text`;
const IDLE = `${SQUARE} text-faint hover:bg-line hover:text-text`;

describe('ActivityBarComponent', () => {
  test('[SHACTC-BUS-U01] marks Agentes as the active section, with Configurações at the bottom', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="agents" />);
    expect(sectionsOf(container)).toStrictEqual([
      {
        label: 'Agentes',
        pressed: 'true',
        icon: 'lucide lucide-bot shrink-0 size-4.5',
        className: ACTIVE,
      },
      {
        label: 'Configurações',
        pressed: 'false',
        icon: 'lucide lucide-settings shrink-0 size-4.5',
        className: IDLE,
      },
    ]);
    const bar = container.firstElementChild;
    expect(bar?.className).toBe(
      'flex shrink-0 items-center border-line bg-chrome w-12 flex-col gap-1 border-r py-2',
    );
    expect(bar?.children[1]?.className).toBe('flex-1');
  });

  test('[SHACTC-BUS-U02] marks Configurações as the active section', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="settings" />);
    expect(sectionsOf(container)).toStrictEqual([
      {
        label: 'Agentes',
        pressed: 'false',
        icon: 'lucide lucide-bot shrink-0 size-4.5',
        className: IDLE,
      },
      {
        label: 'Configurações',
        pressed: 'true',
        icon: 'lucide lucide-settings shrink-0 size-4.5',
        className: ACTIVE,
      },
    ]);
  });

  test('[SHACTC-BUS-U03] pressing a section hands it to onSelect', () => {
    const chosen: Section[] = [];
    const { container } = render(
      <ActivityBarComponent onSelect={(section) => chosen.push(section)} section="agents" />,
    );
    const view = within(container);
    fireEvent.click(view.getByLabelText('Configurações'));
    fireEvent.click(view.getByLabelText('Agentes'));
    expect(chosen).toStrictEqual(['settings', 'agents']);
  });
});
