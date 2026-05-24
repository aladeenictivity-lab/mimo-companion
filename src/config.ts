import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import type { CompanionConfig } from './types.js';

const DEFAULT_BASE_URL = 'https://api.xiaomimimo.com/v1';
const DEFAULT_MODEL = 'mimo-v2.5-pro';

/**
 * Load configuration from (in priority order):
 *  1. process.env (already set by caller)
 *  2. ./.env in current workspace
 *  3. ~/.mimo/config.env
 *
 * Throws when MIMO_API_KEY is missing.
 */
export function loadConfig(opts: { workspace?: string } = {}): CompanionConfig {
  const workspace = path.resolve(opts.workspace ?? process.env.MIMO_WORKSPACE ?? process.cwd());

  // Try local .env first, then ~/.mimo/config.env (no override of process.env if already set)
  const localEnv = path.join(workspace, '.env');
  if (existsSync(localEnv)) loadEnv({ path: localEnv });

  const globalEnv = path.join(homedir(), '.mimo', 'config.env');
  if (existsSync(globalEnv)) loadEnv({ path: globalEnv });

  const apiKey = process.env.MIMO_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'MIMO_API_KEY is not set.\n' +
      '  → Get one at https://platform.xiaomimimo.com\n' +
      '  → Set it via:\n' +
      '      mimo init                # interactive setup\n' +
      '      export MIMO_API_KEY=...   # one-shot for current shell\n' +
      '      .env                      # workspace-local'
    );
  }

  const baseUrl = (process.env.MIMO_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const model = process.env.MIMO_MODEL ?? DEFAULT_MODEL;

  // Session directory under workspace (per-project history)
  const sessionDir = path.join(workspace, '.mimo', 'sessions');
  mkdirSync(sessionDir, { recursive: true });

  return { apiKey, baseUrl, model, workspace, sessionDir };
}

/**
 * Read package version from package.json without bundling.
 */
export function readPackageVersion(): string {
  try {
    const url = new URL('../package.json', import.meta.url);
    const pkg = JSON.parse(readFileSync(url, 'utf8'));
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}
