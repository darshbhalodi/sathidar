import { createContext } from 'react';
import type { AIProvider } from '../services/geminiService';

export interface ChatMessageItem {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  provider?: AIProvider;
  isWelcome?: boolean;
}

export interface ChatContextValue {
  messages: ChatMessageItem[];
  isStreaming: boolean;
  streamingMessageId: string | null;
  activeProvider: AIProvider;
  fallbackNotice: string | null;
  errorMessage: string | null;
  sendMessage: (text: string) => Promise<void>;
  stopStreaming: () => void;
  clearChat: () => void;
  dismissError: () => void;
}

export const ChatContext = createContext<ChatContextValue | null>(null);
