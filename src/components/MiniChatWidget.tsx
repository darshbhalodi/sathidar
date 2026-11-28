import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  X,
  Minus,
  Maximize2,
  Send,
  Square,
  Mic,
  MicOff,
  MessageSquarePlus,
  Sparkles,
  User
} from 'lucide-react';
import { useChat } from '../hooks/useChat';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { MarkdownRenderer } from './MarkdownRenderer';

const MINI_CHAT_OPEN_KEY = 'shathidar_mini_chat_open_v1';

interface MiniChatWidgetProps {
  visible: boolean;
}

export const MiniChatWidget: React.FC<MiniChatWidgetProps> = ({ visible }) => {
  const {
    messages,
    isStreaming,
    streamingMessageId,
    activeProvider,
    sendMessage,
    stopStreaming,
    clearChat
  } = useChat();

  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MINI_CHAT_OPEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>('');
  const [micStatus, setMicStatus] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef<boolean>(isOpen);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(MINI_CHAT_OPEN_KEY, String(isOpen));
    } catch {
      // Ignore storage errors
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isStreaming, isOpen, isMinimized]);

  const handleVoiceTranscript = useCallback(
    async (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned) return;
      setMicStatus(null);
      await sendMessage(cleaned);
    },
    [sendMessage]
  );

  const { isListening, interimText, stopListening, toggleListening } = useVoiceInput({
    enableAudioLevel: false,
    onTranscript: handleVoiceTranscript,
    onStatusLog: (msg) => setMicStatus(msg)
  });

  const handleClose = useCallback(() => {
    if (isListening) {
      void stopListening();
    }
    setIsOpen(false);
    setIsMinimized(false);
  }, [isListening, stopListening]);

  // Focus management: focus input on open, return focus to launcher on close
  useEffect(() => {
    if (!visible) return;

    if (isOpen && !isMinimized) {
      const id = requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      wasOpenRef.current = true;
      return () => cancelAnimationFrame(id);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [isOpen, isMinimized, visible]);

  // Escape to close + focus trap inside popup when open and expanded
  useEffect(() => {
    if (!visible || !isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }

      if (e.key === 'Tab' && !isMinimized && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
          return;
        }

        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, isOpen, isMinimized, handleClose]);

  if (!visible) {
    return null;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isStreaming) return;
    const text = inputValue.trim();
    setInputValue('');
    setMicStatus(null);
    void sendMessage(text);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.button
            key="mini-chat-launcher"
            ref={launcherRef}
            type="button"
            onClick={() => {
              setIsOpen(true);
              setIsMinimized(false);
            }}
            aria-label="Open SHATHIDAR Mini Chat"
            aria-expanded={false}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.95 }}
            className="relative w-14 h-14 rounded-full bg-gradient-to-br from-[#00f7ff] via-[#8a2be2] to-[#ff007f] p-[2px] shadow-[0_0_25px_rgba(0,247,255,0.55)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#00f7ff]"
          >
            <span className="w-full h-full rounded-full bg-[#010812] flex items-center justify-center relative">
              <Bot className="w-6 h-6 text-[#00f7ff]" />
              <span
                className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full ${
                  isStreaming ? 'bg-[#ff007f] animate-ping' : 'bg-emerald-400 animate-pulse'
                }`}
              />
            </span>
          </motion.button>
        ) : (
          <motion.div
            key="mini-chat-dialog"
            ref={dialogRef}
            role="dialog"
            aria-modal={!isMinimized}
            aria-label="SHATHIDAR AI Mini Chat"
            initial={{ opacity: 0, scale: 0.9, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 24 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className={`relative rounded-2xl glass-panel border border-[#00f7ff]/50 bg-[#010812]/95 shadow-[0_0_40px_rgba(0,247,255,0.28)] flex flex-col overflow-hidden w-[calc(100vw-2rem)] sm:w-[360px] ${
              isMinimized ? 'h-auto' : 'h-[min(520px,calc(100vh-3rem))]'
            }`}
          >
            {/* 4 Corner HUD Brackets */}
            <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-[#00f7ff] pointer-events-none z-20" />
            <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-[#00f7ff] pointer-events-none z-20" />
            <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-[#00f7ff] pointer-events-none z-20" />
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-[#00f7ff] pointer-events-none z-20" />

            {/* HUD Header */}
            <div className="bg-[#030e1a] px-3.5 py-2.5 border-b border-[#00f7ff]/25 flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#00f7ff]/15 border border-[#00f7ff]/40 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-[#00f7ff]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-1.5">
                    <h3 className="font-orbitron text-xs font-bold text-[#e0f7fc] tracking-wider truncate">
                      SHATHIDAR MINI
                    </h3>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  </div>
                  <p className="text-[10px] font-fira text-[#7ba3bc] truncate">
                    {activeProvider === 'gemini' ? 'Gemini 2.5 Flash' : 'Groq Fallback'}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-1 shrink-0">
                <button
                  type="button"
                  onClick={clearChat}
                  aria-label="Start new chat"
                  title="New chat"
                  className="p-1.5 rounded-lg text-[#7ba3bc] hover:text-[#00f7ff] hover:bg-[#00f7ff]/10 transition cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMinimized((prev) => !prev)}
                  aria-label={isMinimized ? 'Expand mini chat' : 'Minimize mini chat'}
                  title={isMinimized ? 'Expand' : 'Minimize'}
                  className="p-1.5 rounded-lg text-[#7ba3bc] hover:text-[#00f7ff] hover:bg-[#00f7ff]/10 transition cursor-pointer"
                >
                  {isMinimized ? (
                    <Maximize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close mini chat"
                  title="Close (Esc)"
                  className="p-1.5 rounded-lg text-[#7ba3bc] hover:text-[#ff007f] hover:bg-[#ff007f]/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isMinimized && (
              <>
                {/* Scrollable Message List */}
                <div className="flex-1 min-h-0 p-3 overflow-y-auto space-y-3 bg-[#010710]">
                  {messages.map((msg) => {
                    const isCurrentStream = isStreaming && msg.id === streamingMessageId;

                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start space-x-2 ${
                          msg.sender === 'user' ? 'flex-row-reverse space-x-reverse' : ''
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border mt-0.5 ${
                            msg.sender === 'user'
                              ? 'bg-cyan-500/20 border-[#00f7ff]/60 text-[#00f7ff]'
                              : 'bg-[#8a2be2]/20 border-[#8a2be2]/70 text-[#c084fc]'
                          }`}
                        >
                          {msg.sender === 'user' ? (
                            <User className="w-3.5 h-3.5" />
                          ) : (
                            <Bot className="w-3.5 h-3.5" />
                          )}
                        </div>

                        <div
                          className={`max-w-[82%] rounded-xl px-3 py-2 text-xs ${
                            msg.sender === 'user'
                              ? 'bg-cyan-950/60 border border-[#00f7ff]/40 text-[#e0f7fc] rounded-tr-none'
                              : 'bg-[#041322] border border-[#00f7ff]/25 text-[#e0f7fc] rounded-tl-none'
                          }`}
                        >
                          {isCurrentStream && !msg.text ? (
                            <div className="flex items-center space-x-1.5 text-[#00f7ff] font-fira text-[11px] py-0.5">
                              <Sparkles className="w-3 h-3 animate-spin" />
                              <span>Typing</span>
                              <span className="inline-flex space-x-0.5">
                                <span className="w-1 h-1 rounded-full bg-[#00f7ff] animate-bounce" />
                                <span className="w-1 h-1 rounded-full bg-[#8a2be2] animate-bounce [animation-delay:150ms]" />
                                <span className="w-1 h-1 rounded-full bg-[#ff007f] animate-bounce [animation-delay:300ms]" />
                              </span>
                            </div>
                          ) : (
                            <div>
                              <MarkdownRenderer content={msg.text} compact />
                              {isCurrentStream && (
                                <span className="cursor-blink font-bold ml-1">▋</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Voice Interim / Status Strip */}
                {(interimText || micStatus) && (
                  <div className="px-3 py-1.5 bg-[#041020] border-t border-[#00f7ff]/15 text-[11px] font-fira text-amber-300 truncate">
                    {interimText ? `🎤 ${interimText}` : micStatus}
                  </div>
                )}

                {/* Input & Mic Bar */}
                <form
                  onSubmit={handleSubmit}
                  className="p-2.5 bg-[#030e1a] border-t border-[#00f7ff]/20 flex items-center space-x-1.5"
                >
                  <button
                    type="button"
                    onClick={toggleListening}
                    aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                    title={isListening ? 'Stop microphone' : 'Speak prompt'}
                    className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                      isListening
                        ? 'bg-[#ff007f] text-white border-[#ff007f] animate-pulse'
                        : 'bg-[#01060d] text-[#00f7ff] border-[#00f7ff]/30 hover:border-[#00f7ff]'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    aria-label="Mini chat message input"
                    placeholder="Ask SHATHIDAR..."
                    className="flex-1 min-w-0 bg-[#01060d] text-[#e0f7fc] placeholder-gray-500 px-3 py-2 rounded-xl border border-[#00f7ff]/30 focus:outline-none focus:border-[#00f7ff] font-fira text-xs"
                  />

                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      aria-label="Stop generating response"
                      title="Stop"
                      className="p-2 rounded-xl bg-[#ff007f] hover:bg-[#ff2693] text-white transition cursor-pointer shrink-0"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!inputValue.trim()}
                      aria-label="Send message"
                      title="Send"
                      className="p-2 rounded-xl glow-button text-black disabled:opacity-40 transition cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
