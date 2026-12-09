/**
 * Just enough of Node's standard library for the tools that write files.
 *
 * `@types/node` would pull a whole platform's typings into a project whose
 * `lib` is deliberately DOM-only, to type a handful of functions used in a
 * handful of places. These are those functions.
 *
 * `process` is not here on purpose: the probes that read `process.env` each
 * declare the one property they use, which keeps a `declare const process` out
 * of every file in `src`.
 */

declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  export function writeFileSync(path: string, data: string, encoding: string): void;
  /** Section 201: so a probe report can stamp the commit it describes. */
  export function readFileSync(path: string, encoding: string): string;
}

declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function dirname(path: string): string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}

declare module 'node:child_process' {
  /**
   * Sections 201 and 204: the first of the two routes `tools/stamp.ts` tries
   * for the commit a report describes. 201 avoided this module because it had
   * no types here, which is what these three lines are.
   */
  export function execFileSync(
    file: string,
    args?: readonly string[],
    options?: { encoding?: string; cwd?: string },
  ): string;
}
