import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { AskerFaceComponent } from './asker-face.component';

const shop = '/home/ana/loja';
const mine: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'queued',
  slot: null,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};
const asked: TestRun = { ...mine, requester: 'chat-7', agent: 'revisor' };
const reviewer: Agent = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  avatar: { icon: 'star', color: 'blue' },
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'low',
    permissionMode: 'plan',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};

describe('AskerFaceComponent', () => {
  test('[ASKFAC-BUS-U01] the run of the person shows an icon, and that of a known agent its avatar', () => {
    const own = render(<AskerFaceComponent agents={[reviewer]} run={mine} />);
    expect(own.container.firstElementChild).toBeInstanceOf(SVGElement);
    own.unmount();
    const agent = render(<AskerFaceComponent agents={[reviewer]} run={asked} />);
    expect(agent.container.firstElementChild?.getAttribute('data-avatar')).toBe('star');
    agent.unmount();
  });

  test('[ASKFAC-BUS-U02] a chat that is not of a known agent shows by its own face, or by an icon without one', () => {
    const faced = render(
      <AskerFaceComponent agents={[]} faceOf={(chat) => <i>{`rosto de ${chat}`}</i>} run={asked} />,
    );
    expect(faced.container.innerHTML).toBe('<i>rosto de chat-7</i>');
    faced.unmount();
    const faceless = render(<AskerFaceComponent agents={[]} run={asked} />);
    expect(faceless.container.firstElementChild).toBeInstanceOf(SVGElement);
    faceless.unmount();
  });
});
