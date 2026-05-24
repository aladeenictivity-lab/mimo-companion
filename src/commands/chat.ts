import readline from 'node:readline';
import chalk from 'chalk';
import { MimoClient } from '../client.js';
import { SessionLogger } from '../session.js';
import { logger } from '../logger.js';
import { CHAT_SYSTEM } from '../prompts.js';
import type { CompanionConfig, MimoMessage } from '../types.js';

export async function runChat(cfg: CompanionConfig, opts: { firstPrompt?: string } = {}): Promise<void> {
  const session = new SessionLogger({
    sessionDir: cfg.sessionDir,
    workspace: cfg.workspace,
    command: 'chat',
    model: cfg.model,
  });
  const client = new MimoClient(cfg);
  const messages: MimoMessage[] = [{ role: 'system', content: CHAT_SYSTEM }];
  session.push(messages[0]);

  logger.banner(cfg.model, session.id);
  logger.info(chalk.gray(`type ${chalk.bold('/exit')} to quit, ${chalk.bold('/clear')} to reset history`));
  logger.info('');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  const ask = (q: string): Promise<string> =>
    new Promise((resolve) => rl.question(q, (line) => resolve(line)));

  // Optional first prompt from CLI args (e.g. `mimo chat "explain x"`)
  if (opts.firstPrompt) {
    await turn(opts.firstPrompt, messages, client, session);
  }

  for (;;) {
    const input = (await ask(chalk.cyan('you › '))).trim();
    if (!input) continue;
    if (input === '/exit' || input === '/quit') break;
    if (input === '/clear') {
      messages.length = 1; // keep system prompt only
      logger.info(chalk.gray('history cleared'));
      continue;
    }
    await turn(input, messages, client, session);
  }

  rl.close();
  session.end();
  logger.info(chalk.gray(`session saved → ${session.path}`));
}

async function turn(
  input: string,
  messages: MimoMessage[],
  client: MimoClient,
  session: SessionLogger,
): Promise<void> {
  const userMsg: MimoMessage = { role: 'user', content: input };
  messages.push(userMsg);
  session.push(userMsg);

  process.stdout.write(chalk.green('mimo › '));

  let assistantContent = '';
  try {
    for await (const chunk of client.chatStream(messages)) {
      // chatStream's return value (final usage) is captured separately by the
      // generator's return — not via the iterator protocol's `value`. We rely
      // on usage being attached to the last chunk by some providers; if not,
      // SessionLogger.addUsage(undefined) is a safe no-op.
      const delta = chunk.choices?.[0]?.delta?.content;
      if (delta) {
        process.stdout.write(delta);
        assistantContent += delta;
      }
    }
  } catch (err) {
    process.stdout.write('\n');
    logger.error(`api error: ${(err as Error).message}`);
    messages.pop(); // rollback user message so retry works cleanly
    return;
  }

  process.stdout.write('\n\n');
  const assistantMsg: MimoMessage = { role: 'assistant', content: assistantContent };
  messages.push(assistantMsg);
  session.push(assistantMsg);
}
