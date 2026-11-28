import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export type DesktopSystemAction =
  | 'open_file_explorer'
  | 'open_notepad'
  | 'shutdown_pc'
  | 'restart_pc'
  | 'cancel_shutdown';

export interface DesktopSystemCommandResult {
  ok: boolean;
  message: string;
}

export interface LaunchedProcessInfo {
  pid: number;
  name: string;
  action: string;
  launchedAtMs: number;
  alive: boolean;
}

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
    webkitAudioContext?: typeof AudioContext;
  }
}

export type PendingPowerAction = 'shutdown' | 'restart';

export interface PendingPowerState {
  action: PendingPowerAction;
  expiresAt: number;
}

export interface CommandResult {
  handled: boolean;
  reply: string;
  pendingPower?: PendingPowerState | null;
  systemAction?: DesktopSystemAction;
  canAbortPower?: boolean;
}

const CONFIRM_TIMEOUT_MS = 10_000;

let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

let pendingPowerState: PendingPowerState | null = null;
let pendingPowerTimer: ReturnType<typeof setTimeout> | null = null;
let scheduledPowerTimer: ReturnType<typeof setTimeout> | null = null;
let powerScheduledActive = false;

type PendingPowerListener = (state: PendingPowerState | null, autoCancelledMsg?: string) => void;
const pendingPowerListeners = new Set<PendingPowerListener>();

function notifyPendingPowerListeners(autoCancelledMsg?: string) {
  pendingPowerListeners.forEach((listener) => listener(pendingPowerState, autoCancelledMsg));
}

export function subscribePendingPowerCommand(listener: PendingPowerListener): () => void {
  pendingPowerListeners.add(listener);
  listener(pendingPowerState);
  return () => {
    pendingPowerListeners.delete(listener);
  };
}

function clearPendingPowerTimer() {
  if (pendingPowerTimer) {
    clearTimeout(pendingPowerTimer);
    pendingPowerTimer = null;
  }
}

function setPendingPower(action: PendingPowerAction): PendingPowerState {
  clearPendingPowerTimer();
  const state: PendingPowerState = {
    action,
    expiresAt: Date.now() + CONFIRM_TIMEOUT_MS
  };
  pendingPowerState = state;
  pendingPowerTimer = setTimeout(() => {
    const expiredAction = pendingPowerState?.action;
    pendingPowerState = null;
    pendingPowerTimer = null;
    const label = expiredAction === 'restart' ? 'restart' : 'shutdown';
    notifyPendingPowerListeners(
      `Pending PC ${label} confirmation timed out and was auto-cancelled after 10 seconds.`
    );
  }, CONFIRM_TIMEOUT_MS);
  notifyPendingPowerListeners();
  return state;
}

function clearPendingPower() {
  clearPendingPowerTimer();
  pendingPowerState = null;
  notifyPendingPowerListeners();
}

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const voices = window.speechSynthesis.getVoices();
    if (voices && voices.length > 0) {
      cachedVoices = voices;
    }
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    loadVoices();
  };
  loadVoices();
}

/**
 * Returns the highest quality female / girl voice available on the user's OS / Browser
 */
export function getBestGirlVoice(): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  if (!voices || voices.length === 0) return null;

  const msFemalePriority = [
    'Microsoft Jenny Online',
    'Microsoft Aria Online',
    'Microsoft Jenny',
    'Microsoft Aria',
    'Microsoft Zira',
    'Microsoft Sonia',
    'Microsoft Libby',
    'Microsoft Susan',
    'Microsoft Hazel',
    'Microsoft Mia'
  ];
  for (const name of msFemalePriority) {
    const found = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (found) return found;
  }

  const googleFemalePriority = [
    'Google UK English Female',
    'Google US English',
    'en-US-Standard-C',
    'en-US-Standard-E',
    'en-US-Standard-F',
    'en-US-Wavenet-C',
    'en-US-Wavenet-F'
  ];
  for (const name of googleFemalePriority) {
    const found = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (found) return found;
  }

  const appleFemalePriority = [
    'Samantha (Enhanced)',
    'Samantha',
    'Victoria',
    'Karen',
    'Moira',
    'Tessa',
    'Fiona',
    'Siri'
  ];
  for (const name of appleFemalePriority) {
    const found = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (found) return found;
  }

  const genericFemale = voices.find(
    (v) =>
      /female|woman|girl|zira|samantha|aria|jenny|victoria|karen|salli|joanna|ivy|kendra|kimberly/i.test(v.name) &&
      (v.lang.startsWith('en') || v.lang === '')
  );
  if (genericFemale) return genericFemale;

  const englishVoice = voices.find((v) => v.lang.startsWith('en'));
  return englishVoice || voices[0] || null;
}

