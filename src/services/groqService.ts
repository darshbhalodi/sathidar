const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_AUDIO_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const GROQ_TIMEOUT_MS = 30_000;

function getGroqApiKey(): string {
  return (import.meta.env.VITE_GROQ_API_KEY ?? '').trim();
}

export function hasGroqApiKey(): boolean {
  return getGroqApiKey().length > 0;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const SYSTEM_PROMPT = `You are SHATHIDAR AI, an advanced cyberpunk HUD neural voice assistant and expert software engineer.

Key behaviors:
1. When conversing verbally or answering general questions:
   - Keep answers concise, direct, helpful, and natural (1 to 3 sentences maximum), because your response is synthesized through the audio HUD voice system.
2. When a user asks for code or submits code:
   - Identify bugs and logic errors concisely.
   - Provide complete, correct, runnable code wrapped in triple backticks.
   - Retain full functionality without truncation.`;

// Prioritized list of active Groq inference models
const CANDIDATE_MODELS = [
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b'
];

let activeModel = CANDIDATE_MODELS[0];

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

interface GroqTranscriptionResponse {
  text?: string;
}

export async function askGroqAI(
  userPrompt: string,
  history: ChatMessage[] = [],
  customSystemPrompt?: string,
  maxTokens: number = 2048,
  externalSignal?: AbortSignal
): Promise<string> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    return "No AI API key configured. Add VITE_GEMINI_API_KEY or VITE_GROQ_API_KEY to your .env file.";
  }
  const messages: ChatMessage[] = [
    { role: 'system', content: customSystemPrompt || SYSTEM_PROMPT },
    ...history,
    { role: 'user', content: userPrompt }
  ];

  // Try candidate models in order if one fails
  const modelsToTry = [activeModel, ...CANDIDATE_MODELS.filter((m) => m !== activeModel)];

  for (const model of modelsToTry) {
    if (externalSignal?.aborted) {
      throw new DOMException('Request aborted', 'AbortError');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.5,
          max_tokens: maxTokens
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        console.warn(`Groq model ${model} failed with ${response.status}. Trying next model...`);
        continue;
      }

      const data = (await response.json()) as GroqChatCompletionResponse;
      activeModel = model;
      return data.choices?.[0]?.message?.content || "Command received. No data returned.";
    } catch (err: unknown) {
      if (externalSignal?.aborted) {
        throw err;
      }
      console.warn(`Error connecting with model ${model}:`, err);
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return "Neural core connection interrupted. Please check network telemetry.";
}

/**
 * Transcribe recorded audio with Groq Whisper Neural STT (whisper-large-v3-turbo)
 */
export async function transcribeAudioWithGroq(audioBlob: Blob): Promise<string> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error("Groq API key is missing. Add VITE_GROQ_API_KEY to your .env file.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

  try {
    const formData = new FormData();
    formData.append('file', audioBlob, 'voice_command.webm');
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('language', 'en');
    formData.append('response_format', 'json');

    const response = await fetch(GROQ_AUDIO_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      },
      body: formData,
      signal: controller.signal
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Groq Whisper STT Error:", errText);
      throw new Error(`Whisper API error: ${response.status}`);
    }

    const data = (await response.json()) as GroqTranscriptionResponse;
    return (data.text || '').trim();
  } catch (error: unknown) {
    console.error("Transcription error:", error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
