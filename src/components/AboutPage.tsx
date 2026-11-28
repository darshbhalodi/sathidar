import React, { useState } from 'react';
import { HudPanel } from './HudPanel';
import { InfoModal } from './InfoModal';
import {
  Info,
  MessageCircle,
  Mail,
  ExternalLink,
  Sparkles,
  Code2,
  Cpu,
  Zap,
  Radio
} from 'lucide-react';

export const AboutPage: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const openWhatsApp = () => {
    window.open("https://wa.me/7096080230", "_blank");
  };

  const openEmail = () => {
    window.open("mailto:darshbhalodi9@gmail.com", "_blank");
  };

  const techStack = [
    { name: 'Neural Model', val: 'Groq GPT-OSS 20B Neural Core', icon: <Cpu className="w-4 h-4 text-[#00f7ff]" /> },
    { name: 'Voice Synthesis', val: 'Web Speech Audio API', icon: <Radio className="w-4 h-4 text-[#8a2be2]" /> },
    { name: 'Core Architecture', val: 'React 19 + TypeScript + Vite', icon: <Code2 className="w-4 h-4 text-emerald-400" /> },
    { name: 'Styling & HUD FX', val: 'Tailwind CSS + Framer Motion', icon: <Zap className="w-4 h-4 text-[#ff007f]" /> },
  ];

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Title Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#00f7ff]/10 border border-[#00f7ff]/30 text-[#00f7ff] font-orbitron text-xs tracking-wider">
          <Info className="w-3.5 h-3.5" />
          <span>SYSTEM ARCHITECTURE & IDENTITY</span>
        </div>
        <h2 className="font-orbitron text-2xl sm:text-3xl font-extrabold text-[#e0f7fc] glow-cyan-text">
          ABOUT SHATHIDAR AI
        </h2>
        <p className="font-rajdhani text-sm text-[#7ba3bc] max-w-lg mx-auto">
          Autonomous Next-Generation Cyberpunk Neural HUD Assistant Built for High-Performance Developer Productivity.
        </p>
      </div>

      {/* Main Developer & Architecture HUD Card */}
      <HudPanel className="p-6 sm:p-8" glow>
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-5 border-b border-[#00f7ff]/20 pb-6">
          <div className="flex items-center space-x-4">
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#00f7ff] via-[#8a2be2] to-[#ff007f] p-0.5 shadow-[0_0_25px_rgba(0,247,255,0.6)]">
              <div className="w-full h-full bg-[#01060d] rounded-2xl flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-[#00f7ff] animate-pulse" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-orbitron font-extrabold text-xl text-white tracking-wide">
                  DARSH BHALODI
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-fira bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/50">
                  LEAD ARCHITECT
                </span>
              </div>
              <p className="text-sm font-rajdhani text-[#00f7ff] mt-0.5">Software Architect & Full-Stack Developer</p>
              <p className="text-xs font-fira text-[#7ba3bc]">Platform Edition: 1.0 Ultra Cyberpunk</p>
            </div>
          </div>

          <div className="flex flex-col items-end space-y-1">
            <span className="px-3.5 py-1 rounded-full bg-[#00f7ff]/10 border border-[#00f7ff]/40 font-orbitron text-xs text-[#00f7ff] glow-cyan-text">
              ⚡ GROQ NEURAL ACCELERATED
            </span>
            <span className="text-[11px] font-fira text-emerald-400">STATUS: PRODUCTION ONLINE</span>
          </div>
        </div>

        {/* Technical Architecture Specs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-6">
          {techStack.map((tech, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl bg-[#020b14]/80 border border-[#00f7ff]/20 flex items-center space-x-3.5 hover:border-[#00f7ff]/50 transition-all shadow-[inset_0_0_10px_rgba(0,247,255,0.05)]"
            >
              <div className="w-10 h-10 rounded-xl bg-[#030e1a] border border-[#00f7ff]/30 flex items-center justify-center shrink-0">
                {tech.icon}
              </div>
              <div>
                <p className="font-orbitron text-xs font-bold text-[#e0f7fc]">{tech.name}</p>
                <p className="text-xs font-fira text-[#7ba3bc] mt-0.5">{tech.val}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Developer Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-6 border-t border-[#00f7ff]/20">
          <button
            onClick={openWhatsApp}
            className="flex items-center space-x-2 px-5 py-3 rounded-xl bg-[#25D366]/90 hover:bg-[#25D366] text-white font-rajdhani font-bold text-sm transition-all shadow-[0_0_20px_rgba(37,211,102,0.4)] hover:scale-105"
          >
            <MessageCircle className="w-4 h-4" />
            <span>WhatsApp (+91 7096080230)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={openEmail}
            className="flex items-center space-x-2 px-5 py-3 rounded-xl bg-[#EA4335]/90 hover:bg-[#EA4335] text-white font-rajdhani font-bold text-sm transition-all shadow-[0_0_20px_rgba(234,67,53,0.4)] hover:scale-105"
          >
            <Mail className="w-4 h-4" />
            <span>Email Developer</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center space-x-2 px-6 py-3 rounded-xl glow-button text-black font-orbitron font-bold text-sm transition-all shadow-[0_0_20px_rgba(0,247,255,0.4)]"
          >
            <Info className="w-4 h-4" />
            <span>System Telemetry</span>
          </button>
        </div>
      </HudPanel>

      {/* Info Modal Dialog */}
      <InfoModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};
