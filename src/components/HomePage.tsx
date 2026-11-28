import React, { useState, useEffect, useRef, useCallback } from 'react';
import { HologramVisualizer } from './HologramVisualizer';
import { HudPanel } from './HudPanel';
import {
  Mic,
  MicOff,
  Terminal,
  Video,
  Search,
  Code,
  CloudSun,
  Trash2,
  Copy,
  Check,
  Cpu,
  Zap,
  Activity,
  HardDrive,
  CornerDownLeft,
  VolumeX,
  Clock,
  MessageSquare,
  Send as SendIcon,
  FolderOpen,
  FileText,
  Power,
  ShieldAlert,
  XCircle,
  RefreshCw,
  Layers
} from 'lucide-react';
import { askGeminiWithFallback } from '../services/geminiService';
import {
  isTauri,
  speakText,
  stopSpeaking,
  routeVoiceCommand,
  confirmPendingPowerCommand,
  cancelPendingPowerCommand,
  subscribePendingPowerCommand,
  listLaunchedProcesses,
  closeLaunchedProcesses,
  getKillOnClose,
  setKillOnClose,
  type LaunchedProcessInfo,
  type PendingPowerState
} from '../services/speechService';
import { useVoiceInput } from '../hooks/useVoiceInput';

interface TerminalLogEntry {
  id: string;
  sender: 'user' | 'ai' | 'sys';
  text: string;
  time: string;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export const HomePage: React.FC = () => {
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [terminalLogs, setTerminalLogs] = useState<TerminalLogEntry[]>([
    {
      id: '1',
      sender: 'sys',
      text: isTauri
        ? '⚡ SHATHIDAR NEURAL CORE v2.5 ONLINE (TAURI DESKTOP + WINDOWS JOB OBJECT + WHISPER STT).'
        : '⚡ SHATHIDAR NEURAL CORE v2.5 ONLINE. GEMINI 2.5 FLASH + GROQ FALLBACK + VOICE ROUTER READY.',
      time: nowTime()
    }
  ]);
  const [quickInput, setQuickInput] = useState<string>('');
  const [copiedLogs, setCopiedLogs] = useState<boolean>(false);
  const [systemLoad, setSystemLoad] = useState({ cpu: 18, memory: 42, ping: 14 });
  const [pendingPower, setPendingPower] = useState<PendingPowerState | null>(null);
  const [pendingSecondsLeft, setPendingSecondsLeft] = useState<number>(0);
  const [abortableCountdown, setAbortableCountdown] = useState<boolean>(false);

  // Desktop Windows Job Object state
  const [launchedProcesses, setLaunchedProcesses] = useState<LaunchedProcessInfo[]>([]);
  const [killOnClose, setKillOnCloseState] = useState<boolean>(false);
  const [isLoadingJobs, setIsLoadingJobs] = useState<boolean>(false);

  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const abortBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalLogs]);

  useEffect(() => {
    const interval = setInterval(() => {
      setSystemLoad({
        cpu: Math.floor(Math.random() * 12) + 14,
        memory: Math.floor(Math.random() * 6) + 38,
        ping: Math.floor(Math.random() * 5) + 11
      });
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const addLog = useCallback((sender: 'user' | 'ai' | 'sys', text: string) => {
    setTerminalLogs((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, sender, text, time: nowTime() }
    ]);
  }, []);

  const refreshJobState = useCallback(async () => {
    if (!isTauri) return;
    setIsLoadingJobs(true);
    try {
      const [procs, killFlag] = await Promise.all([
        listLaunchedProcesses(),
        getKillOnClose()
      ]);
      setLaunchedProcesses(procs);
      setKillOnCloseState(killFlag);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog('sys', `⚠️ Job Object status error: ${msg}`);
    } finally {
      setIsLoadingJobs(false);
    }
  }, [addLog]);

  useEffect(() => {
    if (!isTauri) return;
    let cancelled = false;

    async function loadInitialJobs() {
      try {
        const [procs, killFlag] = await Promise.all([
          listLaunchedProcesses(),
          getKillOnClose()
        ]);
        if (!cancelled) {
          setLaunchedProcesses(procs);
          setKillOnCloseState(killFlag);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          addLog('sys', `⚠️ Job Object status error: ${msg}`);
        }
      }
    }

    void loadInitialJobs();
    return () => {
      cancelled = true;
    };
  }, [addLog]);

  const speakAndLog = useCallback(
    (msg: string) => {
      addLog('ai', `🤖 SHATHIDAR: ${msg}`);
      setIsAiSpeaking(true);
      speakText(msg, () => setIsAiSpeaking(false));
    },
    [addLog]
  );

  // Subscribe to pending power confirmation state and 10s auto-cancel notifications
  useEffect(() => {
    return subscribePendingPowerCommand((state, autoCancelledMsg) => {
      setPendingPower(state);
      if (state) {
        setPendingSecondsLeft(Math.max(1, Math.ceil((state.expiresAt - Date.now()) / 1000)));
      } else {
        setPendingSecondsLeft(0);
      }
      if (autoCancelledMsg) {
        addLog('sys', `⏱️ ${autoCancelledMsg}`);
        setIsAiSpeaking(true);
        speakText(autoCancelledMsg, () => setIsAiSpeaking(false));
      }
    });
  }, [addLog]);

  // Countdown ticker for pending confirmation
  useEffect(() => {
    if (!pendingPower) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((pendingPower.expiresAt - Date.now()) / 1000));
      setPendingSecondsLeft(remaining);
    }, 250);
    return () => clearInterval(timer);
  }, [pendingPower]);

  useEffect(() => {
    return () => {
      if (abortBannerTimerRef.current) {
        clearTimeout(abortBannerTimerRef.current);
      }
    };
  }, []);

  const showAbortBannerBriefly = useCallback(() => {
    setAbortableCountdown(true);
    if (abortBannerTimerRef.current) {
      clearTimeout(abortBannerTimerRef.current);
    }
    abortBannerTimerRef.current = setTimeout(() => {
      setAbortableCountdown(false);
    }, 6000);
  }, []);

  const handleUserVoiceInput = useCallback(
    async (text: string) => {
      const query = text.trim();
      if (!query) return;

      addLog('user', `🗣️ You: ${query}`);

      const commandResult = await routeVoiceCommand(query);
      if (commandResult.handled) {
        if (commandResult.systemAction) {
          addLog('sys', `⚙️ Command routed: [${commandResult.systemAction}]`);
          if (
            isTauri &&
            (commandResult.systemAction === 'open_file_explorer' ||
              commandResult.systemAction === 'open_notepad')
          ) {
            void refreshJobState();
          }
        } else {
          addLog('sys', '⚡ Voice command executed via HUD router.');
        }

        if (commandResult.canAbortPower) {
          showAbortBannerBriefly();
        }
        if (commandResult.systemAction === 'cancel_shutdown') {
          setAbortableCountdown(false);
        }

        speakAndLog(commandResult.reply);
        return;
      }

      addLog('sys', '⏳ Neural Processing via Gemini 2.5 Flash...');
      const aiResult = await askGeminiWithFallback(query);
      if (aiResult.fallbackReason) {
        addLog(
          'sys',
          `⚠️ Gemini fallback (${aiResult.provider.toUpperCase()}): ${aiResult.fallbackReason}`
        );
      }
      speakAndLog(aiResult.text);
    },
    [addLog, refreshJobState, showAbortBannerBriefly, speakAndLog]
  );

  const { isListening, interimText, audioLevel, toggleListening } = useVoiceInput({
    enableAudioLevel: true,
    onTranscript: handleUserVoiceInput,
    onStatusLog: (msg) => addLog('sys', msg)
  });

  const handleConfirmPowerButton = async () => {
    const res = await confirmPendingPowerCommand();
    addLog('sys', `⚠️ Confirmed desktop power action: [${res.systemAction ?? 'power'}]`);
    if (res.canAbortPower) {
      showAbortBannerBriefly();
    }
    speakAndLog(res.reply);
  };

  const handleCancelPowerButton = async () => {
    const res = await cancelPendingPowerCommand();
    setAbortableCountdown(false);
    addLog('sys', '🛑 Power command cancelled.');
    speakAndLog(res.reply);
  };

  const handleToggleKillOnClose = async () => {
    if (!isTauri) return;
    try {
      const updated = await setKillOnClose(!killOnClose);
      setKillOnCloseState(updated);
      addLog(
        'sys',
        updated
          ? '🔒 Job Object KILL_ON_JOB_CLOSE enabled: launched apps will close when SHATHIDAR exits.'
          : '🔓 Job Object KILL_ON_JOB_CLOSE disabled: launched apps stay open after SHATHIDAR exits.'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog('sys', `⚠️ Failed to toggle kill-on-close: ${msg}`);
    }
  };

  const handleCloseTrackedApps = async () => {
    if (!isTauri) return;
    try {
      const terminated = await closeLaunchedProcesses();
      addLog('sys', `🛑 Terminated ${terminated} tracked process(es) via Windows Job Object.`);
      await refreshJobState();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      addLog('sys', `⚠️ Failed to close tracked processes: ${msg}`);
    }
  };

  const handleManualCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const cmd = quickInput.trim();
    setQuickInput('');
    void handleUserVoiceInput(cmd);
  };

  const copyTerminalLogs = () => {
    const textToCopy = terminalLogs
      .map((l) => `[${l.time}] [${l.sender.toUpperCase()}] ${l.text}`)
      .join('\n');
    void navigator.clipboard.writeText(textToCopy);
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
  };

  const clearLogs = () => {
    setTerminalLogs([
      {
        id: Date.now().toString(),
        sender: 'sys',
        text: '⚡ Terminal cleared. SHATHIDAR AI neural core ready for input.',
        time: nowTime()
      }
    ]);
  };

  const handleHaltVoiceSpeaking = () => {
    stopSpeaking();
    setIsAiSpeaking(false);
  };

  const quickActions = [
    { label: 'YouTube', cmd: 'open youtube', icon: <Video className="w-3.5 h-3.5 text-red-400" /> },
    { label: 'WhatsApp', cmd: 'open whatsapp web', icon: <MessageSquare className="w-3.5 h-3.5 text-emerald-400" /> },
    { label: 'Telegram', cmd: 'open telegram web', icon: <SendIcon className="w-3.5 h-3.5 text-sky-400" /> },
    { label: 'Google', cmd: 'open google', icon: <Search className="w-3.5 h-3.5 text-blue-400" /> },
    { label: 'ChatGPT', cmd: 'open chatgpt', icon: <Code className="w-3.5 h-3.5 text-teal-400" /> },
    { label: 'Explorer', cmd: 'open file explorer', icon: <FolderOpen className="w-3.5 h-3.5 text-amber-400" /> },
    { label: 'Notepad', cmd: 'open notepad', icon: <FileText className="w-3.5 h-3.5 text-cyan-400" /> },
    { label: 'Weather', cmd: 'weather in ahmedabad', icon: <CloudSun className="w-3.5 h-3.5 text-yellow-300" /> },
    { label: 'Time', cmd: 'current time', icon: <Clock className="w-3.5 h-3.5 text-cyan-300" /> },
    { label: 'Play Music', cmd: 'play music cyberpunk synthwave', icon: <Zap className="w-3.5 h-3.5 text-purple-400" /> }
  ];

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6">
      {/* Real-time Telemetry Status Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-2.5 rounded-xl glass-panel border border-[#00f7ff]/20 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Cpu className="w-4 h-4 text-[#00f7ff]" />
            <span className="text-xs font-rajdhani text-[#7ba3bc]">CPU LOAD</span>
          </div>
          <span className="font-fira text-xs font-bold text-[#e0f7fc]">{systemLoad.cpu}%</span>
        </div>

        <div className="p-2.5 rounded-xl glass-panel border border-[#00f7ff]/20 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <HardDrive className="w-4 h-4 text-[#8a2be2]" />
            <span className="text-xs font-rajdhani text-[#7ba3bc]">RAM BUFFER</span>
          </div>
          <span className="font-fira text-xs font-bold text-purple-300">{systemLoad.memory}%</span>
        </div>

        <div className="p-2.5 rounded-xl glass-panel border border-[#00f7ff]/20 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-rajdhani text-[#7ba3bc]">LATENCY</span>
          </div>
          <span className="font-fira text-xs font-bold text-emerald-400">{systemLoad.ping} ms</span>
        </div>

        <div className="p-2.5 rounded-xl glass-panel border border-[#00f7ff]/20 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Zap className="w-4 h-4 text-[#ff007f]" />
            <span className="text-xs font-rajdhani text-[#7ba3bc]">NEURAL CORE</span>
          </div>
          <span className="font-fira text-xs font-bold text-[#00f7ff]">GEMINI 2.5</span>
        </div>
      </div>

      {/* Hologram Visualizer Display with Live Audio Waveforms */}
      <HologramVisualizer
        isListening={isListening}
        audioLevel={audioLevel}
        isSpeaking={isAiSpeaking}
      />

      {/* Shutdown / Restart Confirmation HUD Banner */}
      {(pendingPower || abortableCountdown) && (
        <div className="rounded-2xl border border-[#ff007f]/60 bg-[#1a0514]/90 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-[0_0_25px_rgba(255,0,127,0.25)]">
          <div className="flex items-center space-x-3">
            <ShieldAlert className="w-6 h-6 text-[#ff007f] animate-pulse shrink-0" />
            <div>
              <p className="font-orbitron text-xs sm:text-sm font-bold text-[#ff007f] uppercase tracking-wider">
                {pendingPower
                  ? `Confirm PC ${pendingPower.action === 'restart' ? 'Restart' : 'Shutdown'} (${pendingSecondsLeft}s)`
                  : 'System Power Countdown Active (5s)'}
              </p>
              <p className="font-rajdhani text-xs sm:text-sm text-[#e0f7fc]">
                {pendingPower
                  ? `Say "CONFIRM" to ${pendingPower.action === 'restart' ? 'restart' : 'shut down'} in 5 seconds, or "CANCEL" to abort.`
                  : 'Windows shutdown/restart scheduled. Click Abort (shutdown /a) or say "CANCEL" immediately.'}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {pendingPower && (
              <button
                type="button"
                onClick={() => void handleConfirmPowerButton()}
                className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#ff007f] hover:bg-[#ff2693] text-white font-orbitron text-xs font-bold shadow-[0_0_15px_rgba(255,0,127,0.5)] transition cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" />
                <span>CONFIRM</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCancelPowerButton()}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#030e1a] hover:bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/50 font-orbitron text-xs font-bold transition cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{pendingPower ? 'CANCEL' : 'ABORT (shutdown /a)'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Voice HUD Trigger & Quick Launch Bar */}
      <HudPanel className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={toggleListening}
                className={`flex items-center justify-center space-x-3 px-7 py-3.5 rounded-xl font-orbitron text-sm font-bold tracking-wider transition-all duration-300 ${
                  isListening
                    ? 'bg-gradient-to-r from-red-600 to-rose-500 text-white shadow-[0_0_30px_#ff007f] animate-pulse border border-red-400 cursor-pointer'
                    : 'glow-button text-black cursor-pointer'
                }`}
              >
                {isListening ? (
                  <MicOff className="w-5 h-5 animate-bounce" />
                ) : (
                  <Mic className="w-5 h-5 text-[#01060d]" />
                )}
                <span>{isListening ? 'HALT LISTENING' : 'ACTIVATE VOICE HUD'}</span>
              </button>

              {isAiSpeaking && (
                <button
                  type="button"
                  onClick={handleHaltVoiceSpeaking}
                  title="Silence AI Voice"
                  className="flex items-center space-x-1.5 px-3.5 py-3 rounded-xl bg-purple-950/60 hover:bg-purple-900 border border-purple-500/50 text-purple-300 font-orbitron text-xs transition cursor-pointer"
                >
                  <VolumeX className="w-4 h-4 text-purple-400 animate-pulse" />
                  <span>MUTE</span>
                </button>
              )}
            </div>

            <span className="text-xs font-rajdhani text-[#7ba3bc]">
              {isListening
                ? isTauri
                  ? 'Recording for Groq Whisper STT — click HALT LISTENING when finished...'
                  : 'Speak your command now (e.g. "open youtube", "open file explorer", "shutdown pc")...'
                : 'Click button to talk or execute quick HUD commands below'}
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2 pt-2 border-t border-[#00f7ff]/10">
            <span className="text-[11px] font-fira text-[#7ba3bc] uppercase tracking-wider mr-1">
              Shortcuts:
            </span>
            {quickActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => void handleUserVoiceInput(action.cmd)}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-rajdhani font-semibold bg-[#030e1a]/90 text-[#e0f7fc] hover:text-[#00f7ff] border border-[#00f7ff]/25 hover:border-[#00f7ff]/70 hover:shadow-[0_0_12px_rgba(0,247,255,0.3)] transition-all cursor-pointer"
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      </HudPanel>

      {/* Windows Job Object Process Control Panel (shown in Tauri Desktop) */}
      {isTauri && (
        <HudPanel
          headerTitle="Desktop Process Control (Job Object)"
          headerIcon={<Layers className="w-4 h-4" />}
          headerBadge={`${launchedProcesses.length} Tracked`}
          headerBadgeColor="violet"
          headerRight={
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => void refreshJobState()}
                disabled={isLoadingJobs}
                title="Refresh tracked processes"
                className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#030e1a] border border-[#00f7ff]/30 text-[#00f7ff] hover:bg-[#00f7ff]/15 font-fira text-[11px] transition cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingJobs ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCloseTrackedApps()}
                disabled={launchedProcesses.length === 0}
                className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#ff007f]/15 hover:bg-[#ff007f]/30 text-[#ff85c0] border border-[#ff007f]/40 font-fira text-[11px] disabled:opacity-40 transition cursor-pointer"
              >
                <XCircle className="w-3 h-3" />
                <span>Close Tracked</span>
              </button>
            </div>
          }
        >
          <div className="p-4 space-y-3 bg-[#010812]/90">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#00f7ff]/15">
              <div>
                <p className="font-orbitron text-xs font-bold text-[#e0f7fc]">
                  Kill Launched Apps on SHATHIDAR Exit
                </p>
                <p className="font-rajdhani text-xs text-[#7ba3bc]">
                  Default OFF: apps opened by voice remain running after SHATHIDAR closes. Enable to bind <code className="text-[#00f7ff]">JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE</code>.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={killOnClose}
                onClick={() => void handleToggleKillOnClose()}
                className={`px-3.5 py-1.5 rounded-xl font-orbitron text-xs font-bold border transition cursor-pointer shrink-0 ${
                  killOnClose
                    ? 'bg-[#ff007f]/25 text-[#ff85c0] border-[#ff007f] shadow-[0_0_12px_rgba(255,0,127,0.3)]'
                    : 'bg-[#030e1a] text-[#00f7ff] border-[#00f7ff]/40 hover:border-[#00f7ff]'
                }`}
              >
                {killOnClose ? 'KILL ON EXIT: ON' : 'KILL ON EXIT: OFF'}
              </button>
            </div>

            {launchedProcesses.length === 0 ? (
              <p className="font-fira text-xs text-[#7ba3bc]">
                No active child processes currently assigned to the Windows Job Object.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {launchedProcesses.map((proc) => (
                  <div
                    key={proc.pid}
                    className="p-2.5 rounded-xl bg-[#030e1a] border border-[#00f7ff]/20 flex items-center justify-between text-xs font-fira"
                  >
                    <div>
                      <span className="text-[#e0f7fc] font-semibold">{proc.name}</span>
                      <span className="text-[#7ba3bc] ml-2">PID {proc.pid}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] border ${
                        proc.alive
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          : 'bg-gray-800 text-gray-400 border-gray-700'
                      }`}
                    >
                      {proc.alive ? 'RUNNING' : 'EXITED'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </HudPanel>
      )}

      {/* Animated Typing Terminal Log */}
      <HudPanel
        headerTitle="Autonomous System Terminal"
        headerIcon={<Terminal className="w-4 h-4" />}
        headerBadge="Live Log"
        headerBadgeColor="cyan"
        headerRight={
          <div className="flex items-center space-x-2">
            {isAiSpeaking && (
              <button
                type="button"
                onClick={handleHaltVoiceSpeaking}
                title="Stop AI Speech"
                className="p-1 rounded text-purple-400 hover:text-purple-200 transition cursor-pointer"
              >
                <VolumeX className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={copyTerminalLogs}
              title="Copy all logs"
              className="p-1 rounded text-[#7ba3bc] hover:text-[#00f7ff] transition cursor-pointer"
            >
              {copiedLogs ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={clearLogs}
              title="Clear terminal"
              className="p-1 rounded text-[#7ba3bc] hover:text-[#ff007f] transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div className="p-4 sm:p-5 h-[340px] overflow-y-auto font-fira text-sm space-y-3 bg-[#010812]/95 border-t border-[#00f7ff]/10">
          {terminalLogs.map((log) => (
            <div
              key={log.id}
              className={`p-3 rounded-xl transition-all duration-200 ${
                log.sender === 'user'
                  ? 'bg-cyan-950/40 text-cyan-200 border-l-2 border-[#00f7ff] shadow-[0_0_10px_rgba(0,247,255,0.1)]'
                  : log.sender === 'ai'
                  ? 'bg-[#041220]/90 text-[#e0f7fc] border-l-2 border-emerald-400'
                  : 'bg-[#020b14]/50 text-[#7ba3bc] text-xs border-l-2 border-[#8a2be2]/60'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-[#7ba3bc] mb-1 font-rajdhani border-b border-gray-800/50 pb-1">
                <span className="uppercase font-orbitron font-bold">
                  {log.sender === 'user'
                    ? 'USER COMMAND'
                    : log.sender === 'ai'
                    ? 'SHATHIDAR AI'
                    : 'SYSTEM TELEMETRY'}
                </span>
                <span className="font-fira">{log.time}</span>
              </div>
              <pre className="whitespace-pre-wrap font-fira text-xs sm:text-sm leading-relaxed">
                {log.text}
              </pre>
            </div>
          ))}

          {interimText && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs italic animate-pulse flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              <span>🎤 {interimText}</span>
              <span className="cursor-blink">▋</span>
            </div>
          )}

          <div ref={logsEndRef} />
        </div>

        <form
          onSubmit={handleManualCommandSubmit}
          className="p-3 bg-[#030e1a] border-t border-[#00f7ff]/20 flex items-center space-x-2"
        >
          <div className="text-[#00f7ff] font-fira text-xs pl-2 font-bold select-none">&gt;</div>
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Type voice/system command or prompt (e.g. 'open notepad', 'shutdown pc', 'explain closures')..."
            className="flex-1 bg-transparent text-[#e0f7fc] placeholder-gray-500 font-fira text-xs sm:text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickInput.trim()}
            className="px-3.5 py-1.5 rounded-lg bg-[#00f7ff]/15 hover:bg-[#00f7ff]/30 text-[#00f7ff] font-orbitron text-xs font-semibold flex items-center space-x-1 border border-[#00f7ff]/40 disabled:opacity-30 transition cursor-pointer"
          >
            <span>EXEC</span>
            <CornerDownLeft className="w-3 h-3" />
          </button>
        </form>
      </HudPanel>
    </div>
  );
};
