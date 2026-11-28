import { useState } from 'react';
import { Header, type TabType } from './components/Header';
import { HomePage } from './components/HomePage';
import { ChatPage } from './components/ChatPage';
import { CodeFixerPage } from './components/CodeFixerPage';
import { AboutPage } from './components/AboutPage';
import { MiniChatWidget } from './components/MiniChatWidget';
import { ChatProvider } from './context/ChatContext';
import { motion, AnimatePresence } from 'framer-motion';

export function App() {
  const [activeTab, setActiveTab] = useState<TabType>('home');

  return (
    <ChatProvider>
      <div className="min-h-screen cyber-bg-grid text-[#e0f7fc] flex flex-col font-rajdhani selection:bg-[#00f7ff] selection:text-black relative overflow-x-hidden">
        {/* Background Cyber Scanlines & CRT Beam Overlay */}
        <div className="fixed inset-0 scanlines pointer-events-none z-40 opacity-40" />
        <div className="fixed inset-0 scan-beam-line z-40 opacity-30" />

        {/* Main Futuristic Header Bar */}
        <Header activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Main Page View Container */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 md:p-8 relative z-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 15, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.99 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="w-full"
            >
              {activeTab === 'home' && <HomePage />}
              {activeTab === 'chat' && <ChatPage />}
              {activeTab === 'code' && <CodeFixerPage />}
              {activeTab === 'about' && <AboutPage />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Cyberpunk HUD Footer */}
        <footer className="w-full border-t border-[#00f7ff]/20 py-4 px-6 text-xs font-rajdhani text-[#7ba3bc] relative z-10 glass-panel mt-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 max-w-7xl mx-auto">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#00f7ff] shadow-[0_0_8px_#00f7ff]" />
              <p className="font-orbitron text-[11px] tracking-wider text-[#e0f7fc]">
                © 2026 SHATHIDAR AI • NEURAL HUD ASSISTANT
              </p>
            </div>
            <div className="flex items-center space-x-4 font-fira text-[11px]">
              <span className="text-emerald-400">LATENCY: 12ms</span>
              <span className="text-[#00f7ff]">DEV: DARSH BHALODI</span>
              <span className="text-[#8a2be2]">GEMINI 2.5 + GROQ</span>
            </div>
          </div>
        </footer>

        {/* Persistent Floating Mini Chat Widget (hidden on the full Chat tab) */}
        <MiniChatWidget visible={activeTab !== 'chat'} />
      </div>
    </ChatProvider>
  );
}

export default App;
