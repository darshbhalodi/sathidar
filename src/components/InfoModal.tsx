import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Bot, ShieldCheck, Cpu, Code2, Zap } from 'lucide-react';

interface InfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ isOpen, onClose }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop Blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            className="relative w-full max-w-lg rounded-2xl glass-panel border border-[#00f7ff]/50 p-6 sm:p-7 space-y-6 shadow-[0_0_50px_rgba(0,247,255,0.3)] glow-cyan-box z-10 bg-[#010a14]/95"
          >
            {/* 4 Corner HUD Brackets */}
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00f7ff]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#00f7ff]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#00f7ff]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00f7ff]" />

            {/* Close Button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 text-[#7ba3bc] hover:text-[#00f7ff] transition p-1.5 rounded-lg hover:bg-[#00f7ff]/10"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-center space-x-3.5 border-b border-[#00f7ff]/20 pb-4">
              <div className="w-11 h-11 rounded-xl bg-[#00f7ff]/10 border border-[#00f7ff]/50 flex items-center justify-center glow-cyan-box">
                <Bot className="w-6 h-6 text-[#00f7ff]" />
              </div>
              <div>
                <h3 className="font-orbitron font-extrabold text-lg text-[#00f7ff] glow-cyan-text tracking-wide">
                  SYSTEM TELEMETRY
                </h3>
                <p className="text-xs font-fira text-[#7ba3bc]">SHATHIDAR Autonomous Engine Diagnostics</p>
              </div>
            </div>

            {/* Specs Content */}
            <div className="space-y-3 font-rajdhani text-sm">
              <div className="flex items-center space-x-3.5 p-3 rounded-xl bg-[#020b14]/90 border border-[#00f7ff]/20">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <p className="font-semibold text-[#e0f7fc] font-orbitron text-xs">VERSION RELEASE</p>
                    <span className="text-[10px] font-fira text-emerald-400">STABLE</span>
                  </div>
                  <p className="text-xs text-[#7ba3bc] font-fira mt-0.5">1.0 Ultra Cyberpunk HUD Suite</p>
                </div>
              </div>

              <div className="flex items-center space-x-3.5 p-3 rounded-xl bg-[#020b14]/90 border border-[#00f7ff]/20">
                <Code2 className="w-5 h-5 text-[#00f7ff] shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <p className="font-semibold text-[#e0f7fc] font-orbitron text-xs">DEVELOPER</p>
                    <span className="text-[10px] font-fira text-[#00f7ff]">INDIA</span>
                  </div>
                  <p className="text-xs text-[#7ba3bc] font-fira mt-0.5">Darsh Bhalodi (Software Engineer)</p>
                </div>
              </div>

              <div className="flex items-center space-x-3.5 p-3 rounded-xl bg-[#020b14]/90 border border-[#00f7ff]/20">
                <Cpu className="w-5 h-5 text-[#8a2be2] shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <p className="font-semibold text-[#e0f7fc] font-orbitron text-xs">NEURAL ENGINE</p>
                    <span className="text-[10px] font-fira text-purple-400">GROQ 20B</span>
                  </div>
                  <p className="text-xs text-[#7ba3bc] font-fira mt-0.5">Groq Cloud Ultra-Low Latency Inference</p>
                </div>
              </div>

              <div className="flex items-center space-x-3.5 p-3 rounded-xl bg-[#020b14]/90 border border-[#00f7ff]/20">
                <Zap className="w-5 h-5 text-[#ff007f] shrink-0" />
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <p className="font-semibold text-[#e0f7fc] font-orbitron text-xs">AUDIO PIPELINE</p>
                    <span className="text-[10px] font-fira text-[#ff007f]">SYNTH ON</span>
                  </div>
                  <p className="text-xs text-[#7ba3bc] font-fira mt-0.5">Real-time Web Speech Synthesis & Recognition</p>
                </div>
              </div>
            </div>

            {/* Modal Action Footer */}
            <div className="pt-2">
              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl glow-button text-black font-orbitron font-bold text-sm transition-all shadow-[0_0_20px_rgba(0,247,255,0.4)]"
              >
                ACKNOWLEDGE & CLOSE
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
