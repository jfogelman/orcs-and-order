/**
 * Where a probe's report goes, so that a cheap run cannot land on an
 * expensive one.
 *
 * **The accident this prevents, which has now happened three times.** A probe
 * writes one canonical report at its default size. You run it small to check
 * an edit -- `PROBE_PER_BASE=1`, three games, a minute -- and it writes to the
 * same filename, destroying the eighteen-game measurement that two or three
 * sections of `DESIGN_QUEUE.md` are citing. The file still looks like a
 * report. Nothing fails. The only way to notice is to read it.
 *
 * It happened to `spyprobe.txt` at section 201 (a three-game smoke over the
 * 24-game run that sections 199 and 201 both quoted), and it happened again to
 * `agents.md` an hour after that guard was written, because the guard was
 * written into one probe instead of into one place. This is that one place.
 *
 * ### What this does and does not protect
 *
 * A guard is only worth anything where a *cheap run is possible* and the
 * *filename is fixed*. Both halves matter:
 *
 * - Probes whose size is hard-coded (`seedSet(which, bases, 4)`) cannot be run
 *   cheap through the environment at all, so they need nothing. Adding a guard
 *   there would be dead code pretending to be a safeguard.
 * - Probes that write a timestamped name -- the sweep itself, `composition`,
 *   `founding`, `garrison`, `growth` -- cannot collide with their own past
 *   runs by construction. They need nothing either.
 *
 * What is left is the dangerous shape: a size that an environment variable can
 * change, and one filename it always writes.
 */

/**
 * The filename to write, given the size this run actually used.
 *
 * At the canonical size the name is unchanged. At any other size the run is a
 * smoke, and says so in the filename rather than in a comment nobody reads:
 * `agents.md` stays `agents.md`, but eighteen games becoming three makes it
 * `agents-smoke-3.md`.
 *
 * `name` carries its extension, so `.md` and `.txt` probes can share this. The
 * suffix goes before the extension, where a reader expects it and where a
 * glob for `*.md` still finds it.
 */
export function reportName(name: string, size: number, canonical: number): string {
  if (size === canonical && Number.isFinite(size)) return name;
  // A size that is not a number is the most dangerous case, not the safest:
  // `Number(process.env.PROBE_PER_BASE)` is `NaN` for a typo, `NaN === 6` is
  // false, and the run goes ahead at whatever `seedSet` makes of it. It must
  // not be allowed to land on the canonical file, so it is named and not
  // silently treated as a full run.
  const tag = Number.isFinite(size) ? String(size) : 'unknown';
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return `${name}-smoke-${tag}`;
  return `${name.slice(0, dot)}-smoke-${tag}${name.slice(dot)}`;
}
