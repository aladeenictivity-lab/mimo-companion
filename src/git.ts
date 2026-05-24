import { spawnSync } from 'node:child_process';

/**
 * Thin shell wrapper for git ops the companion needs.
 * Throws GitError on non-zero exit so callers can surface the real reason.
 */

export class GitError extends Error {
  constructor(message: string, public readonly stderr: string, public readonly code: number) {
    super(message);
    this.name = 'GitError';
  }
}

function run(args: string[], cwd: string): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new GitError(
      `git ${args.join(' ')} failed (exit ${result.status})`,
      result.stderr ?? '',
      result.status ?? -1,
    );
  }
  return result.stdout;
}

export function isGitRepo(cwd: string): boolean {
  const r = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd, encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() === 'true';
}

/**
 * Returns the staged diff. If nothing is staged, falls back to the working-tree diff.
 */
export function diff(cwd: string, opts: { staged?: boolean } = {}): string {
  const stagedFirst = opts.staged ?? true;
  if (stagedFirst) {
    const out = run(['diff', '--cached'], cwd);
    if (out.trim().length > 0) return out;
  }
  return run(['diff'], cwd);
}

export function statusShort(cwd: string): string {
  return run(['status', '--short'], cwd);
}

export function currentBranch(cwd: string): string {
  return run(['rev-parse', '--abbrev-ref', 'HEAD'], cwd).trim();
}

export function defaultBranch(cwd: string): string {
  // Best-effort: try origin/HEAD, else fall back to "main".
  try {
    const ref = run(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], cwd).trim();
    return ref.replace(/^origin\//, '');
  } catch {
    return 'main';
  }
}

export function commit(cwd: string, message: string): string {
  return run(['commit', '-m', message], cwd);
}

export function add(cwd: string, paths: string[]): string {
  return run(['add', ...paths], cwd);
}
