import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  GEMINI_MODEL,
  hasGeminiApiKey,
  streamGeminiChat,
  type AIProvider,
  type ChatTurnInput
} from '../services/geminiService';
import { ChatContext, type ChatMessageItem } from './chatStore';

const CHAT_STORAGE_KEY = 'shathidar_chat_history_v1';

let idSequence = 0;
function createMessageId(prefix: 'user' | 'ai' | 'welcome'): string {
  idSequence += 1;
  return `${prefix}-${Date.now()}-${idSequence}`;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function createWelcomeMessage(): ChatMessageItem {
  const engineNote = hasGeminiApiKey()
    ? `**${GEMINI_MODEL}**`
    : '**Groq Fallback** *(add `VITE_GEMINI_API_KEY` in `.env` for Gemini 2.5 Flash)*';

  return {
    id: 'welcome-init',
    sender: 'ai',
    text: `Hey! I'm **SHATHIDAR AI**, running on ${engineNote}. Ask me anything — architecture, debugging, scripts, or everyday questions in English, Hindi, Gujarati, or Hinglish.`,
    timestamp: 'ONLINE',
    provider: hasGeminiApiKey() ? 'gemini' : 'groq',
    isWelcome: true
  };
}

function loadPersistedMessages(): ChatMessageItem[] {
  if (typeof window === 'undefined') {
    return [createWelcomeMessage()];
  }
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [createWelcomeMessage()];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createWelcomeMessage()];
    }
    const valid = parsed.filter((item): item is ChatMessageItem => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      return (
        typeof obj.id === 'string' &&
        (obj.sender === 'user' || obj.sender === 'ai') &&
        typeof obj.text === 'string' &&
        typeof obj.timestamp === 'string'
      );
    });
    return valid.length > 0 ? valid : [createWelcomeMessage()];
  } catch {
    return [createWelcomeMessage()];
  }
}

function persistMessages(messages: ChatMessageItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-80)));
  } catch {
    // Ignore storage quota errors
  }
}

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => loadPersistedMessages());
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<AIProvider>(() =>
    hasGeminiApiKey() ? 'gemini' : 'groq'
  );
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessageItem[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Persist whenever streaming is not mid-token
  useEffect(() => {
    if (!isStreaming) {
      persistMessages(messages);
    }
  }, [messages, isStreaming]);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const dismissError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const clearChat = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    const fresh: ChatMessageItem[] = [
      {
        id: createMessageId('welcome'),
        sender: 'ai',
        text: 'New chat started. How can I help you today?',
        timestamp: formatNowTime(),
        provider: hasGeminiApiKey() ? 'gemini' : 'groq',
        isWelcome: true
      }
    ];
    setMessages(fresh);
    setIsStreaming(false);
    setStreamingMessageId(null);
    setErrorMessage(null);
    setFallbackNotice(null);
    persistMessages(fresh);
  }, []);

  const sendMessage = useCallback(async (rawText: string) => {
    const userText = rawText.trim();
    if (!userText || abortControllerRef.current) return;

    setErrorMessage(null);

    const historySnapshot = messagesRef.current
      .filter((m) => !m.isWelcome && m.text.trim().length > 0)
      .slice(-40);

    const turns: ChatTurnInput[] = historySnapshot.map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    const userMsg: ChatMessageItem = {
      id: createMessageId('user'),
      sender: 'user',
      text: userText,
      timestamp: formatNowTime()
    };

    const aiMsgId = createMessageId('ai');
    const aiPlaceholder: ChatMessageItem = {
      id: aiMsgId,
      sender: 'ai',
      text: '',
      timestamp: formatNowTime(),
      provider: hasGeminiApiKey() ? 'gemini' : 'groq'
    };

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setMessages((prev) => [...prev, userMsg, aiPlaceholder]);
    setIsStreaming(true);
    setStreamingMessageId(aiMsgId);

    try {
      const result = await streamGeminiChat({
        userMessage: userText,
        history: turns,
        signal: controller.signal,
        onChunk: (_delta, accumulated) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === aiMsgId ? { ...m, text: accumulated } : m))
          );
        }
      });

      setActiveProvider(result.provider);
      setFallbackNotice(result.fallbackReason ?? null);

      setMessages((prev) => {
        if (result.aborted && !result.text.trim()) {
          return prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, text: '_Response generation stopped._', provider: result.provider }
              : m
          );
        }
        return prev.map((m) =>
          m.id === aiMsgId
            ? {
                ...m,
                text: result.text || m.text || 'No response received.',
                provider: result.provider
              }
            : m
        );
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to receive AI response.';
      setErrorMessage(msg);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId && !m.text.trim()
            ? { ...m, text: `⚠️ ${msg}` }
            : m
        )
      );
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
      setStreamingMessageId(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      messages,
      isStreaming,
      streamingMessageId,
      activeProvider,
      fallbackNotice,
      errorMessage,
      sendMessage,
      stopStreaming,
      clearChat,
      dismissError
    }),
    [
      messages,
      isStreaming,
      streamingMessageId,
      activeProvider,
      fallbackNotice,
      errorMessage,
      sendMessage,
      stopStreaming,
      clearChat,
      dismissError
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};
