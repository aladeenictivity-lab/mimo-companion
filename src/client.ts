import type {
  MimoChatOptions,
  MimoChatResponse,
  MimoMessage,
  MimoStreamChunk,
  MimoUsage,
} from './types.js';

export class MimoApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: string,
  ) {
    super(message);
    this.name = 'MimoApiError';
  }
}

interface ClientOptions {
  apiKey: string;
  baseUrl: string;
  model: string;
  fetchImpl?: typeof fetch;
}

/**
 * Minimal MiMo Open Platform client.
 * Compatible with OpenAI-style chat completions:
 *   POST {baseUrl}/chat/completions
 *
 * Refs:
 *   - https://platform.xiaomimimo.com/#/docs/welcome
 *   - https://mimo.xiaomi.com/
 */
export class MimoClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: ClientOptions) {
    if (!opts.apiKey) throw new Error('MimoClient: apiKey is required');
    this.apiKey = opts.apiKey;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.defaultModel = opts.model;
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    if (!this.fetchImpl) {
      throw new Error('mimo-companion requires a global fetch (Node >=18 or polyfill)');
    }
  }

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.apiKey}`,
      'User-Agent': 'mimo-companion/0.1.0',
    };
  }

  /**
   * Non-streaming chat completion.
   */
  async chat(messages: MimoMessage[], opts: MimoChatOptions = {}): Promise<MimoChatResponse> {
    const body = {
      model: opts.model ?? this.defaultModel,
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.max_tokens,
      stop: opts.stop,
      stream: false,
    };

    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new MimoApiError(
        `MiMo API ${res.status} ${res.statusText}: ${text.slice(0, 400)}`,
        res.status,
        text,
      );
    }

    return (await res.json()) as MimoChatResponse;
  }

  /**
   * Streaming chat completion. Yields delta chunks as they arrive.
   * Caller is responsible for accumulating content if needed.
   */
  async *chatStream(
    messages: MimoMessage[],
    opts: MimoChatOptions = {},
  ): AsyncGenerator<MimoStreamChunk, MimoUsage | undefined, void> {
    const body = {
      model: opts.model ?? this.defaultModel,
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.max_tokens,
      stop: opts.stop,
      stream: true,
    };

    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { ...this.headers(), Accept: 'text/event-stream' },
      body: JSON.stringify(body),
    });

    if (!res.ok || !res.body) {
      const text = res.body ? await res.text().catch(() => '') : '';
      throw new MimoApiError(
        `MiMo API ${res.status} ${res.statusText}: ${text.slice(0, 400)}`,
        res.status,
        text,
      );
    }

    let usage: MimoUsage | undefined;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let nlIdx;
      while ((nlIdx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nlIdx).trim();
        buffer = buffer.slice(nlIdx + 1);
        if (!line || line.startsWith(':')) continue;
        if (!line.startsWith('data:')) continue;

        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return usage;

        try {
          const parsed = JSON.parse(payload);
          if (parsed.usage) usage = parsed.usage as MimoUsage;
          if (parsed.choices) yield parsed as MimoStreamChunk;
        } catch {
          // skip malformed event
        }
      }
    }
    return usage;
  }
}
