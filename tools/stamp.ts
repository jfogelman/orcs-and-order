import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * What a report has to say about itself before anybody quotes it.
 *
 * **Why this exists, in one example.** `tools/out/spyprobe.txt` said 17,543
 * sweeps for 8 finds. That was written at section 184, and sections 199 and
 * 201 both cited it as the shipped game's rate -- for three weeks, with twelve
 * commits touching `spying.ts`, `ai.ts`, `unseen.ts` and `disguise.ts` in
 * between. The real figure was 27,119 and 57, a factor of seven out, and
 * nothing in the file said which game it described. A whole section was
 * argued on it.
 *
 * So a report states the tree that produced it *and* the command that checks
 * whether that tree still matters. The second half is the half that works:
 * knowing a report is from `abc1234` helps nobody who does not then look.
 *
 * ### Two ways to find the commit, because each one fails differently
 *
 * Sections 201 and 204 each grew a stamp independently and picked a different
 * route, so this keeps both rather than a winner.
 *
 * - **`git` itself** is asked first. It is the only route that knows about
 *   uncommitted changes, resolves a packed ref, and works inside a worktree
 *   where `.git` is a file rather than a directory. 201 avoided it because
 *   `node:child_process` had no types under this DOM-only tsconfig -- which
 *   was true, and is now two lines in `tests/node.d.ts`.
 * - **Reading `.git` directly** is the fallback, which is 201's version. It
 *   needs no subprocess and no `git` on the path.
 *
 * Both are wrapped, and a total failure degrades to an honest `unknown
 * commit`. A probe that has just spent forty minutes measuring must not lose
 * its report because `git` is missing.
 */
export interface TreeInfo {
  /** Short commit hash, or null if neither route could find one. */
  commit: string | null;
  /** Branch name, where it could be determined. */
  branch: string | null;
  /**
   * Whether the tree had uncommitted changes.
   *
   * `null` means *not known*, which is what the fallback route reports --
   * distinct from `false`, and the distinction matters: a stamp that silently
   * claims a clean tree is the same class of lie this whole file is about.
   */
  dirty: boolean | null;
  /** Which route answered, for the tests and for anybody debugging a stamp. */
  via: 'git' | 'dotgit' | 'unknown';
}

/** Ask `git`. Returns null if it is unavailable or this is not a repository. */
export function fromGit(): TreeInfo | null {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { encoding: 'utf8' }).trim();
  try {
    const commit = git('rev-parse', '--short', 'HEAD');
    if (!commit) return null;
    let branch: string | null = null;
    try {
      const named = git('rev-parse', '--abbrev-ref', 'HEAD');
      branch = named === 'HEAD' ? null : named;
    } catch {
      // Detached head, or a git too old for the flag. The commit is the part
      // that matters and we already have it.
    }
    return { commit, branch, dirty: git('status', '--porcelain') !== '', via: 'git' };
  } catch {
    return null;
  }
}

/**
 * Read `.git` by hand. Section 201's route, plus the packed ref it admitted
 * it could not follow.
 *
 * Exported only so the tests can check it agrees with `git` on a real
 * repository. A route that is never exercised is a route that does not work,
 * and this one answers exactly when the other has already failed.
 */
export function fromDotGit(): TreeInfo | null {
  try {
    const head = readFileSync('.git/HEAD', 'utf8').trim();
    if (!head.startsWith('ref: ')) {
      return { commit: head.slice(0, 7), branch: null, dirty: null, via: 'dotgit' };
    }
    const ref = head.slice(5);
    const branch = ref.replace(/^refs\/heads\//, '');
    try {
      return {
        commit: readFileSync(`.git/${ref}`, 'utf8').trim().slice(0, 7),
        branch,
        dirty: null,
        via: 'dotgit',
      };
    } catch {
      // A ref that has been packed away has no file of its own. 201's version
      // gave up here and reported `unknown commit`, which is most checkouts
      // that have been gardened at all.
      const packed = readFileSync('.git/packed-refs', 'utf8');
      for (const line of packed.split('\n')) {
        const [sha, name] = line.split(' ');
        if (name === ref && sha) {
          return { commit: sha.slice(0, 7), branch, dirty: null, via: 'dotgit' };
        }
      }
      return { commit: null, branch, dirty: null, via: 'dotgit' };
    }
  } catch {
    return null;
  }
}

/** The tree this process is running against, by whichever route answers. */
export function describeTree(): TreeInfo {
  return (
    fromGit() ?? fromDotGit() ?? { commit: null, branch: null, dirty: null, via: 'unknown' }
  );
}

/**
 * Render the stamp. Pure, so the interesting cases are testable without a
 * repository to stand in.
 *
 * `paths` are the source files whose history would invalidate the report.
 * Naming them turns the second line into a command the reader can paste,
 * which is the only part of this that would have caught the `spyprobe.txt`
 * failure.
 */
export function formatStamp(
  what: string,
  info: TreeInfo,
  when: Date,
  paths: readonly string[] = [],
): string {
  const stamped = when.toISOString().replace('T', ' ').slice(0, 16);
  const dirt = info.dirty === true ? ' + uncommitted changes' : '';
  const where = info.branch === null ? '' : ` on \`${info.branch}\``;
  const tree =
    info.commit === null
      ? 'an **unknown commit** (no git and no readable `.git`, so treat every figure below as undated)'
      : `\`${info.commit}\`${dirt}${where}`;
  const first = `*${what} — measured ${stamped} UTC at ${tree}.*`;
  if (info.commit === null) return first;
  const narrowed = paths.length > 0 ? ` -- ${paths.join(' ')}` : '';
  const second =
    `*True as of that commit and no later. Before quoting these figures, run ` +
    `\`git log ${info.commit}..HEAD${narrowed}\` and read what has changed since.*`;
  return `${first}\n\n${second}`;
}

/** The one call a probe makes. */
export function reportStamp(what: string, paths: readonly string[] = []): string {
  return formatStamp(what, describeTree(), new Date(), paths);
}
