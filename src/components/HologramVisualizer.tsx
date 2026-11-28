import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Radio, Cpu, Activity, Volume2 } from 'lucide-react';

interface VisualizerProps {
  isListening: boolean;
  audioLevel?: number; // 0 to 1
  isSpeaking?: boolean;
}

export const HologramVisualizer: React.FC<VisualizerProps> = ({
  isListening,
  audioLevel = 0,
  isSpeaking = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Background Ambient Particles & Radar Lines
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    const width = (canvas.width = canvas.parentElement?.clientWidth || 800);
    const height = (canvas.height = 240);

    const particles: { x: number; y: number; s: number; speed: number; alpha: number }[] = [];
    for (let i = 0; i < 45; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        s: Math.random() * 2 + 0.8,
        speed: Math.random() * 0.7 + 0.2,
        alpha: Math.random() * 0.7 + 0.3
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Cyber grid background lines
      ctx.strokeStyle = 'rgba(0, 247, 255, 0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Draw floating cyan particles
      particles.forEach((p) => {
        ctx.fillStyle = `rgba(0, 247, 255, ${p.alpha})`;
        ctx.shadowBlur = 6;
        ctx.shadowColor = '#00f7ff';

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        ctx.fill();

        p.y -= p.speed;
        if (p.y < 0) {
          p.y = height;
          p.x = Math.random() * width;
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  const activeLevel = Math.max(0, Math.min(1, audioLevel));
  const pulseScale = isListening
    ? 1 + activeLevel * 0.4
    : isSpeaking
    ? 1.12
    : 1;

  // Waveform bars count
  const barCount = 28;

  return (
    <div className="relative w-full h-[250px] flex items-center justify-center overflow-hidden rounded-2xl glass-panel border border-[#00f7ff]/30 glow-cyan-box shadow-[0_0_30px_rgba(0,247,255,0.15)]">
      {/* Background Particle Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-0" />

      {/* HUD Corner Brackets */}
      <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00f7ff] pointer-events-none z-20" />
      <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#00f7ff] pointer-events-none z-20" />
      <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#00f7ff] pointer-events-none z-20" />
      <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00f7ff] pointer-events-none z-20" />

      {/* Top Left HUD Telemetry */}
      <div className="absolute top-3 left-4 flex flex-col space-y-1 text-[10px] font-fira text-[#7ba3bc] pointer-events-none z-20">
        <div className="flex items-center space-x-1.5 text-[#00f7ff]">
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          <span className="font-orbitron font-bold tracking-wider">HOLO.HUD // V2.5</span>
        </div>
        <div className="flex items-center gap-2">
          <span>FREQ: 44.1 kHz</span>
          <span className="text-emerald-400">FLUX: 99.8%</span>
        </div>
      </div>

      {/* Top Right HUD Telemetry */}
      <div className="absolute top-3 right-4 flex flex-col items-end space-y-1 text-[10px] font-fira text-[#7ba3bc] pointer-events-none z-20">
        <div className="flex items-center space-x-1.5 text-[#e0f7fc]">
          <Cpu className="w-3.5 h-3.5 text-purple-400" />
          <span>NEURAL CORE: <strong>ACTIVE</strong></span>
        </div>
        <div className="text-[9px] text-[#00f7ff]/70 tracking-widest uppercase">
          AI ENGINE: GROQ GPT-OSS 20B
        </div>
      </div>

      {/* Cyber HUD Hologram Core Visualizer */}
      <div className="relative flex items-center justify-center z-10 scale-95 sm:scale-105">
        {/* Outermost Hex Degree Ring */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
          className="absolute w-56 h-56 rounded-full border border-[#00f7ff]/15 border-dashed pointer-events-none"
        >
          <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[8px] font-fira text-[#00f7ff]/60 bg-[#01060d] px-1">000°</span>
          <span className="absolute top-1/2 -right-3 -translate-y-1/2 text-[8px] font-fira text-[#00f7ff]/60 bg-[#01060d] px-1">090°</span>
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[8px] font-fira text-[#00f7ff]/60 bg-[#01060d] px-1">180°</span>
          <span className="absolute top-1/2 -left-3 -translate-y-1/2 text-[8px] font-fira text-[#00f7ff]/60 bg-[#01060d] px-1">270°</span>
        </motion.div>

        {/* Outer Rotating Arc Ring 1 */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: isListening ? 8 : 16, repeat: Infinity, ease: 'linear' }}
          className="absolute w-44 h-44 rounded-full border-2 border-dashed border-[#00f7ff]/40 shadow-[0_0_15px_rgba(0,247,255,0.2)]"
        />

        {/* Outer Rotating Arc Ring 2 (Reverse Violet) */}
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: isListening ? 11 : 22, repeat: Infinity, ease: 'linear' }}
          className="absolute w-36 h-36 rounded-full border border-[#8a2be2]/60 border-t-transparent border-b-transparent shadow-[0_0_15px_rgba(138,43,226,0.3)]"
        />

        {/* Radial Audio Waveform Bars Ring */}
        <div className="absolute w-48 h-48 flex items-center justify-center pointer-events-none">
          {Array.from({ length: barCount }).map((_, i) => {
            const angle = (i / barCount) * 360;
            const variance = Math.sin(i * 1.5) * 0.35 + 0.65;
            const barHeight = isListening
              ? 6 + Math.max(activeLevel * 26 * variance, 4)
              : isSpeaking
              ? 10 + Math.sin(i * 0.8) * 5
              : 5;

            return (
              <motion.div
                key={i}
                className="absolute w-1 rounded-full origin-bottom"
                style={{
                  height: `${barHeight}px`,
                  transform: `rotate(${angle}deg) translateY(-85px)`,
                  background: isListening
                    ? 'linear-gradient(to top, #00f7ff, #ff007f)'
                    : isSpeaking
                    ? 'linear-gradient(to top, #8a2be2, #00f7ff)'
                    : 'linear-gradient(to top, rgba(0, 247, 255, 0.3), transparent)',
                  boxShadow: (isListening && activeLevel > 0.1) || isSpeaking ? '0 0 8px #00f7ff' : 'none'
                }}
                animate={isSpeaking ? { scaleY: [0.8, 1.35, 0.9, 1.25] } : { scaleY: 1 }}
                transition={isSpeaking ? { duration: 0.35 + (i % 4) * 0.1, repeat: Infinity, repeatType: 'reverse' } : {}}
              />
            );
          })}
        </div>

        {/* Dynamic Pulsing Audio Core Ring */}
        <motion.div
          animate={{ scale: pulseScale }}
          transition={{ duration: 0.1, ease: 'easeOut' }}
          className={`w-28 h-28 rounded-full border-2 flex items-center justify-center transition-all duration-300 ${
            isListening
              ? 'border-[#00f7ff] shadow-[0_0_35px_#00f7ff] bg-[#00f7ff]/15'
              : isSpeaking
              ? 'border-[#8a2be2] shadow-[0_0_30px_#8a2be2] bg-[#8a2be2]/15'
              : 'border-[#00f7ff]/40 shadow-[0_0_15px_rgba(0,247,255,0.25)] bg-[#01060d]/70'
          }`}
        >
          {/* Inner Hexagonal Glass Core */}
          <div className="relative flex items-center justify-center w-16 h-16 rounded-full border border-[#00f7ff]/80 bg-[#00f7ff]/20 backdrop-blur-md shadow-[inset_0_0_12px_#00f7ff]">
            {/* Glowing Center Pulse */}
            <motion.div
              animate={{
                scale: isListening ? [1, 1.25 + activeLevel * 0.3, 1] : isSpeaking ? [1, 1.3, 1] : [1, 1.15, 1],
                opacity: isListening ? 1 : 0.7
              }}
              transition={{ duration: isListening ? 0.3 : 1.5, repeat: Infinity }}
              className={`w-6 h-6 rounded-full ${
                isListening
                  ? 'bg-[#00f7ff] shadow-[0_0_20px_#00f7ff]'
                  : isSpeaking
                  ? 'bg-[#c084fc] shadow-[0_0_20px_#8a2be2]'
                  : 'bg-[#00bcd4] shadow-[0_0_12px_#00bcd4]'
              }`}
            />
            {isListening && (
              <span className="absolute -inset-2 rounded-full border border-[#00f7ff]/60 animate-ping pointer-events-none" />
            )}
          </div>
        </motion.div>

        {/* Rotating Radar Crosshair Overlay */}
        <motion.div
          animate={{ rotate: isListening ? 360 : 180 }}
          transition={{ duration: isListening ? 2.5 : 10, repeat: Infinity, ease: 'linear' }}
          className="absolute w-36 h-36 pointer-events-none"
        >
          <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-[#00f7ff]/80 to-transparent top-1/2 absolute -translate-y-1/2" />
          <div className="h-full w-0.5 bg-gradient-to-b from-transparent via-[#00f7ff]/80 to-transparent left-1/2 absolute -translate-x-1/2" />
        </motion.div>
      </div>

      {/* Bottom Hologram Status Banner */}
      <div className="absolute bottom-2.5 inset-x-4 flex items-center justify-between text-[11px] font-fira z-20 pointer-events-none">
        <div className="flex items-center space-x-2 text-[#7ba3bc]">
          {isSpeaking ? (
            <Volume2 className="w-3.5 h-3.5 text-[#8a2be2] animate-bounce" />
          ) : (
            <Activity className="w-3.5 h-3.5 text-[#00f7ff]" />
          )}
          <span>
            AUDIO MATRIX:{' '}
            <strong className="text-[#e0f7fc]">
              {isSpeaking ? 'VOICE SYNTHESIS' : isListening ? 'MIC ACTIVE' : 'NEURAL READY'}
            </strong>
          </span>
        </div>

        <div className="text-[11px] font-fira tracking-wider uppercase flex items-center gap-1.5">
          <span className="text-[#7ba3bc]">STATE:</span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
              isListening
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50 animate-pulse shadow-[0_0_10px_rgba(244,63,94,0.4)]'
                : isSpeaking
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/50 animate-pulse shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                : 'bg-[#00f7ff]/10 text-[#00f7ff] border border-[#00f7ff]/30'
            }`}
          >
            {isListening ? '● RECORDING VOICE...' : isSpeaking ? '🔊 SPEAKING...' : '○ STANDBY'}
          </span>
        </div>
      </div>
    </div>
  );
};
