import React from 'react';

interface HudPanelProps {
  children: React.ReactNode;
  className?: string;
  glow?: boolean;
  cornerSize?: 'sm' | 'md' | 'lg';
  headerTitle?: string;
  headerIcon?: React.ReactNode;
  headerBadge?: string;
  headerBadgeColor?: 'cyan' | 'green' | 'violet' | 'magenta';
  headerRight?: React.ReactNode;
}

export const HudPanel: React.FC<HudPanelProps> = ({
  children,
  className = '',
  glow = false,
  cornerSize = 'md',
  headerTitle,
  headerIcon,
  headerBadge,
  headerBadgeColor = 'cyan',
  headerRight
}) => {
  const bracketSize = cornerSize === 'sm' ? 'w-2 h-2' : cornerSize === 'lg' ? 'w-4 h-4' : 'w-3 h-3';

  const badgeStyles = {
    cyan: 'bg-[#00f7ff]/10 text-[#00f7ff] border-[#00f7ff]/40',
    green: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/40',
    violet: 'bg-[#8a2be2]/10 text-[#c084fc] border-[#8a2be2]/40',
    magenta: 'bg-[#ff007f]/10 text-[#ff007f] border-[#ff007f]/40',
  }[headerBadgeColor];

  return (
    <div
      className={`relative flex flex-col rounded-2xl glass-panel ${
        glow ? 'glow-cyan-box' : 'border border-[#00f7ff]/20'
      } overflow-hidden shadow-2xl transition-all duration-300 ${className}`}
    >
      {/* 4-Corner HUD Brackets */}
      <span className={`absolute top-0 left-0 ${bracketSize} border-t-2 border-l-2 border-[#00f7ff] pointer-events-none z-20`} />
      <span className={`absolute top-0 right-0 ${bracketSize} border-t-2 border-r-2 border-[#00f7ff] pointer-events-none z-20`} />
      <span className={`absolute bottom-0 left-0 ${bracketSize} border-b-2 border-l-2 border-[#00f7ff] pointer-events-none z-20`} />
      <span className={`absolute bottom-0 right-0 ${bracketSize} border-b-2 border-r-2 border-[#00f7ff] pointer-events-none z-20`} />

      {/* Decorative Crosshairs */}
      <span className="absolute top-2 left-2 text-[8px] font-fira text-[#00f7ff]/40 pointer-events-none select-none z-10">+</span>
      <span className="absolute top-2 right-2 text-[8px] font-fira text-[#00f7ff]/40 pointer-events-none select-none z-10">+</span>

      {/* Optional Panel Header */}
      {headerTitle && (
        <div className="bg-[#030e1a]/90 px-4 py-2.5 border-b border-[#00f7ff]/20 flex items-center justify-between z-10 relative">
          <div className="flex items-center space-x-2.5">
            {headerIcon && <div className="text-[#00f7ff]">{headerIcon}</div>}
            <span className="font-orbitron text-xs font-bold text-[#e0f7fc] tracking-wider uppercase">
              {headerTitle}
            </span>
            {headerBadge && (
              <span className={`text-[10px] font-fira px-2 py-0.5 rounded border uppercase tracking-wider ${badgeStyles}`}>
                {headerBadge}
              </span>
            )}
          </div>
          {headerRight && <div className="flex items-center space-x-2">{headerRight}</div>}
        </div>
      )}

      {/* Panel Inner Content */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
};
