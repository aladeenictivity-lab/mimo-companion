/**
 * mimo-companion — types
 */

export interface MimoMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_call_id?: string;
}

export interface MimoChatOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  stop?: string[];
}

export interface MimoUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface MimoChatResponse {
  id: string;
  model: string;
  created: number;
  choices: Array<{
    index: number;
    message: MimoMessage;
    finish_reason: string;
  }>;
  usage: MimoUsage;
}

export interface MimoStreamChunk {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<MimoMessage>;
    finish_reason: string | null;
  }>;
}

export interface CompanionConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  workspace: string;
  sessionDir: string;
}

export interface SessionRecord {
  id: string;
  startedAt: string;
  command: string;
  workspace: string;
  model: string;
  messages: MimoMessage[];
  usage: MimoUsage;
  endedAt?: string;
}

export interface PlanStep {
  index: number;
  title: string;
  rationale: string;
  files: string[];
  done: boolean;
}

export interface CompanionPlan {
  goal: string;
  steps: PlanStep[];
  createdAt: string;
}
