import React, { useState, useEffect } from 'react';
import { Bot, Home, MessageSquareCode, Wrench, Info, Battery, BatteryCharging, Clock, Activity } from 'lucide-react';
import { motion } from 'framer-motion';

export type TabType = 'home' | 'chat' | 'code' | 'about';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
}

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab }) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [batteryLevel, setBatteryLevel] = useState<number>(98);
  const [isCharging, setIsCharging] = useState<boolean>(false);

  // Live Digital Clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString('en-US', { hour12: false }));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Battery API status
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      (navigator as any).getBattery().then((battery: any) => {
        setBatteryLevel(Math.round(battery.level * 100));
        setIsCharging(battery.charging);

        battery.addEventListener('levelchange', () => {
          setBatteryLevel(Math.round(battery.level * 100));
        });
        battery.addEventListener('chargingchange', () => {
          setIsCharging(battery.charging);
        });
      }).catch(() => {
        // Fallback default
      });
    }
  }, []);

  const navItems: { id: TabType; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'HUD Command', icon: <Home className="w-4 h-4" /> },
    { id: 'chat', label: 'Neural Chat', icon: <MessageSquareCode className="w-4 h-4" /> },
    { id: 'code', label: 'Code Fixer', icon: <Wrench className="w-4 h-4" /> },
    { id: 'about', label: 'Diagnostics', icon: <Info className="w-4 h-4" /> },
  ];

  return (
    <header className="w-full glass-panel border-b border-[#00f7ff]/30 sticky top-0 z-50 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between gap-4 transition-all shadow-[0_4px_30px_rgba(0,0,0,0.5)] bg-[#010812]/90 backdrop-blur-xl">
      {/* Left: Brand Title & Hologram Badge */}
      <div className="flex items-center space-x-3.5 shrink-0">
        <div className="relative flex items-center justify-center w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-[#00f7ff]/10 border border-[#00f7ff]/50 glow-cyan-box shadow-[0_0_20px_rgba(0,247,255,0.3)]">
          <Bot className="w-7 h-7 text-[#00f7ff] animate-pulse" />
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#00f7ff] shadow-[0_0_8px_#00f7ff]" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-orbitron font-extrabold text-xl sm:text-2xl tracking-wider text-[#e0f7fc] glow-cyan-text">
              SHATHIDAR
            </h1>
            <span className="text-[10px] font-orbitron font-bold px-2 py-0.5 rounded bg-[#00f7ff]/20 border border-[#00f7ff]/50 text-[#00f7ff] tracking-widest uppercase shadow-[0_0_10px_rgba(0,247,255,0.2)]">
              HUD v1.0
            </span>
          </div>
          <p className="text-[11px] sm:text-xs font-rajdhani text-[#7ba3bc] tracking-widest uppercase flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
            Autonomous Cyberpunk AI
          </p>
        </div>
      </div>

      {/* Center: Navigation Tabs (Always inline on top row) */}
      <nav className="flex items-center space-x-1.5 sm:space-x-2 relative bg-[#010a14]/80 p-1.5 rounded-xl border border-[#00f7ff]/25 shrink-0 shadow-[inset_0_0_15px_rgba(0,247,255,0.08)]">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`relative flex items-center space-x-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg text-sm sm:text-base font-rajdhani font-semibold transition-all duration-300 z-10 whitespace-nowrap ${
                isActive
                  ? 'text-[#00f7ff] glow-cyan-text'
                  : 'text-[#7ba3bc] hover:text-[#e0f7fc] hover:bg-[#00f7ff]/10'
              }`}
            >
              {item.icon}
              <span className="tracking-wide">{item.label}</span>

              {/* Glowing active tab underline and backdrop pill */}
              {isActive && (
                <motion.div
                  layoutId="active-tab-indicator"
                  className="absolute inset-0 bg-[#00f7ff]/20 border border-[#00f7ff]/60 rounded-lg shadow-[0_0_20px_rgba(0,247,255,0.4)] -z-10"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                >
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#00f7ff] shadow-[0_0_8px_#00f7ff]" />
                </motion.div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Telemetry Hub (Digital Clock, Battery, Status) */}
      <div className="hidden lg:flex items-center space-x-4 bg-[#010a14]/90 px-4 py-2 rounded-full border border-[#00f7ff]/25 shadow-[0_0_15px_rgba(0,247,255,0.15)] shrink-0">
        {/* Live Clock */}
        <div className="flex items-center space-x-1.5 text-[#00f7ff] font-orbitron text-xs tracking-wider">
          <Clock className="w-3.5 h-3.5 text-[#00f7ff]" />
          <span>{timeStr || '00:00:00'}</span>
        </div>

        <div className="w-px h-3.5 bg-[#00f7ff]/25" />

        {/* Battery Status */}
        <div className="flex items-center space-x-1.5 text-xs font-rajdhani text-[#e0f7fc]">
          {isCharging ? (
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          ) : (
            <Battery className="w-3.5 h-3.5 text-[#00f7ff]" />
          )}
          <span className="font-fira text-[11px]">
            <strong className="text-[#00f7ff]">{batteryLevel}%</strong>
          </span>
        </div>

        <div className="w-px h-3.5 bg-[#00f7ff]/25" />

        {/* Neural Link Status */}
        <div className="flex items-center space-x-1 text-xs font-rajdhani text-emerald-400">
          <Activity className="w-3.5 h-3.5 animate-pulse" />
          <span className="text-[11px] font-fira">ONLINE</span>
        </div>
      </div>
    </header>
  );
};
