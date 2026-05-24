import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import { MimoClient } from '../client.js';
import { SessionLogger } from '../session.js';
import { logger } from '../logger.js';
import { EDIT_SYSTEM } from '../prompts.js';
import { readFileSafe, writeFileSafe, renderDiff } from '../fileops.js';
import type { CompanionConfig, MimoMessage } from '../types.js';

export async function runEdit(
  cfg: CompanionConfig,
  filePath: string,
  instruction: string,
  opts: { yes?: boolean } = {},
): Promise<void> {
  if (!filePath) throw new Error('file path is required');
  if (!instruction) throw new Error('instruction is required');

  const original = readFileSafe(cfg.workspace, filePath);

  const session = new SessionLogger({
    sessionDir: cfg.sessionDir,
    workspace: cfg.workspace,
    command: 'edit',
    model: cfg.model,
  });
  const client = new MimoClient(cfg);

  const messages: MimoMessage[] = [
    { role: 'system', content: EDIT_SYSTEM },
    {
      role: 'user',
      content: `File: ${filePath}\nInstruction: ${instruction}\n\nCurrent contents:\n\`\`\`\n${original}\n\`\`\``,
    },
  ];
  for (const m of messages) session.push(m);

  const spinner = ora({ text: `editing ${filePath}…`, color: 'cyan' }).start();

  let updated: string;
  try {
    const res = await client.chat(messages, { temperature: 0.2 });
    updated = res.choices?.[0]?.message?.content ?? '';
    session.addUsage(res.usage);
    session.push({ role: 'assistant', content: updated });
    spinner.succeed(`response received (${res.usage?.total_tokens ?? '?'} tokens)`);
  } catch (err) {
    spinner.fail(`api error: ${(err as Error).message}`);
    session.end();
    throw err;
  }

  // Strip code fences if the model wrapped its output
  updated = updated.replace(/^```[\w-]*\n?/, '').replace(/\n?```\s*$/, '');

  if (updated === original) {
    logger.warn('no changes proposed');
    session.end();
    return;
  }

  // Show diff
  logger.info('');
  logger.info(renderDiff(filePath, original, updated));
  logger.info('');

  if (!opts.yes) {
    const ans = await prompts({
      type: 'confirm',
      name: 'apply',
      message: `apply changes to ${chalk.bold(filePath)}?`,
      initial: false,
    });
    if (!ans.apply) {
      logger.warn('aborted');
      session.end();
      return;
    }
  }

  writeFileSafe(cfg.workspace, filePath, updated);
  logger.success(`wrote ${filePath}`);
  session.end();
}
