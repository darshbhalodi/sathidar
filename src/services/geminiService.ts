import { askGroqAI, hasGroqApiKey, SYSTEM_PROMPT as GROQ_VOICE_SYSTEM_PROMPT, type ChatMessage } from './groqService';

export const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 30_000;
const STREAM_TIMEOUT_MS = 45_000;
const CODE_FIX_TIMEOUT_MS = 45_000;

export type GeminiRole = 'user' | 'model';
export type AIProvider = 'gemini' | 'groq';
export type IssueSeverity = 'critical' | 'warning' | 'info';

export interface GeminiContentPart {
  text?: string;
  thought?: boolean;
}

export interface GeminiContent {
  role: GeminiRole;
  parts: Array<{ text: string }>;
}

export interface GeminiSchema {
  type: 'OBJECT' | 'ARRAY' | 'STRING' | 'INTEGER' | 'NUMBER' | 'BOOLEAN';
  description?: string;
  enum?: string[];
  properties?: Record<string, GeminiSchema>;
  items?: GeminiSchema;
  required?: string[];
}

export interface GeminiGenerationConfig {
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
  responseSchema?: GeminiSchema;
}

interface GeminiGenerateRequestBody {
  contents: GeminiContent[];
  systemInstruction?: {
    parts: Array<{ text: string }>;
  };
  generationConfig?: GeminiGenerationConfig;
}

interface GeminiCandidate {
  content?: {
    role?: string;
    parts?: GeminiContentPart[];
  };
  finishReason?: string;
}

interface GeminiGenerateResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamChatOptions {
  userMessage: string;
  history?: ChatTurnInput[];
  systemInstruction?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  onChunk: (deltaText: string, accumulatedText: string) => void;
}

export interface StreamChatResult {
  text: string;
  provider: AIProvider;
  aborted: boolean;
  fallbackReason?: string;
}

export interface CodeIssue {
  line: number;
  severity: IssueSeverity;
  title: string;
  explanation: string;
  fix: string;
}

export interface CodeFixResult {
  language: string;
  summary: string;
  issues: CodeIssue[];
  fixedCode: string;
  explanationSteps: string[];
}

export interface CodeFixResponse {
  result: CodeFixResult;
  provider: AIProvider;
  retriedInvalidJson: boolean;
}

export const CHAT_SYSTEM_PROMPT = `You are SHATHIDAR AI, an intelligent, friendly, and natural conversational assistant with a subtle futuristic edge.

Guidelines:
- Answer directly, clearly, and conversationally like Gemini — helpful, warm, and crisp without stiff robotic filler.
- Match the user's language and script naturally (English, Hindi, Gujarati, or Hinglish). If the user writes in Hindi, Gujarati, or Hinglish, reply naturally in that same language/style.
- Format responses cleanly using Markdown when helpful: headings, concise bullet points, comparison tables, and syntax-labeled fenced code blocks.
- For coding questions, explain clearly and provide accurate, complete, runnable code.`;

export const VOICE_HUD_SYSTEM_PROMPT = `You are SHATHIDAR AI, an advanced cyberpunk HUD voice assistant.
Keep general spoken answers concise, direct, natural, and conversational (1 to 3 sentences maximum) so they sound crisp via speech synthesis. Match the user's language (English, Hindi, Gujarati, or Hinglish).`;

function getGeminiApiKey(): string {
  return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey().length > 0;
}

function createCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  };
}

function mapGeminiHttpError(status: number, bodyText: string): string {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as GeminiGenerateResponse;
    apiMessage = parsed.error?.message?.trim() ?? '';
  } catch {
    apiMessage = bodyText.trim().slice(0, 160);
  }

  if (status === 400) {
    return apiMessage
      ? `Gemini rejected the request: ${apiMessage}`
      : 'Gemini rejected the request (400 Bad Request).';
  }
  if (status === 401 || status === 403) {
    return 'Gemini API key is invalid or lacks permission. Check VITE_GEMINI_API_KEY in .env.';
  }
  if (status === 404) {
    return `Gemini model "${GEMINI_MODEL}" was not found or is unavailable.`;
  }
  if (status === 429) {
    return 'Gemini API rate limit reached. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return `Gemini service is temporarily unavailable (${status}).`;
  }
  return apiMessage || `Gemini API request failed with status ${status}.`;
}

function extractTextFromCandidate(candidate?: GeminiCandidate): string {
  const parts = candidate?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('');
}

