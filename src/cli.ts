#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import { loadConfig, readPackageVersion } from './config.js';
import { logger } from './logger.js';
import { runChat } from './commands/chat.js';
import { runInit } from './commands/init.js';
import { runPlan } from './commands/plan.js';
import { runEdit } from './commands/edit.js';
import { runCommit } from './commands/commit.js';
import { runPr } from './commands/pr.js';

const program = new Command();

program
  .name('mimo')
  .description('Terminal-native AI coding companion powered by Xiaomi MiMo')
  .version(readPackageVersion(), '-v, --version')
  .option('--workspace <dir>', 'workspace root (default: cwd)')
  .option('--model <name>', 'override model (e.g. mimo-v2.5-pro)')
  .option('--verbose', 'verbose logging');

program
  .command('init')
  .description('interactive setup — writes .env and creates .mimo/')
  .action(async () => {
    const ws = program.opts().workspace ?? process.cwd();
    await runInit({ workspace: ws });
  });

program
  .command('chat [prompt...]')
  .description('start an interactive chat session')
  .action(async (promptParts: string[]) => {
    const cfg = loadCfgFromGlobals();
    await runChat(cfg, { firstPrompt: promptParts.length ? promptParts.join(' ') : undefined });
  });

program
  .command('plan <goal...>')
  .description('produce a numbered implementation plan and save to .mimo/plan.json')
  .action(async (goalParts: string[]) => {
    const cfg = loadCfgFromGlobals();
    await runPlan(cfg, goalParts.join(' '));
  });

program
  .command('edit <file> <instruction...>')
  .description('rewrite a file according to an instruction; preview diff before applying')
  .option('-y, --yes', 'apply without confirmation')
  .action(async (file: string, instrParts: string[], opts: { yes?: boolean }) => {
    const cfg = loadCfgFromGlobals();
    await runEdit(cfg, file, instrParts.join(' '), { yes: opts.yes });
  });

program
  .command('commit')
  .description('draft a Conventional Commit message from staged changes')
  .option('-y, --yes', 'commit without confirmation')
  .action(async (opts: { yes?: boolean }) => {
    const cfg = loadCfgFromGlobals();
    await runCommit(cfg, { yes: opts.yes });
  });

program
  .command('pr')
  .description('draft a PR title + body for the current branch (writes .mimo/pr.md)')
  .action(async () => {
    const cfg = loadCfgFromGlobals();
    await runPr(cfg);
  });

function loadCfgFromGlobals() {
  const opts = program.opts();
  if (opts.verbose) logger.level = 'verbose';
  if (opts.model) process.env.MIMO_MODEL = opts.model;
  try {
    return loadConfig({ workspace: opts.workspace });
  } catch (err) {
    logger.error((err as Error).message);
    process.exit(1);
  }
}

// Friendly handler so we don't dump a stack trace at users
function exitWithError(err: unknown): never {
  const e = err as Error;
  logger.error(e.message ?? String(e));
  if (program.opts().verbose && e.stack) console.error(chalk.gray(e.stack));
  process.exit(1);
}

program.parseAsync(process.argv).catch(exitWithError);
