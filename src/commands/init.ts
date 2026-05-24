import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import prompts from 'prompts';
import chalk from 'chalk';
import { logger } from '../logger.js';

const ENV_TEMPLATE = `# Xiaomi MiMo API key — get one at https://platform.xiaomimimo.com
MIMO_API_KEY=__KEY__

# API endpoint (default: official platform)
MIMO_BASE_URL=__BASE__

# Default model: mimo-v2.5-pro | mimo-v2.5 | mimo-v2-pro | mimo-v2-flash
MIMO_MODEL=__MODEL__
`;

export async function runInit(opts: { workspace: string }): Promise<void> {
  const envPath = path.join(opts.workspace, '.env');
  if (existsSync(envPath)) {
    const ans = await prompts({
      type: 'confirm',
      name: 'overwrite',
      message: '.env already exists. Overwrite?',
      initial: false,
    });
    if (!ans.overwrite) {
      logger.warn('aborted by user');
      return;
    }
  }

  const answers = await prompts(
    [
      {
        type: 'password',
        name: 'apiKey',
        message: 'MiMo API key (paste from platform.xiaomimimo.com)',
        validate: (v: string) => (v.trim().length > 8 ? true : 'looks too short'),
      },
      {
        type: 'select',
        name: 'model',
        message: 'Default model',
        choices: [
          { title: 'mimo-v2.5-pro (most capable)', value: 'mimo-v2.5-pro' },
          { title: 'mimo-v2.5 (balanced)', value: 'mimo-v2.5' },
          { title: 'mimo-v2-pro (legacy pro)', value: 'mimo-v2-pro' },
          { title: 'mimo-v2-flash (fastest)', value: 'mimo-v2-flash' },
        ],
        initial: 0,
      },
      {
        type: 'text',
        name: 'baseUrl',
        message: 'API base URL',
        initial: 'https://api.xiaomimimo.com/v1',
      },
    ],
    { onCancel: () => process.exit(1) },
  );

  const content = ENV_TEMPLATE.replace('__KEY__', answers.apiKey)
    .replace('__BASE__', answers.baseUrl)
    .replace('__MODEL__', answers.model);

  writeFileSync(envPath, content, 'utf8');

  // Ensure session dir exists
  mkdirSync(path.join(opts.workspace, '.mimo', 'sessions'), { recursive: true });

  logger.success(`wrote ${chalk.bold(envPath)}`);
  logger.info('');
  logger.info('next steps:');
  logger.info('  ' + chalk.cyan('mimo chat') + '   start an interactive session');
  logger.info('  ' + chalk.cyan('mimo plan "build a foo"') + '   draft an implementation plan');
  logger.info('  ' + chalk.cyan('mimo edit src/foo.ts "add bar"') + '   edit a file in place');
}
