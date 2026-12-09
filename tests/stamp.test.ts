import { describe, it, expect } from 'vitest';
import {
  describeTree,
  formatStamp,
  fromDotGit,
  fromGit,
  reportStamp,
  type TreeInfo,
} from '../tools/stamp';

/**
 * Sections 201 and 204, consolidated.
 *
 * The thing being guarded is not the format. It is that a report never claims
 * to be something it is not: never a clean tree it has not checked, never a
 * commit it did not find. `tools/out/spyprobe.txt` cost a section's reasoning
 * by saying nothing at all; a stamp that says the wrong thing confidently
 * would be worse than that.
 */

const WHEN = new Date('2026-12-09T15:42:07Z');

const tree = (over: Partial<TreeInfo> = {}): TreeInfo => ({
  commit: 'abc1234',
  branch: 'probe/search-gates',
  dirty: false,
  via: 'git',
  ...over,
});

describe('the report stamp', () => {
  it('names the commit, the branch and the measuring time', () => {
    const s = formatStamp('24 games, tuned seeds', tree(), WHEN);
    expect(s).toContain('24 games, tuned seeds');
    expect(s).toContain('`abc1234`');
    expect(s).toContain('`probe/search-gates`');
    expect(s).toContain('2026-12-09 15:42 UTC');
  });

  it('gives the reader the command, which is the half that works', () => {
    // Knowing a report came from abc1234 helped nobody for three weeks. The
    // command is what turns the stamp into a check.
    const s = formatStamp('24 games', tree(), WHEN, ['src/sim/spying.ts', 'src/ai/ai.ts']);
    expect(s).toContain('git log abc1234..HEAD -- src/sim/spying.ts src/ai/ai.ts');
  });

  it('still gives a usable command when no paths were named', () => {
    const s = formatStamp('24 games', tree(), WHEN);
    expect(s).toContain('git log abc1234..HEAD');
    expect(s, 'no dangling separator').not.toContain('HEAD --');
  });

  it('says so when the tree was dirty', () => {
    expect(formatStamp('x', tree({ dirty: true }), WHEN)).toContain('uncommitted changes');
  });

  it('and does not claim a clean tree when cleanliness is unknown', () => {
    // `dirty: null` is the fallback route's answer. Printing nothing is
    // right; printing "clean" would be the lie this file exists to prevent.
    const s = formatStamp('x', tree({ dirty: null, via: 'dotgit' }), WHEN);
    expect(s).not.toContain('uncommitted');
    expect(s).not.toContain('clean');
    expect(s, 'the commit is still named').toContain('`abc1234`');
  });

  it('omits the branch rather than inventing one for a detached head', () => {
    const s = formatStamp('x', tree({ branch: null }), WHEN);
    expect(s).not.toContain(' on `');
    expect(s).toContain('`abc1234`');
  });

  it('warns loudly, and drops the command, when it found no commit at all', () => {
    const s = formatStamp('x', { commit: null, branch: null, dirty: null, via: 'unknown' }, WHEN);
    expect(s).toContain('unknown commit');
    expect(s, 'a command with no commit in it would be a trap').not.toContain('git log');
    expect(s).toContain('undated');
  });

  it('reads this repository, by whichever route answered', () => {
    const info = describeTree();
    expect(info.via, 'one of the two routes should have worked here').not.toBe('unknown');
    expect(info.commit, 'a short hash').toMatch(/^[0-9a-f]{7,}$/);
    if (info.via === 'git') {
      expect(typeof info.dirty, 'git is the only route that knows').toBe('boolean');
    } else {
      expect(info.dirty, 'the fallback must not guess').toBeNull();
    }
  });

  it('agrees with itself: the two routes find the same commit', () => {
    // The fallback only ever runs when `git` has already failed, so without
    // this it could be wrong for years and no run would notice. Both are
    // asked here, on a repository where both work.
    const viaGit = fromGit();
    const viaDotGit = fromDotGit();
    expect(viaGit, 'git should answer in this repository').not.toBeNull();
    expect(viaDotGit, 'and so should reading .git').not.toBeNull();
    expect(viaDotGit?.commit, 'the two routes must not disagree about HEAD').toBe(viaGit?.commit);
    expect(viaDotGit?.branch).toBe(viaGit?.branch);
    // One honest difference, which is the reason git is asked first.
    expect(typeof viaGit?.dirty).toBe('boolean');
    expect(viaDotGit?.dirty, 'reading .git cannot know this').toBeNull();
  });

  it('produces a single italic line, or that line plus the command', () => {
    const s = reportStamp('24 games');
    const lines = s.split('\n').filter((l) => l !== '');
    expect(lines.length).toBeLessThanOrEqual(2);
    for (const line of lines) {
      expect(line.startsWith('*') && line.endsWith('*'), `markdown italics: ${line}`).toBe(true);
    }
  });
});
