import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { createPatch } from 'diff';
import chalk from 'chalk';

const MAX_FILE_BYTES = 256 * 1024; // 256 KB

export class FileTooLargeError extends Error {
  constructor(public readonly file: string, public readonly bytes: number) {
    super(`refusing to read ${file} (${bytes} bytes > ${MAX_FILE_BYTES})`);
    this.name = 'FileTooLargeError';
  }
}

export function resolveSafe(workspace: string, filePath: string): string {
  const abs = path.resolve(workspace, filePath);
  if (!abs.startsWith(path.resolve(workspace))) {
    throw new Error(`refusing to access path outside workspace: ${filePath}`);
  }
  return abs;
}

export function readFileSafe(workspace: string, filePath: string): string {
  const abs = resolveSafe(workspace, filePath);
  if (!existsSync(abs)) {
    throw new Error(`file does not exist: ${filePath}`);
  }
  const size = statSync(abs).size;
  if (size > MAX_FILE_BYTES) {
    throw new FileTooLargeError(filePath, size);
  }
  return readFileSync(abs, 'utf8');
}

export function writeFileSafe(workspace: string, filePath: string, content: string): void {
  const abs = resolveSafe(workspace, filePath);
  writeFileSync(abs, content, 'utf8');
}

/**
 * Render a colorized unified diff for terminal display.
 */
export function renderDiff(filePath: string, oldText: string, newText: string): string {
  const patch = createPatch(filePath, oldText, newText, '', '', { context: 3 });
  return patch
    .split('\n')
    .map((line) => {
      if (line.startsWith('+++') || line.startsWith('---')) return chalk.bold(line);
      if (line.startsWith('@@')) return chalk.cyan(line);
      if (line.startsWith('+')) return chalk.green(line);
      if (line.startsWith('-')) return chalk.red(line);
      return line;
    })
    .join('\n');
}
