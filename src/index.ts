/**
 * mimo-companion — programmatic API
 *
 * Use this when embedding the companion in another tool. For CLI usage, use
 * the `mimo` binary instead.
 *
 * @example
 * ```ts
 * import { MimoClient, loadConfig } from 'mimo-companion';
 *
 * const cfg = loadConfig();
 * const client = new MimoClient(cfg);
 * const res = await client.chat([
 *   { role: 'user', content: 'hello' },
 * ]);
 * console.log(res.choices[0].message.content);
 * ```
 */

export { MimoClient, MimoApiError } from './client.js';
export { loadConfig, readPackageVersion } from './config.js';
export { SessionLogger } from './session.js';
export { Logger, logger } from './logger.js';
export type {
  CompanionConfig,
  CompanionPlan,
  MimoChatOptions,
  MimoChatResponse,
  MimoMessage,
  MimoStreamChunk,
  MimoUsage,
  PlanStep,
  SessionRecord,
} from './types.js';
