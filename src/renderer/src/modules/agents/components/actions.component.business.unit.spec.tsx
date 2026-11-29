import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ActionsComponent } from './actions.component';

describe('ActionsComponent', () => {
  test('[ACTION-BUS-U01] a single action with no title: new project', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(<ActionsComponent onNewProject={() => asked.push('project')} />);
    const view = within(container);
    expect(container.textContent).toBe('New project');
    fireEvent.click(view.getByRole('button', { name: 'New project' }));
    expect(asked).toStrictEqual(['project']);
  });

  test('[ACTION-BUS-U02] in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<ActionsComponent onNewProject={() => {}} />);
    expect(container.textContent).toBe('Novo projeto');
    document.documentElement.lang = 'en';
  });
});
