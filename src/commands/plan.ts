import { writeFileSync } from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import ora from 'ora';
import { MimoClient } from '../client.js';
import { SessionLogger } from '../session.js';
import { logger } from '../logger.js';
import { PLAN_SYSTEM } from '../prompts.js';
import type { CompanionConfig, CompanionPlan, MimoMessage } from '../types.js';

export async function runPlan(cfg: CompanionConfig, goal: string): Promise<void> {
  if (!goal || goal.trim().length === 0) {
    throw new Error('plan goal is required: mimo plan "your goal here"');
  }

  const session = new SessionLogger({
    sessionDir: cfg.sessionDir,
    workspace: cfg.workspace,
    command: 'plan',
    model: cfg.model,
  });
  const client = new MimoClient(cfg);

  const messages: MimoMessage[] = [
    { role: 'system', content: PLAN_SYSTEM },
    { role: 'user', content: `Goal: ${goal}\nWorkspace: ${cfg.workspace}` },
  ];
  for (const m of messages) session.push(m);

  const spinner = ora({ text: `planning with ${cfg.model}…`, color: 'cyan' }).start();

  let raw: string;
  try {
    const res = await client.chat(messages);
    raw = res.choices?.[0]?.message?.content ?? '';
    session.addUsage(res.usage);
    session.push({ role: 'assistant', content: raw });
    spinner.succeed(`plan ready (${res.usage?.total_tokens ?? '?'} tokens)`);
  } catch (err) {
    spinner.fail(`api error: ${(err as Error).message}`);
    session.end();
    throw err;
  }

  // Strip markdown fences if the model added them anyway
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();

  let plan: CompanionPlan;
  try {
    const parsed = JSON.parse(cleaned);
    plan = {
      goal: parsed.goal ?? goal,
      steps: (parsed.steps ?? []).map((s: { index?: number; title?: string; rationale?: string; files?: string[] }, i: number) => ({
        index: s.index ?? i + 1,
        title: s.title ?? `step ${i + 1}`,
        rationale: s.rationale ?? '',
        files: s.files ?? [],
        done: false,
      })),
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    logger.error(`model returned invalid JSON. raw response saved to session log: ${session.path}`);
    throw err;
  }

  const planPath = path.join(cfg.workspace, '.mimo', 'plan.json');
  writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');

  // Render
  logger.info('');
  logger.info(chalk.bold('Goal: ') + plan.goal);
  logger.info('');
  for (const step of plan.steps) {
    logger.info(chalk.cyan(`${step.index}. ${step.title}`));
    if (step.rationale) logger.info(chalk.gray(`   ${step.rationale}`));
    if (step.files.length > 0) {
      logger.info(chalk.gray(`   files: ${step.files.join(', ')}`));
    }
    logger.info('');
  }
  logger.info(chalk.gray(`saved → ${planPath}`));
  session.end();
}
