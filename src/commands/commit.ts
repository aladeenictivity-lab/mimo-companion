import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import { spawnSync } from 'node:child_process';
import { MimoClient } from '../client.js';
import { SessionLogger } from '../session.js';
import { logger } from '../logger.js';
import { COMMIT_SYSTEM } from '../prompts.js';
import { diff, isGitRepo, statusShort } from '../git.js';
import type { CompanionConfig, MimoMessage } from '../types.js';

const MAX_DIFF_BYTES = 64 * 1024; // 64 KB cap to keep prompts cheap

export async function runCommit(cfg: CompanionConfig, opts: { yes?: boolean } = {}): Promise<void> {
  if (!isGitRepo(cfg.workspace)) {
    throw new Error(`not a git repository: ${cfg.workspace}`);
  }

  const status = statusShort(cfg.workspace).trim();
  if (!status) {
    logger.warn('working tree is clean — nothing to commit');
    return;
  }

  let patch = diff(cfg.workspace, { staged: true });
  if (!patch.trim()) {
    logger.warn('no staged changes — run `git add` first or use --all');
    return;
  }

  if (patch.length > MAX_DIFF_BYTES) {
    logger.warn(`diff is ${patch.length} bytes; truncating to ${MAX_DIFF_BYTES}`);
    patch = patch.slice(0, MAX_DIFF_BYTES) + '\n…[truncated]';
  }

  const session = new SessionLogger({
    sessionDir: cfg.sessionDir,
    workspace: cfg.workspace,
    command: 'commit',
    model: cfg.model,
  });
  const client = new MimoClient(cfg);

  const messages: MimoMessage[] = [
    { role: 'system', content: COMMIT_SYSTEM },
    { role: 'user', content: `Status:\n${status}\n\nDiff:\n${patch}` },
  ];
  for (const m of messages) session.push(m);

  const spinner = ora({ text: 'drafting commit message…', color: 'cyan' }).start();

  let message: string;
  try {
    const res = await client.chat(messages, { temperature: 0.3 });
    message = (res.choices?.[0]?.message?.content ?? '').trim();
    session.addUsage(res.usage);
    session.push({ role: 'assistant', content: message });
    spinner.succeed(`drafted (${res.usage?.total_tokens ?? '?'} tokens)`);
  } catch (err) {
    spinner.fail(`api error: ${(err as Error).message}`);
    session.end();
    throw err;
  }

  // Strip code fences if any
  message = message.replace(/^```\w*\n?/, '').replace(/\n?```\s*$/, '').trim();

  if (!message) {
    logger.error('model returned an empty commit message');
    session.end();
    return;
  }

  logger.info('');
  logger.info(chalk.gray('────────────────────────────────'));
  logger.info(message);
  logger.info(chalk.gray('────────────────────────────────'));
  logger.info('');

  if (!opts.yes) {
    const ans = await prompts({
      type: 'confirm',
      name: 'apply',
      message: 'create commit?',
      initial: true,
    });
    if (!ans.apply) {
      logger.warn('aborted');
      session.end();
      return;
    }
  }

  const r = spawnSync('git', ['commit', '-m', message], {
    cwd: cfg.workspace,
    stdio: 'inherit',
  });
  if (r.status !== 0) {
    logger.error(`git commit failed (exit ${r.status})`);
  }
  session.end();
}
