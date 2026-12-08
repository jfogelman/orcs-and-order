import { execFileSync } from 'node:child_process';

/**
 * What a report has to say about itself before anybody quotes it.
 *
 * Section 199 quoted a rate off a report in `tools/out/` that had been written
 * twelve commits earlier, and it was seven times wrong. Nine of those reports
 * still carry no commit and no date, so the only way to tell how old one is,
 * is to check the file's own mtime against the sources it measured -- which
 * nobody does, because the number is sitting right there looking current.
 *
 * So every report this writes says which tree produced it. Cheap enough to
 * run once per report; failures are swallowed, because a probe that has just
 * spent forty minutes measuring must not die on `git` being unavailable.
 */
export function reportStamp(what: string): string {
  const git = (...args: string[]): string => {
    try {
      return execFileSync('git', args, { encoding: 'utf8' }).trim();
    } catch {
      return '';
    }
  };
  const commit = git('rev-parse', '--short', 'HEAD');
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  const dirty = git('status', '--porcelain') !== '';
  const when = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const tree = commit
    ? `${commit}${dirty ? ' + uncommitted changes' : ''} on \`${branch}\``
    : 'unknown tree (git unavailable)';
  return `*${what}, measured ${when} UTC against ${tree}.*`;
}
