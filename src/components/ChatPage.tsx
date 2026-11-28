import React, { useState, useRef, useEffect } from 'react';
import { HudPanel } from './HudPanel';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useChat } from '../hooks/useChat';
import { speakText, stopSpeaking } from '../services/speechService';
import {
  Send,
  Square,
  Bot,
  User,
  Sparkles,
  Copy,
  Check,
  MessageSquarePlus,
  ArrowUpRight,
  Volume2,
  VolumeX,
  AlertTriangle
} from 'lucide-react';

export const ChatPage: React.FC = () => {
  const {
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
  } = useChat();

  const [inputMsg, setInputMsg] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleSend = (overridePrompt?: string) => {
    const textToSend = overridePrompt ?? inputMsg;
    if (!textToSend.trim() || isStreaming) return;
    if (!overridePrompt) setInputMsg('');
    void sendMessage(textToSend);
  };

  const copyToClipboard = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSpeakToggle = (id: string, text: string) => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    speakText(text, () => {
      setSpeakingId((curr) => (curr === id ? null : curr));
    });
  };

  const promptSuggestions = [
    'Write a TypeScript debounce hook',
    'Explain React 19 Server Actions',
    'Compare REST vs GraphQL in a table',
    'Mujhe Hinglish mein async/await samjhao'
  ];

  const engineBadge =
    activeProvider === 'gemini' ? 'Gemini 2.5 Flash' : 'Groq Fallback';

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4">
      {/* Quick Prompt Suggestions */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
        <span className="text-[11px] font-fira text-[#7ba3bc] whitespace-nowrap uppercase tracking-wider flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-[#00f7ff]" /> Suggestions:
        </span>
        {promptSuggestions.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => handleSend(prompt)}
            disabled={isStreaming}
            className="flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-rajdhani bg-[#030e1a]/80 text-[#7ba3bc] hover:text-[#00f7ff] border border-[#00f7ff]/20 hover:border-[#00f7ff]/60 hover:shadow-[0_0_10px_rgba(0,247,255,0.2)] whitespace-nowrap transition-all disabled:opacity-40 cursor-pointer"
          >
            <span>{prompt}</span>
            <ArrowUpRight className="w-3 h-3 text-[#00f7ff]" />
          </button>
        ))}
      </div>

      {/* Main HUD Chat Box */}
      <HudPanel
        className="flex flex-col h-[74vh]"
        headerTitle="Neural Chat Engine"
        headerIcon={<Bot className="w-4 h-4" />}
        headerBadge={engineBadge}
        headerBadgeColor={activeProvider === 'gemini' ? 'cyan' : 'violet'}
        headerRight={
          <div className="flex items-center space-x-2.5">
            <span className="text-[11px] font-fira px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full bg-emerald-400 ${
                  isStreaming ? 'animate-ping' : 'animate-pulse'
                }`}
              />
              {isStreaming ? 'STREAMING' : 'LIVE'}
            </span>
            <button
              type="button"
              onClick={clearChat}
              title="Start a new chat"
              className="flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-orbitron font-semibold bg-[#00f7ff]/10 hover:bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/30 transition cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New chat</span>
            </button>
          </div>
        }
      >
        {/* Optional Fallback / Error Notice */}
        {(fallbackNotice || errorMessage) && (
          <div className="px-4 py-2 bg-[#160a1e] border-b border-[#ff007f]/30 flex items-center justify-between text-xs font-fira text-amber-300">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-3.5 h-3.5 text-[#ff007f] shrink-0" />
              <span>{errorMessage || fallbackNotice}</span>
            </div>
            {errorMessage && (
              <button
                type="button"
                onClick={dismissError}
                className="text-[11px] text-[#00f7ff] hover:underline ml-3 cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {/* Messages Scroll Area */}
        <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto space-y-4 bg-[#010812]/90">
          {messages.map((msg) => {
            const isCurrentlyStreaming = isStreaming && msg.id === streamingMessageId;

            return (
              <div
                key={msg.id}
                className={`flex items-start space-x-3 ${
                  msg.sender === 'user' ? 'flex-row-reverse space-x-reverse' : ''
                }`}
              >
                {/* Avatar Icon */}
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    msg.sender === 'user'
                      ? 'bg-cyan-500/20 border-[#00f7ff] text-[#00f7ff] shadow-[0_0_10px_rgba(0,247,255,0.3)]'
                      : 'bg-[#8a2be2]/20 border-[#8a2be2] text-[#c084fc] shadow-[0_0_10px_rgba(138,43,226,0.3)]'
                  }`}
                >
                  {msg.sender === 'user' ? (
                    <User className="w-5 h-5" />
                  ) : (
                    <Bot className="w-5 h-5" />
                  )}
                </div>

                {/* Message Bubble */}
                <div
                  className={`group relative max-w-[85%] rounded-2xl px-4 py-3 font-rajdhani transition-all ${
                    msg.sender === 'user'
                      ? 'bg-cyan-950/50 text-[#e0f7fc] border border-[#00f7ff]/40 rounded-tr-none shadow-[0_0_15px_rgba(0,247,255,0.15)]'
                      : 'bg-[#041322] text-[#e0f7fc] border border-[#00f7ff]/30 rounded-tl-none glow-cyan-box'
                  }`}
                >
                  {/* Message Header */}
                  <div className="flex items-center justify-between gap-4 text-[10px] text-[#7ba3bc] mb-1.5 font-orbitron pb-1 border-b border-white/5">
                    <span className="font-bold tracking-wider">
                      {msg.sender === 'user'
                        ? 'USER QUERY'
                        : msg.provider === 'groq'
                        ? 'SHATHIDAR • GROQ'
                        : 'SHATHIDAR • GEMINI'}
                    </span>
                    <span className="font-fira">{msg.timestamp}</span>
                  </div>

                  {/* Content */}
                  {isCurrentlyStreaming && !msg.text ? (
                    <div className="flex items-center space-x-2 text-[#00f7ff] font-fira text-xs py-1">
                      <Sparkles className="w-3.5 h-3.5 animate-spin" />
                      <span>Thinking</span>
                      <span className="inline-flex space-x-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00f7ff] animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#8a2be2] animate-bounce [animation-delay:150ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#ff007f] animate-bounce [animation-delay:300ms]" />
                      </span>
                    </div>
                  ) : (
                    <div className="text-[#e0f7fc]">
                      <MarkdownRenderer content={msg.text} />
                      {isCurrentlyStreaming && (
                        <span className="cursor-blink font-bold ml-1">▋</span>
                      )}
                    </div>
                  )}

                  {/* Footer actions */}
                  {!isCurrentlyStreaming && msg.text && (
                    <div className="mt-2 flex items-center justify-end space-x-3 text-[10px] text-[#7ba3bc] font-rajdhani pt-1">
                      {msg.sender === 'ai' && (
                        <button
                          type="button"
                          onClick={() => handleSpeakToggle(msg.id, msg.text)}
                          title={
                            speakingId === msg.id
                              ? 'Stop speech'
                              : 'Listen with SHATHIDAR AI voice'
                          }
                          className="opacity-70 group-hover:opacity-100 transition-opacity hover:text-[#00f7ff] flex items-center gap-1 cursor-pointer"
                        >
                          {speakingId === msg.id ? (
                            <>
                              <VolumeX className="w-3.5 h-3.5 text-[#ff007f]" />
                              <span className="text-[#ff007f]">Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 text-[#00f7ff]" />
                              <span>Speak</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => copyToClipboard(msg.id, msg.text)}
                        className="opacity-70 group-hover:opacity-100 transition-opacity hover:text-[#00f7ff] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied Text' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={chatEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3.5 bg-[#030e1a] border-t border-[#00f7ff]/20 flex items-center space-x-3">
          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder="Ask SHATHIDAR anything in English, Hindi, Gujarati, or Hinglish..."
            className="flex-1 bg-[#01060d] text-[#e0f7fc] placeholder-gray-500 px-4 py-3 rounded-xl border border-[#00f7ff]/30 focus:outline-none focus:border-[#00f7ff] focus:shadow-[0_0_15px_rgba(0,247,255,0.25)] font-fira text-sm transition-all"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="px-5 py-3 rounded-xl bg-[#ff007f] hover:bg-[#ff2693] text-white font-orbitron font-bold text-sm flex items-center space-x-2 transition-all shadow-[0_0_20px_rgba(255,0,127,0.5)] cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>STOP</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!inputMsg.trim()}
              className="px-6 py-3 rounded-xl glow-button text-black font-orbitron font-bold text-sm flex items-center space-x-2 disabled:opacity-40 transition-all shadow-[0_0_20px_rgba(0,247,255,0.4)] cursor-pointer"
            >
              <span>SEND</span>
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </HudPanel>
    </div>
  );
};