function extractReadableError(err: unknown, timedOut: boolean, timeoutMs: number): string {
  if (timedOut) {
    return `Gemini request timed out after ${Math.round(timeoutMs / 1000)}s.`;
  }
  if (err instanceof TypeError) {
    return 'Network error while contacting Gemini API. Check your internet connection.';
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'Unexpected error communicating with Gemini API.';
}

/**
 * Converts chat history turns (~last 20 exchanges / up to 40 messages) into
 * Gemini REST `contents` format (`user` / `model`), ensuring valid starting role.
 */
export function buildGeminiChatContents(
  history: ChatTurnInput[],
  currentUserMessage: string
): GeminiContent[] {
  const recent = history
    .filter((m) => m.content.trim().length > 0)
    .slice(-40);

  // Gemini multi-turn contents should begin with a user turn
  const firstUserIndex = recent.findIndex((m) => m.role === 'user');
  const trimmedHistory = firstUserIndex >= 0 ? recent.slice(firstUserIndex) : [];

  const contents: GeminiContent[] = trimmedHistory.map((turn) => ({
    role: turn.role === 'user' ? 'user' : 'model',
    parts: [{ text: turn.content }]
  }));

  contents.push({
    role: 'user',
    parts: [{ text: currentUserMessage }]
  });

  return contents;
}

export interface GenerateGeminiOptions {
  prompt?: string;
  contents?: GeminiContent[];
  systemInstruction?: string;
  generationConfig?: GeminiGenerationConfig;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function generateGeminiContent(options: GenerateGeminiOptions): Promise<string> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('Gemini API key is missing. Add VITE_GEMINI_API_KEY to your .env file.');
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const contents: GeminiContent[] = options.contents ?? [
    { role: 'user', parts: [{ text: options.prompt ?? '' }] }
  ];

  const payload: GeminiGenerateRequestBody = {
    contents,
    ...(options.systemInstruction
      ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } }
      : {}),
    ...(options.generationConfig ? { generationConfig: options.generationConfig } : {})
  };

  const { signal, didTimeout, cleanup } = createCombinedSignal(timeoutMs, options.signal);

  try {
    const response = await fetch(`${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(payload),
      signal
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(mapGeminiHttpError(response.status, errorBody));
    }

    const data = (await response.json()) as GeminiGenerateResponse;
    if (data.promptFeedback?.blockReason) {
      throw new Error(`Response blocked by safety policy (${data.promptFeedback.blockReason}).`);
    }

    const text = extractTextFromCandidate(data.candidates?.[0]);
    if (!text.trim()) {
      const finishReason = data.candidates?.[0]?.finishReason;
      throw new Error(
        finishReason
          ? `Gemini returned an empty response (reason: ${finishReason}).`
          : 'Gemini returned an empty response.'
      );
    }

    return text;
  } catch (err: unknown) {
    if (options.signal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }
    throw new Error(extractReadableError(err, didTimeout(), timeoutMs));
  } finally {
    cleanup();
  }
}

export async function streamGeminiChat(options: StreamChatOptions): Promise<StreamChatResult> {
  const apiKey = getGeminiApiKey();
  const history = options.history ?? [];
  const systemInstruction = options.systemInstruction ?? CHAT_SYSTEM_PROMPT;
  const timeoutMs = options.timeoutMs ?? STREAM_TIMEOUT_MS;

  const runGroqFallback = async (reason: string): Promise<StreamChatResult> => {
    if (options.signal?.aborted) {
      return { text: '', provider: 'groq', aborted: true };
    }
    const groqHistory: ChatMessage[] = history.slice(-20).map((turn) => ({
      role: turn.role,
      content: turn.content
    }));
    const groqReply = await askGroqAI(
      options.userMessage,
      groqHistory,
      systemInstruction,
      2048,
      options.signal
    );
    options.onChunk(groqReply, groqReply);
    return {
      text: groqReply,
      provider: 'groq',
      aborted: false,
      fallbackReason: reason
    };
  };

  if (!apiKey) {
    return runGroqFallback('VITE_GEMINI_API_KEY not configured — using Groq fallback');
  }

  const payload: GeminiGenerateRequestBody = {
    contents: buildGeminiChatContents(history, options.userMessage),
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 4096
    }
  };

  const { signal, didTimeout, cleanup } = createCombinedSignal(timeoutMs, options.signal);
  let accumulated = '';

  try {
    const response = await fetch(
      `${GEMINI_API_BASE}/${GEMINI_MODEL}:streamGenerateContent?alt=sse`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload),
        signal
      }
    );

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(mapGeminiHttpError(response.status, errorBody));
    }

    if (!response.body) {
      throw new Error('Streaming response body is unavailable in this environment.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let lineBuffer = '';

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') return;

      try {
        const chunk = JSON.parse(jsonStr) as GeminiGenerateResponse;
        if (chunk.error?.message) {
          throw new Error(chunk.error.message);
        }
        const delta = extractTextFromCandidate(chunk.candidates?.[0]);
        if (delta) {
          accumulated += delta;
          options.onChunk(delta, accumulated);
        }
      } catch (parseErr: unknown) {
        if (parseErr instanceof SyntaxError) {
          // Ignore malformed partial SSE chunk
          return;
        }
        throw parseErr;
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split(/\r?\n/);
      lineBuffer = lines.pop() ?? '';

      for (const line of lines) {
        processLine(line);
      }
    }

    if (lineBuffer.trim()) {
      processLine(lineBuffer);
    }

    if (!accumulated.trim()) {
      throw new Error('Gemini stream completed with no text output.');
    }

    return {
      text: accumulated,
      provider: 'gemini',
      aborted: false
    };
  } catch (err: unknown) {
    if (options.signal?.aborted) {
      return {
        text: accumulated,
        provider: 'gemini',
        aborted: true
      };
    }
    const reason = extractReadableError(err, didTimeout(), timeoutMs);
    console.warn('Gemini streaming failed, falling back to Groq:', reason);

    // If partial tokens already streamed before disconnect, surface them cleanly
    if (accumulated.trim().length > 0) {
      return {
        text: accumulated,
        provider: 'gemini',
        aborted: false,
        fallbackReason: `Stream interrupted: ${reason}`
      };
    }

    return runGroqFallback(reason);
  } finally {
    cleanup();
  }
}

export async function askGeminiWithFallback(
  userPrompt: string,
  systemInstruction: string = VOICE_HUD_SYSTEM_PROMPT
): Promise<{ text: string; provider: AIProvider; fallbackReason?: string }> {
  if (!hasGeminiApiKey()) {
    const groqText = await askGroqAI(userPrompt, [], GROQ_VOICE_SYSTEM_PROMPT);
    return {
      text: groqText,
      provider: 'groq',
      fallbackReason: 'VITE_GEMINI_API_KEY not configured'
    };
  }

  try {
    const text = await generateGeminiContent({
      prompt: userPrompt,
      systemInstruction,
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 1024
      }
    });
    return { text, provider: 'gemini' };
  } catch (err: unknown) {
    const reason = err instanceof Error ? err.message : 'Gemini request failed.';
    console.warn('Gemini HUD query failed, falling back to Groq:', reason);
    const groqText = await askGroqAI(userPrompt, [], GROQ_VOICE_SYSTEM_PROMPT);
    return {
      text: groqText,
      provider: 'groq',
      fallbackReason: reason
    };
  }
}

const CODE_FIX_SCHEMA: GeminiSchema = {
  type: 'OBJECT',
  properties: {
    language: {
      type: 'STRING',
      description: 'Detected or target programming language identifier (e.g. python, typescript, javascript, cpp, java).'
    },
    summary: {
      type: 'STRING',
      description: 'Concise 1-3 sentence diagnostic overview of all findings and fixes.'
    },
    issues: {
      type: 'ARRAY',
      description: 'List of issues identified in the source code.',
      items: {
        type: 'OBJECT',
        properties: {
          line: {
            type: 'INTEGER',
            description: '1-based line number where the issue occurs (use 1 if file-wide).'
          },
          severity: {
            type: 'STRING',
            enum: ['critical', 'warning', 'info'],
            description: 'Severity level of the issue.'
          },
          title: {
            type: 'STRING',
            description: 'Short title describing the bug or risk.'
          },
          explanation: {
            type: 'STRING',
            description: 'Root cause explanation of why this is problematic.'
          },
          fix: {
            type: 'STRING',
            description: 'Exact change made to resolve this issue.'
          }
        },
        required: ['line', 'severity', 'title', 'explanation', 'fix']
      }
    },
    fixedCode: {
      type: 'STRING',
      description: 'The complete, runnable, production-quality corrected source code without truncation or placeholders.'
    },
    explanationSteps: {
      type: 'ARRAY',
      description: 'Ordered list of refactoring and verification steps applied.',
      items: {
        type: 'STRING'
      }
    }
  },
  required: ['language', 'summary', 'issues', 'fixedCode', 'explanationSteps']
};

function isIssueSeverity(val: unknown): val is IssueSeverity {
  return val === 'critical' || val === 'warning' || val === 'info';
}

function parseAndValidateCodeFixJson(rawText: string, fallbackLang: string): CodeFixResult {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Model response JSON is not an object.');
  }

  const record = parsed as Record<string, unknown>;
  if (typeof record.summary !== 'string' || typeof record.fixedCode !== 'string') {
    throw new Error('Missing required "summary" or "fixedCode" fields in JSON response.');
  }

  if (!Array.isArray(record.issues) || !Array.isArray(record.explanationSteps)) {
    throw new Error('Missing required "issues" or "explanationSteps" arrays in JSON response.');
  }

  const issues: CodeIssue[] = record.issues.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid issue entry in JSON response.');
    }
    const obj = item as Record<string, unknown>;
    const lineNum = typeof obj.line === 'number' && Number.isFinite(obj.line) ? Math.max(1, Math.round(obj.line)) : 1;
    const severity: IssueSeverity = isIssueSeverity(obj.severity) ? obj.severity : 'warning';
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Code issue';
    const explanation = typeof obj.explanation === 'string' ? obj.explanation.trim() : '';
    const fix = typeof obj.fix === 'string' ? obj.fix.trim() : '';
    return { line: lineNum, severity, title, explanation, fix };
  });

  const explanationSteps = record.explanationSteps
    .filter((step): step is string => typeof step === 'string' && step.trim().length > 0)
    .map((step) => step.trim());

  const language =
    typeof record.language === 'string' && record.language.trim()
      ? record.language.trim().toLowerCase()
      : fallbackLang;

  return {
    language,
    summary: record.summary.trim(),
    issues,
    fixedCode: record.fixedCode,
    explanationSteps
  };
}

export async function analyzeAndFixCodeWithGemini(
  sourceCode: string,
  language: string
): Promise<CodeFixResponse> {
  const systemPrompt = `You are a Principal Software Engineer, Compiler Expert, and Application Security Auditor.
Analyze the user's code thoroughly for syntax errors, runtime exceptions, null/undefined dereferences, memory leaks, race conditions, security vulnerabilities (SQLi/XSS/injection), and logic bugs.
Return ONLY valid JSON conforming strictly to the requested schema.
The "fixedCode" field MUST contain the complete, runnable, corrected code with zero omissions, zero ellipses, and zero TODO placeholders.`;

  const basePrompt = `Target language: ${language}

Analyze and fix the following code. Provide accurate 1-based line numbers for every issue.

\`\`\`${language}
${sourceCode}
\`\`\``;

  const callGroqJsonFallback = async (): Promise<CodeFixResponse> => {
    if (!hasGroqApiKey()) {
      throw new Error(
        'No AI API key configured. Add VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY to your .env file.'
      );
    }
    const groqPrompt = `${basePrompt}

Respond with ONLY a raw JSON object (no markdown fences, no commentary) using this exact shape:
{
  "language": "${language}",
  "summary": "string",
  "issues": [{ "line": 1, "severity": "critical|warning|info", "title": "string", "explanation": "string", "fix": "string" }],
  "fixedCode": "complete runnable fixed code",
  "explanationSteps": ["step 1", "step 2"]
}`;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const extraHint = attempt === 1 ? '\nCRITICAL: Output ONLY valid parseable JSON with escaped newlines inside strings.' : '';
      const raw = await askGroqAI(groqPrompt + extraHint, [], systemPrompt, 4096);
      try {
        const parsed = parseAndValidateCodeFixJson(raw, language);
        return { result: parsed, provider: 'groq', retriedInvalidJson: attempt === 1 };
      } catch (err: unknown) {
        if (attempt === 1) {
          const msg = err instanceof Error ? err.message : 'Invalid JSON output.';
          throw new Error(`Fallback model returned invalid structured JSON after retry: ${msg}`);
        }
      }
    }
    throw new Error('Fallback analysis failed unexpectedly.');
  };

  if (!hasGeminiApiKey()) {
    return callGroqJsonFallback();
  }

  let retriedInvalidJson = false;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const prompt =
      attempt === 0
        ? basePrompt
        : `${basePrompt}\n\nIMPORTANT RETRY: Your previous response was not valid JSON matching the schema. Return strictly valid JSON with keys: language, summary, issues, fixedCode, explanationSteps.`;

    let rawResponse = '';
    try {
      rawResponse = await generateGeminiContent({
        prompt,
        systemInstruction: systemPrompt,
        timeoutMs: CODE_FIX_TIMEOUT_MS,
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseSchema: CODE_FIX_SCHEMA
        }
      });
    } catch (apiErr: unknown) {
      const reason = apiErr instanceof Error ? apiErr.message : 'Gemini API error.';
      console.warn('Gemini code analysis request failed, trying Groq fallback:', reason);
      return callGroqJsonFallback();
    }

    try {
      const parsed = parseAndValidateCodeFixJson(rawResponse, language);
      return {
        result: parsed,
        provider: 'gemini',
        retriedInvalidJson
      };
    } catch (parseErr: unknown) {
      if (attempt === 0) {
        retriedInvalidJson = true;
        continue;
      }
      const msg = parseErr instanceof Error ? parseErr.message : 'Malformed JSON output.';
      throw new Error(`Gemini returned invalid JSON after automatic retry: ${msg}`);
    }
  }

  throw new Error('Code analysis failed unexpectedly.');
}