/**
 * Play a high-tech crystal AI chime before speaking
 */
export function playCyberChime() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const now = audioCtx.currentTime;

    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(783.99, now);
    osc1.frequency.exponentialRampToValueAtTime(880.0, now + 0.08);
    gain1.gain.setValueAtTime(0.1, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc1.connect(gain1);
    gain1.connect(audioCtx.destination);
    osc1.start(now);
    osc1.stop(now + 0.16);

    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, now + 0.07);
    osc2.frequency.exponentialRampToValueAtTime(1318.51, now + 0.18);
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(0.12, now + 0.07);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc2.connect(gain2);
    gain2.connect(audioCtx.destination);
    osc2.start(now + 0.07);
    osc2.stop(now + 0.28);
  } catch {
    // Non-critical audio feedback fallback
  }
}

/**
 * Strip Markdown symbols so TTS reads natural prose cleanly without reading asterisks or hashes aloud.
 */
export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code snippet provided on screen. ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^[-:|\s]{3,}$/gm, ' ')
    .replace(/(\*\*|__|~~|\*|_)/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Speak text with tuned girl / female AI assistant voice
 */
export function speakText(text: string, onEnd?: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    console.warn('Web Speech Synthesis not supported in this browser.');
    onEnd?.();
    return;
  }

  playCyberChime();

  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch (e) {
    console.warn('Speech synthesis reset:', e);
  }

  const cleanText = stripMarkdownForSpeech(text);
  if (!cleanText) {
    onEnd?.();
    return;
  }

  setTimeout(() => {
    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      activeUtterance = utterance;

      const girlVoice = getBestGirlVoice();
      if (girlVoice) {
        utterance.voice = girlVoice;
      }

      utterance.pitch = 1.14;
      utterance.rate = 1.02;
      utterance.volume = 1.0;

      utterance.onend = () => {
        activeUtterance = null;
        onEnd?.();
      };

      utterance.onerror = (e) => {
        activeUtterance = null;
        console.warn('Speech synthesis playback error:', e);
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      activeUtterance = null;
      console.error('Speech synthesis speak error:', err);
      onEnd?.();
    }
  }, 40);
}

