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
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-9 rounded-lg';
const ACTIVE = `${SQUARE} bg-line text-text`;
const IDLE = `${SQUARE} text-faint hover:bg-line hover:text-text`;

describe('ActivityBarComponent', () => {
  test('[SHACTC-BUS-U01] marks Agents as the active section, Rooms below it, and Settings at the bottom', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="agents" />);
    expect(sectionsOf(container)).toStrictEqual([
      {
        label: 'Agents',
        pressed: 'true',
        icon: 'lucide lucide-bot shrink-0 size-5.5',
        className: ACTIVE,
      },
      {
        label: 'Rooms',
        pressed: 'false',
        icon: 'lucide lucide-network shrink-0 size-5.5',
        className: IDLE,
      },
      {
        label: 'Settings',
        pressed: 'false',
        icon: 'lucide lucide-settings shrink-0 size-5.5',
        className: IDLE,
      },
    ]);
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center bg-chrome w-12 flex-col gap-1 pb-2');
    expect(bar?.children[2]?.className).toBe('flex-1');
  });

  test('[SHACTC-BUS-U02] marks Settings as the active section', () => {
    const { container } = render(<ActivityBarComponent onSelect={() => {}} section="settings" />);
    expect(sectionsOf(container)).toStrictEqual([
      {
        label: 'Agents',
        pressed: 'false',
        icon: 'lucide lucide-bot shrink-0 size-5.5',
        className: IDLE,
      },
      {
        label: 'Rooms',
        pressed: 'false',
        icon: 'lucide lucide-network shrink-0 size-5.5',
        className: IDLE,
      },
      {
        label: 'Settings',
        pressed: 'true',
        icon: 'lucide lucide-settings shrink-0 size-5.5',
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
    fireEvent.click(view.getByLabelText('Settings'));
    fireEvent.click(view.getByLabelText('Agents'));
    expect(chosen).toStrictEqual(['settings', 'agents']);
  });

  test('[SHACTC-BUS-U04] marks Rooms as the active section and opens it on press', () => {
    const chosen: Section[] = [];
    const { container } = render(
      <ActivityBarComponent onSelect={(section) => chosen.push(section)} section="rooms" />,
    );
    const rooms = within(container).getByRole('button', { name: 'Rooms' });
    expect(rooms.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(rooms);
    expect(chosen).toStrictEqual(['rooms']);
  });
});
