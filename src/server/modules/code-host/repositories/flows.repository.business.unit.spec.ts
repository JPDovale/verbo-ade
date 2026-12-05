import { describe, expect, test } from 'vitest';
import type { DeviceLogin } from '../../../shared/providers/code-host/code-host.provider';
import { FlowsRepository } from './flows.repository';

/** Um login que conta quantas vezes foi cancelado. */
function flow(): { login: DeviceLogin; cancelled: number[] } {
  const cancelled: number[] = [];
  return {
    login: {
      url: 'https://github.com/login/device',
      code: 'ABCD-1234',
      cancel: () => {
        cancelled.push(1);
      },
      done: new Promise(() => {}),
    },
    cancelled,
  };
}

describe('FlowsRepository (github)', () => {
  test('[GHFLOW-BUS-U01] a new login for the account cancels the one running, and only the current one is forgotten', () => {
    const flows = new FlowsRepository();
    const first = flow();
    const second = flow();
    flows.save('github-t1', first.login);
    flows.save('github-t1', second.login);
    expect(first.cancelled).toStrictEqual([1]);
    expect(flows.find('github-t1')).toBe(second.login);
    flows.forget('github-t1', first.login);
    expect(flows.find('github-t1')).toBe(second.login);
    flows.forget('github-t1', second.login);
    expect(flows.find('github-t1')).toBeUndefined();
    expect(second.cancelled).toStrictEqual([]);
  });
});
