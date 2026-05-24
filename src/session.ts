import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { MimoMessage, MimoUsage, SessionRecord } from './types.js';

/**
 * SessionLogger — durable, append-only JSON record of each conversation.
 *
 * One file per session at: <workspace>/.mimo/sessions/<id>.json
 * Use case for the MiMo pitch:
 *   - Audit log of every prompt/response pair (eligibility evidence)
 *   - Reproducible debugging when an edit went wrong
 *   - Future telemetry export (token spend per project)
 */
export class SessionLogger {
  private record: SessionRecord;
  private readonly filePath: string;

  constructor(opts: {
    sessionDir: string;
    workspace: string;
    command: string;
    model: string;
    id?: string;
  }) {
    mkdirSync(opts.sessionDir, { recursive: true });
    const id = opts.id ?? `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    this.filePath = path.join(opts.sessionDir, `${id}.json`);
    this.record = {
      id,
      startedAt: new Date().toISOString(),
      command: opts.command,
      workspace: opts.workspace,
      model: opts.model,
      messages: [],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
    this.flush();
  }

  get id(): string {
    return this.record.id;
  }

  get path(): string {
    return this.filePath;
  }

  push(message: MimoMessage): void {
    this.record.messages.push(message);
    this.flush();
  }

  addUsage(u?: MimoUsage): void {
    if (!u) return;
    this.record.usage.prompt_tokens += u.prompt_tokens ?? 0;
    this.record.usage.completion_tokens += u.completion_tokens ?? 0;
    this.record.usage.total_tokens += u.total_tokens ?? 0;
    this.flush();
  }

  end(): void {
    this.record.endedAt = new Date().toISOString();
    this.flush();
  }

  static load(filePath: string): SessionRecord {
    const raw = readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as SessionRecord;
  }

  private flush(): void {
    writeFileSync(this.filePath, JSON.stringify(this.record, null, 2), 'utf8');
  }
}