export function stopSpeaking() {
  if (activeUtterance) {
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

/**
 * Safely open an external URL via Tauri plugin-opener on desktop, or window.open in the browser.
 */
export function openExternalUrl(url: string) {
  if (isTauri) {
    void openUrl(url).catch((err: unknown) => {
      console.warn('Tauri openUrl failed, falling back to window.open:', err);
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function runDesktopSystemAction(
  action: DesktopSystemAction
): Promise<DesktopSystemCommandResult> {
  if (!isTauri) {
    return {
      ok: false,
      message: 'This command only works in the desktop app'
    };
  }

  try {
    const message = await invoke<string>('run_system_action', { action });
    return { ok: true, message };
  } catch (err: unknown) {
    const message =
      typeof err === 'string'
        ? err
        : err instanceof Error
        ? err.message
        : 'Desktop system command failed.';
    return { ok: false, message };
  }
}

export async function listLaunchedProcesses(): Promise<LaunchedProcessInfo[]> {
  if (!isTauri) return [];
  return invoke<LaunchedProcessInfo[]>('list_launched_processes');
}

export async function closeLaunchedProcesses(): Promise<number> {
  if (!isTauri) return 0;
  return invoke<number>('close_launched_processes');
}

export async function getKillOnClose(): Promise<boolean> {
  if (!isTauri) return false;
  return invoke<boolean>('get_kill_on_close');
}

export async function setKillOnClose(enabled: boolean): Promise<boolean> {
  if (!isTauri) return false;
  return invoke<boolean>('set_kill_on_close', { enabled });
}

/**
 * Normalize transcript by lowercasing, stripping punctuation and conversational filler words.
 */
export function normalizeVoiceTranscript(transcript: string): string {
  return transcript
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}]/g, ' ')
    .replace(/\b(hey|hi|hello|ok|okay|please|jarvis|shathidar|kindly|could you|can you|would you)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function confirmPendingPowerCommand(): Promise<CommandResult> {
  if (!pendingPowerState) {
    return {
      handled: true,
      reply: 'There is no pending shutdown or restart confirmation.'
    };
  }

  const action = pendingPowerState.action;
  clearPendingPower();

  if (!isTauri) {
    return {
      handled: true,
      reply: 'This command only works in the desktop app'
    };
  }

  const tauriAction: DesktopSystemAction = action === 'shutdown' ? 'shutdown_pc' : 'restart_pc';
  const res = await runDesktopSystemAction(tauriAction);
  if (!res.ok) {
    return {
      handled: true,
      reply: res.message,
      systemAction: tauriAction
    };
  }

  powerScheduledActive = true;
  if (scheduledPowerTimer) {
    clearTimeout(scheduledPowerTimer);
  }
  scheduledPowerTimer = setTimeout(() => {
    powerScheduledActive = false;
    scheduledPowerTimer = null;
  }, 6000);

  return {
    handled: true,
    reply: res.message,
    systemAction: tauriAction,
    canAbortPower: true
  };
}

export async function cancelPendingPowerCommand(): Promise<CommandResult> {
  if (pendingPowerState) {
    const label = pendingPowerState.action === 'restart' ? 'restart' : 'shutdown';
    clearPendingPower();
    return {
      handled: true,
      reply: `PC ${label} cancelled.`
    };
  }

  if (powerScheduledActive || isTauri) {
    const res = await runDesktopSystemAction('cancel_shutdown');
    powerScheduledActive = false;
    if (scheduledPowerTimer) {
      clearTimeout(scheduledPowerTimer);
      scheduledPowerTimer = null;
    }
    return {
      handled: true,
      reply: res.message,
      systemAction: 'cancel_shutdown'
    };
  }

  return {
    handled: true,
    reply: 'No active shutdown or restart to cancel.'
  };
}

/**
 * Voice & quick-command router.
 * Returns `{ handled, reply }` so unmatched transcripts fall through to AI chat.
 */
export async function routeVoiceCommand(transcript: string): Promise<CommandResult> {
  const normalized = normalizeVoiceTranscript(transcript);
  if (!normalized) {
    return { handled: false, reply: '' };
  }

  // 1. Pending power confirmation takes priority for "confirm" / "cancel"
  if (pendingPowerState) {
    if (/^(confirm|yes|yes confirm|proceed|do it|ok confirm)$/.test(normalized) || /\bconfirm\b/.test(normalized)) {
      return confirmPendingPowerCommand();
    }
    if (/^(cancel|no|abort|stop|nevermind|never mind)$/.test(normalized) || /\b(cancel|abort)\b/.test(normalized)) {
      return cancelPendingPowerCommand();
    }
  }

  // Active 5-second Windows shutdown abort command
  if (
    /\b(cancel|abort|stop)\s+(shutdown|restart|reboot|power off)\b/.test(normalized) ||
    (powerScheduledActive && /\b(cancel|abort|stop)\b/.test(normalized))
  ) {
    return cancelPendingPowerCommand();
  }

  // 2. Web URL launch commands
  if (/\b(open|launch|start|go to|show)\b.*\byoutube\b/.test(normalized) || normalized === 'youtube') {
    const reply = 'Opening YouTube.';
    openExternalUrl('https://www.youtube.com');
    return { handled: true, reply };
  }

  if (
    /\b(open|launch|start|go to|show)\b.*\bwhatsapp(\s+web)?\b/.test(normalized) ||
    normalized === 'whatsapp' ||
    normalized === 'whatsapp web'
  ) {
    const reply = 'Opening WhatsApp Web.';
    openExternalUrl('https://web.whatsapp.com');
    return { handled: true, reply };
  }

  if (
    /\b(open|launch|start|go to|show)\b.*\btelegram(\s+web)?\b/.test(normalized) ||
    normalized === 'telegram' ||
    normalized === 'telegram web'
  ) {
    const reply = 'Opening Telegram Web.';
    openExternalUrl('https://web.telegram.org');
    return { handled: true, reply };
  }

  if (/\b(open|launch|start|go to|show)\b.*\bgoogle\b/.test(normalized) || normalized === 'google') {
    const reply = 'Opening Google search.';
    openExternalUrl('https://www.google.com');
    return { handled: true, reply };
  }

  if (/\b(open|launch|start|go to|show)\b.*\b(chatgpt|chat gpt)\b/.test(normalized) || normalized === 'chatgpt') {
    const reply = 'Opening ChatGPT console.';
    openExternalUrl('https://chatgpt.com');
    return { handled: true, reply };
  }

  if (/\bplay\s+(song|music|track)\b/.test(normalized)) {
    const song = normalized.replace(/\bplay\s+(song|music|track)\b/, '').trim() || 'synthwave cyberpunk mix';
    const reply = `Playing ${song} on YouTube.`;
    openExternalUrl(`https://www.youtube.com/results?search_query=${encodeURIComponent(song)}`);
    return { handled: true, reply };
  }

  // 3. Desktop-only system commands (Tauri Rust allowlist + Job Object control)
  if (/\b(open|launch|start|show)\b.*\b(file\s*explorer|explorer|files)\b/.test(normalized) || normalized === 'file explorer') {
    const res = await runDesktopSystemAction('open_file_explorer');
    return {
      handled: true,
      reply: res.message,
      systemAction: 'open_file_explorer'
    };
  }

  if (
    /\b(open|launch|start|show)\b.*\b(notepad|note\s*pad|notebook)\b/.test(normalized) ||
    normalized === 'notepad' ||
    normalized === 'notebook'
  ) {
    const res = await runDesktopSystemAction('open_notepad');
    return {
      handled: true,
      reply: res.message,
      systemAction: 'open_notepad'
    };
  }

  if (/\b(shut\s*down|shutdown|power\s*off)\b(\s+(my\s+)?(pc|computer|system|laptop))?/.test(normalized)) {
    if (!isTauri) {
      return { handled: true, reply: 'This command only works in the desktop app' };
    }
    const state = setPendingPower('shutdown');
    return {
      handled: true,
      reply: 'Say CONFIRM to shut down in 5 seconds, or CANCEL.',
      pendingPower: state,
      systemAction: 'shutdown_pc'
    };
  }

  if (/\b(restart|reboot)\b(\s+(my\s+)?(pc|computer|system|laptop))?/.test(normalized)) {
    if (!isTauri) {
      return { handled: true, reply: 'This command only works in the desktop app' };
    }
    const state = setPendingPower('restart');
    return {
      handled: true,
      reply: 'Say CONFIRM to restart in 5 seconds, or CANCEL.',
      pendingPower: state,
      systemAction: 'restart_pc'
    };
  }

  // 4. Built-in HUD telemetry / info commands
  if (/\bweather\b/.test(normalized)) {
    return {
      handled: true,
      reply: 'The weather in Ahmedabad is currently sunny and clear with a temperature of 32 degrees Celsius.'
    };
  }

  if (
    normalized === 'time' ||
    /\b(what|current|tell me the)\s+time\b/.test(normalized) ||
    /\btime is it\b/.test(normalized)
  ) {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return {
      handled: true,
      reply: `The current system time is ${now}.`
    };
  }

  if (
    normalized === 'date' ||
    /\b(what|today s|todays|current)\s+date\b/.test(normalized) ||
    /\bwhat day is today\b/.test(normalized)
  ) {
    const today = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
    return {
      handled: true,
      reply: `Today is ${today}.`
    };
  }

  if (/\b(who are you|your name|introduce yourself)\b/.test(normalized)) {
    return {
      handled: true,
      reply: 'I am SHATHIDAR AI, your cyberpunk neural HUD assistant and software engineering companion.'
    };
  }

  if (/\b(system status|core status|diagnostics status)\b/.test(normalized)) {
    return {
      handled: true,
      reply: 'All neural cores, audio synthesizers, and telemetry matrices are running at optimal capacity.'
    };
  }

  return { handled: false, reply: '' };
}
