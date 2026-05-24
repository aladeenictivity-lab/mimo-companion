import chalk from 'chalk';
import ora from 'ora';
import { spawnSync } from 'node:child_process';
import { MimoClient } from '../client.js';
import { SessionLogger } from '../session.js';
import { logger } from '../logger.js';
import { PR_SYSTEM } from '../prompts.js';
import { currentBranch, defaultBranch, isGitRepo } from '../git.js';
import type { CompanionConfig, MimoMessage } from '../types.js';

const MAX_DIFF_BYTES = 96 * 1024;

/**
 * Generate a PR title + body from the current branch's diff vs origin/HEAD.
 * Does NOT push or open the PR (we leave that to gh / glab) — just prints
 * a body the user can paste, and writes it to .mimo/pr.md.
 */
export async function runPr(cfg: CompanionConfig): Promise<void> {
  if (!isGitRepo(cfg.workspace)) {
    throw new Error(`not a git repository: ${cfg.workspace}`);
  }

  const branch = currentBranch(cfg.workspace);
  const base = defaultBranch(cfg.workspace);

  if (branch === base) {
    logger.warn(`already on ${base}; checkout a feature branch first`);
    return;
  }

  // Use git merge-base so we describe the *new* commits only
  const mergeBase = spawnSync('git', ['merge-base', `origin/${base}`, 'HEAD'], {
    cwd: cfg.workspace,
    encoding: 'utf8',
  });
  const baseRef =
    mergeBase.status === 0 && mergeBase.stdout.trim()
      ? mergeBase.stdout.trim()
      : `origin/${base}`;

  const diffRes = spawnSync('git', ['diff', `${baseRef}...HEAD`], {
    cwd: cfg.workspace,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (diffRes.status !== 0) {
    throw new Error(`git diff failed: ${diffRes.stderr}`);
  }

  let patch = diffRes.stdout;
  if (!patch.trim()) {
    logger.warn(`no commits between ${baseRef} and HEAD`);
    return;
  }
  if (patch.length > MAX_DIFF_BYTES) {
    logger.warn(`diff is ${patch.length} bytes; truncating to ${MAX_DIFF_BYTES}`);
    patch = patch.slice(0, MAX_DIFF_BYTES) + '\n…[truncated]';
  }

  const log = spawnSync('git', ['log', '--oneline', `${baseRef}..HEAD`], {
    cwd: cfg.workspace,
    encoding: 'utf8',
  }).stdout;

  const session = new SessionLogger({
    sessionDir: cfg.sessionDir,
    workspace: cfg.workspace,
    command: 'pr',
    model: cfg.model,
  });
  const client = new MimoClient(cfg);

  const messages: MimoMessage[] = [
    { role: 'system', content: PR_SYSTEM },
    {
      role: 'user',
      content: `Branch: ${branch}\nBase: ${base}\n\nCommit log:\n${log}\n\nDiff:\n${patch}`,
    },
  ];
  for (const m of messages) session.push(m);

  const spinner = ora({ text: 'drafting PR…', color: 'cyan' }).start();

  let raw: string;
  try {
    const res = await client.chat(messages, { temperature: 0.3 });
    raw = (res.choices?.[0]?.message?.content ?? '').trim();
    session.addUsage(res.usage);
    session.push({ role: 'assistant', content: raw });
    spinner.succeed(`drafted (${res.usage?.total_tokens ?? '?'} tokens)`);
  } catch (err) {
    spinner.fail(`api error: ${(err as Error).message}`);
    session.end();
    throw err;
  }

  logger.info('');
  logger.info(chalk.gray('──── PR draft ────'));
  logger.info(raw);
  logger.info(chalk.gray('──── end draft ────'));
  logger.info('');

  // Save to .mimo/pr.md so user can review/edit before opening PR
  const prPath = `${cfg.workspace}/.mimo/pr.md`;
  spawnSync('mkdir', ['-p', `${cfg.workspace}/.mimo`]);
  const fs = await import('node:fs');
  fs.writeFileSync(prPath, raw, 'utf8');

  logger.success(`saved draft → ${prPath}`);
  logger.info(chalk.gray('next step:  gh pr create -F .mimo/pr.md'));
  session.end();
}
