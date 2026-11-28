import { useContext } from 'react';
import { ChatContext, type ChatContextValue } from '../context/chatStore';

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used inside a <ChatProvider>.');
  }
  return ctx;
}
