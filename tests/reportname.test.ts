import { describe, it, expect } from 'vitest';
import { reportName } from '../tools/reportname';

/**
 * The guard that `spyprobe` got at section 201 and `agentprobe` needed an hour
 * later, now in one place and tested here.
 *
 * What is being guarded is not the naming. It is that no run at a size other
 * than the canonical one can produce the canonical filename, whatever the size
 * is -- including the sizes nobody meant to pass.
 */
describe('where a probe report goes', () => {
  it('leaves the canonical name alone at the canonical size', () => {
    expect(reportName('agents.md', 6, 6)).toBe('agents.md');
    expect(reportName('spyprobe.txt', 8, 8)).toBe('spyprobe.txt');
  });

  it('marks a smaller run as the smoke it is', () => {
    expect(reportName('agents.md', 1, 6)).toBe('agents-smoke-1.md');
    expect(reportName('spyprobe.txt', 1, 8)).toBe('spyprobe-smoke-1.txt');
  });

  it('marks a larger run too, because it is not the run being cited either', () => {
    // Not the accident that prompted this, but the canonical file should mean
    // one size. A 40-game run landing on the 18-game name is the same lie.
    expect(reportName('agents.md', 40, 6)).toBe('agents-smoke-40.md');
  });

  it('keeps the arm in the name and puts the suffix last', () => {
    expect(reportName('agents-held-out-comeshome.md', 2, 6)).toBe(
      'agents-held-out-comeshome-smoke-2.md',
    );
  });

  it('puts the suffix before the extension, so a *.md glob still finds it', () => {
    expect(reportName('room.md', 3, 6).endsWith('.md')).toBe(true);
  });

  it('refuses the canonical name for a size that is not a number', () => {
    // The dangerous case, not the safe one: `Number(process.env.X)` is NaN for
    // a typo, `NaN === 6` is false, and the probe runs anyway at whatever
    // `seedSet` makes of it. It must not land on the file sections cite.
    expect(reportName('agents.md', Number.NaN, 6)).toBe('agents-smoke-unknown.md');
    expect(reportName('agents.md', Number.NaN, Number.NaN)).toBe('agents-smoke-unknown.md');
  });

  it('handles a name with no extension, and one with several dots', () => {
    expect(reportName('lateseeds', 1, 6)).toBe('lateseeds-smoke-1');
    expect(reportName('agents.held-out.md', 1, 6)).toBe('agents.held-out-smoke-1.md');
  });

  it('never returns the canonical name for a non-canonical size', () => {
    // The property the whole thing exists for, over the sizes a person would
    // plausibly type.
    const names = ['agents.md', 'builds-held-out.md', 'spyprobe.txt', 'poses.txt'];
    for (const name of names) {
      for (const size of [0, 1, 2, 3, 4, 8, 12, 18, 40, Number.NaN]) {
        if (size === 6) continue;
        expect(reportName(name, size, 6), `${name} at ${size}`).not.toBe(name);
      }
      expect(reportName(name, 6, 6)).toBe(name);
    }
  });
});
