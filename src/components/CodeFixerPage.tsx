import React, { useState, useMemo, useRef } from 'react';
import { diffLines, type Change } from 'diff';
import { Highlight, themes } from 'prism-react-renderer';
import { HudPanel } from './HudPanel';
import {
  Wrench,
  Sparkles,
  Copy,
  Check,
  Code2,
  AlertTriangle,
  Play,
  FileCode,
  ArrowRightLeft,
  Volume2,
  VolumeX,
  RotateCcw,
  Download,
  GitCompare,
  ShieldAlert,
  Info,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import {
  analyzeAndFixCodeWithGemini,
  type AIProvider,
  type CodeFixResult,
  type IssueSeverity
} from '../services/geminiService';
import { speakText, stopSpeaking } from '../services/speechService';

interface LanguageOption {
  id: string;
  label: string;
  ext: string;
  prismLang: string;
}

const MAX_INPUT_CHARS = 25_000;

const LANGUAGES: LanguageOption[] = [
  { id: 'python', label: 'Python', ext: 'py', prismLang: 'python' },
  { id: 'javascript', label: 'JavaScript', ext: 'js', prismLang: 'javascript' },
  { id: 'typescript', label: 'TypeScript / React', ext: 'tsx', prismLang: 'tsx' },
  { id: 'cpp', label: 'C++', ext: 'cpp', prismLang: 'cpp' },
  { id: 'c', label: 'C', ext: 'c', prismLang: 'c' },
  { id: 'java', label: 'Java', ext: 'java', prismLang: 'java' },
  { id: 'csharp', label: 'C#', ext: 'cs', prismLang: 'csharp' },
  { id: 'php', label: 'PHP', ext: 'php', prismLang: 'php' },
  { id: 'go', label: 'Go', ext: 'go', prismLang: 'go' },
  { id: 'rust', label: 'Rust', ext: 'rs', prismLang: 'rust' },
  { id: 'sql', label: 'SQL', ext: 'sql', prismLang: 'sql' },
  { id: 'html', label: 'HTML / CSS', ext: 'html', prismLang: 'markup' }
];

interface DiagnosticRun {
  originalCode: string;
  result: CodeFixResult;
  provider: AIProvider;
  retriedInvalidJson: boolean;
}

interface DiffLineRow {
  type: 'context' | 'added' | 'removed';
  oldLineNo: number | null;
  newLineNo: number | null;
  text: string;
}

interface SideBySideRow {
  leftLineNo: number | null;
  leftText: string;
  leftType: 'context' | 'removed' | 'empty';
  rightLineNo: number | null;
  rightText: string;
  rightType: 'context' | 'added' | 'empty';
}

function buildInlineDiffRows(changes: Change[]): DiffLineRow[] {
  const rows: DiffLineRow[] = [];
  let oldLine = 1;
  let newLine = 1;

  for (const part of changes) {
    const rawLines = part.value.split('\n');
    if (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') {
      rawLines.pop();
    }

    for (const lineText of rawLines) {
      if (part.added) {
        rows.push({ type: 'added', oldLineNo: null, newLineNo: newLine++, text: lineText });
      } else if (part.removed) {
        rows.push({ type: 'removed', oldLineNo: oldLine++, newLineNo: null, text: lineText });
      } else {
        rows.push({ type: 'context', oldLineNo: oldLine++, newLineNo: newLine++, text: lineText });
      }
    }
  }

  return rows;
}

function buildSideBySideRows(changes: Change[]): SideBySideRow[] {
  const rows: SideBySideRow[] = [];
  let oldLine = 1;
  let newLine = 1;
  let i = 0;

  const splitLines = (val: string) => {
    const arr = val.split('\n');
    if (arr.length > 0 && arr[arr.length - 1] === '') arr.pop();
    return arr;
  };

  while (i < changes.length) {
    const current = changes[i];
    const next = changes[i + 1];

    if (current.removed && next?.added) {
      const removedLines = splitLines(current.value);
      const addedLines = splitLines(next.value);
      const maxLen = Math.max(removedLines.length, addedLines.length);

      for (let k = 0; k < maxLen; k += 1) {
        const hasLeft = k < removedLines.length;
        const hasRight = k < addedLines.length;
        rows.push({
          leftLineNo: hasLeft ? oldLine++ : null,
          leftText: hasLeft ? removedLines[k] : '',
          leftType: hasLeft ? 'removed' : 'empty',
          rightLineNo: hasRight ? newLine++ : null,
          rightText: hasRight ? addedLines[k] : '',
          rightType: hasRight ? 'added' : 'empty'
        });
      }
      i += 2;
      continue;
    }

    const lines = splitLines(current.value);
    for (const lineText of lines) {
      if (current.removed) {
        rows.push({
          leftLineNo: oldLine++,
          leftText: lineText,
          leftType: 'removed',
          rightLineNo: null,
          rightText: '',
          rightType: 'empty'
        });
      } else if (current.added) {
        rows.push({
          leftLineNo: null,
          leftText: '',
          leftType: 'empty',
          rightLineNo: newLine++,
          rightText: lineText,
          rightType: 'added'
        });
      } else {
        rows.push({
          leftLineNo: oldLine++,
          leftText: lineText,
          leftType: 'context',
          rightLineNo: newLine++,
          rightText: lineText,
          rightType: 'context'
        });
      }
    }
    i += 1;
  }

  return rows;
}

export const CodeFixerPage: React.FC = () => {
  const [inputCode, setInputCode] = useState<string>('');
  const [diagnostic, setDiagnostic] = useState<DiagnosticRun | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCopiedCode, setIsCopiedCode] = useState<boolean>(false);
  const [isSpeakingAnalysis, setIsSpeakingAnalysis] = useState<boolean>(false);
  const [selectedLang, setSelectedLang] = useState<string>('python');
  const [outputTab, setOutputTab] = useState<'issues' | 'code' | 'diff'>('issues');
  const [diffMode, setDiffMode] = useState<'side-by-side' | 'inline'>('side-by-side');

  const userManuallyPickedLangRef = useRef<boolean>(false);

  const presets = [
    {
      label: 'Python Bug',
      lang: 'python',
      code: `def calculate_average(numbers):\n    total = 0\n    for n in numbers\n        total += n\n    return total / len(numbers)\n\nprint(calculate_average([]))`
    },
    {
      label: 'React Hook Bug',
      lang: 'typescript',
      code: `import { useState, useEffect } from 'react';\n\nfunction UserProfile({ userId }: { userId: string }) {\n  const [user, setUser] = useState<any>(null);\n  \n  useEffect(() => {\n    fetch(\`/api/users/\${userId}\`)\n      .then(res => res.json())\n      .then(data => setUser(data));\n  }); // Missing dependency array!\n\n  return <div>{user.name}</div>;\n}`
    },
    {
      label: 'Async JS Bug',
      lang: 'javascript',
      code: `async function loadData() {\n  const res = fetch('https://api.example.com/data');\n  const json = res.json(); // Missing await!\n  console.log(json.items);\n}`
    },
    {
      label: 'Java NullPointer',
      lang: 'java',
      code: `public class StringProcessor {\n    public static int getLength(String str) {\n        return str.trim().length(); // Unchecked null reference\n    }\n    public static void main(String[] args) {\n        System.out.println(getLength(null));\n    }\n}`
    },
    {
      label: 'C++ Memory Leak',
      lang: 'cpp',
      code: `#include <iostream>\n\nvoid processData() {\n    int* buffer = new int[1024];\n    buffer[0] = 42;\n    std::cout << "Buffer: " << buffer[0] << std::endl;\n    // Missing delete[] buffer;\n}\n\nint main() {\n    processData();\n    return 0;\n}`
    },
    {
      label: 'SQL Injection',
      lang: 'sql',
      code: `-- Vulnerable dynamic SQL query string concatenation\nSELECT * FROM users WHERE username = 'admin' AND password = '' OR '1'='1';`
    }
  ];

  const autoDetectLanguage = (code: string, fallback: string): string => {
    if (/import\s+React|useState|useEffect|interface\s+\w+|:\s*(string|number|boolean)\b|<\/?[A-Z]\w*/i.test(code)) {
      return 'typescript';
    }
    if (/def\s+\w+\(|import\s+\w+|print\(|elif\s+/m.test(code)) return 'python';
    if (/#include\s*<|std::|cout\s*<<|nullptr/i.test(code)) return 'cpp';
    if (/#include\s*<stdio\.h>|printf\s*\(/i.test(code)) return 'c';
    if (/public\s+class\s+|System\.out\.println|public\s+static\s+void\s+main/i.test(code)) return 'java';
    if (/<\?php|\$\w+\s*=/i.test(code)) return 'php';
    if (/SELECT\s+.*FROM|INSERT\s+INTO|CREATE\s+TABLE/i.test(code)) return 'sql';
    if (/func\s+\w+\(.*\)\s*\{|package\s+\w+/i.test(code)) return 'go';
    if (/fn\s+\w+\(.*\)|let\s+mut\s+|impl\s+/i.test(code)) return 'rust';
    if (/using\s+System;|namespace\s+\w+|Console\.WriteLine/i.test(code)) return 'csharp';
    if (/<!DOCTYPE\s+html>|<html|<div|<style>/i.test(code)) return 'html';
    if (/const\s+|let\s+|function\s*\(|console\.log|async\s+function/i.test(code)) return 'javascript';
    return fallback;
  };

  const handleCodeChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInputCode(val);
    setErrorMsg(null);

    if (!val.trim()) {
      userManuallyPickedLangRef.current = false;
      return;
    }

    if (!userManuallyPickedLangRef.current && val.length > 15) {
      const detected = autoDetectLanguage(val, selectedLang);
      if (detected !== selectedLang) {
        setSelectedLang(detected);
      }
    }
  };

  const handleLanguageSelect = (langId: string) => {
    userManuallyPickedLangRef.current = true;
    setSelectedLang(langId);
  };

  const handleAnalyzeAndFix = async () => {
    if (isLoading) return;

    if (!inputCode.trim()) {
      setErrorMsg('Please paste or enter source code before running Analyze & Fix.');
      return;
    }

    if (inputCode.length > MAX_INPUT_CHARS) {
      setErrorMsg(
        `Input code exceeds the ${MAX_INPUT_CHARS.toLocaleString()} character limit (${inputCode.length.toLocaleString()} chars). Please trim the snippet.`
      );
      return;
    }

    const effectiveLang = userManuallyPickedLangRef.current
      ? selectedLang
      : autoDetectLanguage(inputCode, selectedLang);

    if (effectiveLang !== selectedLang) {
      setSelectedLang(effectiveLang);
    }

    setIsLoading(true);
    setErrorMsg(null);
    setDiagnostic(null);
    setIsCopiedCode(false);
    stopSpeaking();
    setIsSpeakingAnalysis(false);

    try {
      const response = await analyzeAndFixCodeWithGemini(inputCode, effectiveLang);
      setDiagnostic({
        originalCode: inputCode,
        result: response.result,
        provider: response.provider,
        retriedInvalidJson: response.retriedInvalidJson
      });
      setOutputTab('issues');
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to complete structured code analysis. Please retry.';
      setErrorMsg(message);
    } finally {
      setIsLoading(false);
    }
  };

  const copyFixedCode = () => {
    if (!diagnostic) return;
    void navigator.clipboard.writeText(diagnostic.result.fixedCode);
    setIsCopiedCode(true);
    setTimeout(() => setIsCopiedCode(false), 2000);
  };

  const applyFixedCodeToInput = () => {
    if (!diagnostic) return;
    setInputCode(diagnostic.result.fixedCode);
    setErrorMsg(null);
  };

  const handleReadAnalysis = () => {
    if (!diagnostic) return;
    if (isSpeakingAnalysis) {
      stopSpeaking();
      setIsSpeakingAnalysis(false);
      return;
    }

    const { summary, issues, explanationSteps } = diagnostic.result;
    const issuesSpeech =
      issues.length > 0
        ? issues
            .map(
              (issue) =>
                `Line ${issue.line}, ${issue.severity}: ${issue.title}. ${issue.explanation}`
            )
            .join(' ')
        : 'No bugs detected.';
    const stepsSpeech =
      explanationSteps.length > 0 ? `Steps: ${explanationSteps.join('. ')}` : '';

    setIsSpeakingAnalysis(true);
    speakText(`${summary} ${issuesSpeech} ${stepsSpeech}`, () => {
      setIsSpeakingAnalysis(false);
    });
  };

  const handleDownloadFile = () => {
    if (!diagnostic) return;
    const langMeta =
      LANGUAGES.find((l) => l.id === selectedLang) ??
      LANGUAGES.find((l) => l.id === diagnostic.result.language);
    const ext = langMeta?.ext ?? 'txt';
    const blob = new Blob([diagnostic.result.fixedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shathidar_fixed.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const loadPreset = (preset: (typeof presets)[number]) => {
    stopSpeaking();
    setIsSpeakingAnalysis(false);
    userManuallyPickedLangRef.current = true;
    setInputCode(preset.code);
    setSelectedLang(preset.lang);
    setDiagnostic(null);
    setErrorMsg(null);
  };

  const diffChanges = useMemo(() => {
    if (!diagnostic) return [];
    return diffLines(diagnostic.originalCode, diagnostic.result.fixedCode);
  }, [diagnostic]);

  const inlineRows = useMemo(() => buildInlineDiffRows(diffChanges), [diffChanges]);
  const sideBySideRows = useMemo(() => buildSideBySideRows(diffChanges), [diffChanges]);

  const activeLangMeta =
    LANGUAGES.find((l) => l.id === selectedLang) ??
    LANGUAGES.find((l) => l.id === diagnostic?.result.language) ??
    LANGUAGES[0];

  const getSeverityBadge = (severity: IssueSeverity) => {
    if (severity === 'critical') {
      return {
        label: 'CRITICAL',
        classes: 'bg-[#ff007f]/20 text-[#ff4da6] border-[#ff007f]/60',
        icon: <ShieldAlert className="w-3.5 h-3.5 text-[#ff007f]" />
      };
    }
    if (severity === 'warning') {
      return {
        label: 'WARNING',
        classes: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
        icon: <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
      };
    }
    return {
      label: 'INFO',
      classes: 'bg-[#00f7ff]/15 text-[#00f7ff] border-[#00f7ff]/50',
      icon: <Info className="w-3.5 h-3.5 text-[#00f7ff]" />
    };
  };

  const isOverLimit = inputCode.length > MAX_INPUT_CHARS;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      {/* Title Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#00f7ff]/10 border border-[#00f7ff]/30 text-[#00f7ff] font-orbitron text-xs tracking-wider">
          <Wrench className="w-3.5 h-3.5" />
          <span>STRUCTURED GEMINI 2.5 DIAGNOSTIC &amp; PATCH ENGINE</span>
        </div>
        <h2 className="font-orbitron text-2xl sm:text-3xl font-extrabold text-[#e0f7fc] glow-cyan-text">
          SHATHIDAR CODE FIXER
        </h2>
        <p className="font-rajdhani text-sm text-[#7ba3bc] max-w-2xl mx-auto">
          Paste buggy code to detect the language, inspect line-by-line severity diagnostics, review unified or side-by-side diffs, and apply production patches.
        </p>
      </div>

      {/* Preset Quick Loader Buttons */}
      <div className="flex items-center justify-center space-x-2 flex-wrap gap-y-2">
        <span className="text-xs font-fira text-[#7ba3bc] uppercase tracking-wider flex items-center gap-1 mr-1">
          <FileCode className="w-3.5 h-3.5 text-[#00f7ff]" /> Load Example Bug:
        </span>
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => loadPreset(p)}
            className={`px-3 py-1 rounded-lg text-xs font-rajdhani font-semibold border transition-all cursor-pointer ${
              inputCode === p.code
                ? 'bg-[#00f7ff]/20 text-[#00f7ff] border-[#00f7ff]'
                : 'bg-[#030e1a] text-[#e0f7fc] hover:text-[#00f7ff] border-[#00f7ff]/20 hover:border-[#00f7ff]/60'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Validation / Analysis Error Alert */}
      {errorMsg && (
        <div className="rounded-xl border border-[#ff007f]/60 bg-[#1a0514]/90 px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-fira text-[#ff85c0]">
          <div className="flex items-center space-x-2.5">
            <AlertTriangle className="w-4 h-4 text-[#ff007f] shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs text-[#00f7ff] hover:underline ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Input Pane */}
        <HudPanel
          className="flex flex-col h-[560px]"
          headerTitle="Input Source Code"
          headerIcon={<Code2 className="w-4 h-4 text-[#00f7ff]" />}
          headerRight={
            <div className="flex items-center space-x-2.5">
              <div className="flex items-center space-x-1.5">
                <span className="text-[10px] font-fira text-[#7ba3bc] uppercase hidden sm:inline">
                  LANG:
                </span>
                <select
                  aria-label="Programming language"
                  value={selectedLang}
                  onChange={(e) => handleLanguageSelect(e.target.value)}
                  className="bg-[#020b14] text-[#00f7ff] text-xs font-fira border border-[#00f7ff]/30 rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#00f7ff] cursor-pointer"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id} className="bg-[#030e1a] text-white">
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>

              {inputCode && (
                <button
                  type="button"
                  onClick={() => {
                    setInputCode('');
                    setErrorMsg(null);
                    userManuallyPickedLangRef.current = false;
                  }}
                  title="Clear editor"
                  aria-label="Clear code input"
                  className="p-1 rounded text-[#7ba3bc] hover:text-[#ff007f] transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          }
        >
          <div className="flex-1 min-h-0 flex flex-col bg-[#010812]">
            <textarea
              value={inputCode}
              onChange={handleCodeChange}
              placeholder="// Paste your Python, C++, Java, JS/TS, React, Go, Rust, PHP or SQL snippet here..."
              className="flex-1 w-full p-4 bg-transparent text-[#00f7ff] font-fira text-xs sm:text-sm focus:outline-none resize-none placeholder-gray-600 selection:bg-[#00f7ff] selection:text-black leading-relaxed"
              spellCheck={false}
            />
            <div className="px-4 py-2 bg-[#020b14] border-t border-[#00f7ff]/10 text-[10px] font-fira text-[#7ba3bc] flex items-center justify-between">
              <span>LINES: {inputCode ? inputCode.split('\n').length : 0}</span>
              <span className={isOverLimit ? 'text-[#ff007f] font-bold' : ''}>
                CHARS: {inputCode.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
              </span>
              <span className="text-[#00f7ff] uppercase">TARGET: {selectedLang}</span>
            </div>
          </div>
        </HudPanel>

        {/* Output Diagnostic Result Pane */}
        <HudPanel
          className="flex flex-col h-[560px]"
          headerTitle="AI Diagnostics & Diff"
          headerIcon={<Sparkles className="w-4 h-4 text-emerald-400" />}
          headerBadge={
            diagnostic
              ? diagnostic.provider === 'gemini'
                ? 'Gemini JSON'
                : 'Groq JSON'
              : 'Awaiting'
          }
          headerBadgeColor={diagnostic ? 'green' : 'violet'}
          headerRight={
            diagnostic ? (
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={handleReadAnalysis}
                  title={isSpeakingAnalysis ? 'Stop reading analysis' : 'Read analysis aloud'}
                  className="flex items-center space-x-1 px-2 py-1 rounded text-[11px] font-rajdhani bg-[#030e1a] border border-[#00f7ff]/25 text-[#00f7ff] hover:bg-[#00f7ff]/15 transition cursor-pointer"
                >
                  {isSpeakingAnalysis ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#ff007f]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isSpeakingAnalysis ? 'Stop' : 'Read analysis aloud'}
                  </span>
                </button>
              </div>
            ) : null
          }
        >
          <div className="flex-1 min-h-0 flex flex-col bg-[#010812] overflow-hidden">
            {isLoading ? (
              <div className="h-full flex flex-col items-center justify-center space-y-4 text-[#00f7ff] p-4">
                <div className="relative">
                  <Sparkles className="w-10 h-10 animate-spin text-[#00f7ff]" />
                  <span className="absolute -inset-2 rounded-full border border-[#00f7ff]/40 animate-ping pointer-events-none" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-orbitron text-sm font-bold tracking-wider glow-cyan-text">
                    SCANNING ABSTRACT SYNTAX TREE...
                  </p>
                  <p className="font-rajdhani text-xs text-[#7ba3bc]">
                    Extracting structured diagnostics, security patches, and line-level diff
                  </p>
                </div>
                <div className="w-52 h-1.5 bg-[#020b14] rounded-full overflow-hidden border border-[#00f7ff]/30">
                  <div className="w-full h-full bg-gradient-to-r from-[#00f7ff] via-[#8a2be2] to-[#ff007f] animate-pulse" />
                </div>
              </div>
            ) : diagnostic ? (
              <>
                {/* Output Sub-Navigation & Action Bar */}
                <div className="px-3 py-2 bg-[#020b14] border-b border-[#00f7ff]/15 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => setOutputTab('issues')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-orbitron font-semibold transition cursor-pointer ${
                        outputTab === 'issues'
                          ? 'bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/50'
                          : 'text-[#7ba3bc] hover:text-[#e0f7fc]'
                      }`}
                    >
                      Issues ({diagnostic.result.issues.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab('code')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-orbitron font-semibold transition cursor-pointer ${
                        outputTab === 'code'
                          ? 'bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/50'
                          : 'text-[#7ba3bc] hover:text-[#e0f7fc]'
                      }`}
                    >
                      Fixed Code
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab('diff')}
                      className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-orbitron font-semibold transition cursor-pointer ${
                        outputTab === 'diff'
                          ? 'bg-[#8a2be2]/25 text-[#c084fc] border border-[#8a2be2]/60'
                          : 'text-[#7ba3bc] hover:text-[#e0f7fc]'
                      }`}
                    >
                      <GitCompare className="w-3 h-3" />
                      <span>Diff</span>
                    </button>
                  </div>

                  {/* Required Patch Action Buttons */}
                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={copyFixedCode}
                      className="flex items-center space-x-1 px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 text-[11px] font-rajdhani font-semibold transition cursor-pointer"
                    >
                      {isCopiedCode ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{isCopiedCode ? 'Copied!' : 'Copy fixed code'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={applyFixedCodeToInput}
                      className="flex items-center space-x-1 px-2 py-1 rounded bg-[#00f7ff]/10 hover:bg-[#00f7ff]/20 text-[#00f7ff] border border-[#00f7ff]/35 text-[11px] font-rajdhani font-semibold transition cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Apply to input</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadFile}
                      className="flex items-center space-x-1 px-2 py-1 rounded bg-[#8a2be2]/20 hover:bg-[#8a2be2]/35 text-[#d8b4fe] border border-[#8a2be2]/50 text-[11px] font-rajdhani font-semibold transition cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download as file</span>
                    </button>
                  </div>
                </div>

                {/* Output Body */}
                <div className="flex-1 p-4 overflow-y-auto space-y-4 font-fira text-xs text-[#e0f7fc]">
                  {/* Summary Header */}
                  <div className="p-3 rounded-xl bg-[#030e1a]/90 border border-[#00f7ff]/25 space-y-1.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-orbitron text-[11px] font-bold text-[#00f7ff] uppercase">
                        Summary ({diagnostic.result.language})
                      </span>
                      {diagnostic.retriedInvalidJson && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/40">
                          Auto-retried JSON
                        </span>
                      )}
                    </div>
                    <p className="font-rajdhani text-sm text-[#e0f7fc] leading-snug">
                      {diagnostic.result.summary}
                    </p>
                  </div>

                  {/* TAB (A): ISSUES LIST */}
                  {outputTab === 'issues' && (
                    <div className="space-y-3">
                      {diagnostic.result.issues.length === 0 ? (
                        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-950/20 flex items-center space-x-3 text-emerald-300">
                          <CheckCircle2 className="w-5 h-5 shrink-0" />
                          <span className="font-rajdhani text-sm">
                            No critical defects or issues detected in this snippet.
                          </span>
                        </div>
                      ) : (
                        diagnostic.result.issues.map((issue, idx) => {
                          const badge = getSeverityBadge(issue.severity);
                          return (
                            <div
                              key={`${issue.line}-${idx}`}
                              className="p-3.5 rounded-xl bg-[#020b14] border border-[#00f7ff]/20 space-y-2"
                            >
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center space-x-2">
                                  {badge.icon}
                                  <span className="font-orbitron text-xs font-bold text-white">
                                    {issue.title}
                                  </span>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-fira bg-[#030e1a] text-[#7ba3bc] border border-[#00f7ff]/20">
                                    Line {issue.line}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-orbitron font-bold border ${badge.classes}`}
                                  >
                                    {badge.label}
                                  </span>
                                </div>
                              </div>
                              <p className="font-rajdhani text-sm text-[#a6c8dc] leading-snug">
                                {issue.explanation}
                              </p>
                              <div className="p-2 rounded-lg bg-[#01060d] border border-emerald-500/25 text-emerald-300 font-rajdhani text-xs">
                                <strong className="font-orbitron text-[10px] text-emerald-400 uppercase mr-1.5">
                                  Fix:
                                </strong>
                                {issue.fix}
                              </div>
                            </div>
                          );
                        })
                      )}

                      {diagnostic.result.explanationSteps.length > 0 && (
                        <div className="p-3.5 rounded-xl bg-[#020b14] border border-[#8a2be2]/30 space-y-2">
                          <p className="font-orbitron text-[11px] font-bold text-[#c084fc] uppercase">
                            Refactoring Steps
                          </p>
                          <ol className="list-decimal pl-5 space-y-1 font-rajdhani text-sm text-[#e0f7fc]">
                            {diagnostic.result.explanationSteps.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB (B): FULL CORRECTED CODE */}
                  {outputTab === 'code' && (
                    <div className="rounded-xl border border-[#00f7ff]/30 overflow-hidden bg-[#01060d]">
                      <div className="bg-[#030e1a] px-3.5 py-1.5 border-b border-[#00f7ff]/20 flex items-center justify-between text-[11px] font-fira text-[#7ba3bc]">
                        <span className="text-[#00f7ff] font-semibold uppercase">
                          {activeLangMeta.label} (FIXED)
                        </span>
                        <span>{diagnostic.result.fixedCode.split('\n').length} lines</span>
                      </div>
                      <Highlight
                        theme={themes.nightOwl}
                        code={diagnostic.result.fixedCode}
                        language={activeLangMeta.prismLang}
                      >
                        {({ className, style, tokens, getLineProps, getTokenProps }) => (
                          <pre
                            className={`${className} p-3 text-xs font-fira overflow-x-auto leading-relaxed`}
                            style={{ ...style, backgroundColor: '#01060d', margin: 0 }}
                          >
                            {tokens.map((line, i) => (
                              <div key={i} {...getLineProps({ line })} className="table-row">
                                <span className="table-cell pr-4 text-right select-none text-[#7ba3bc]/45 w-8">
                                  {i + 1}
                                </span>
                                <span className="table-cell">
                                  {line.map((token, key) => (
                                    <span key={key} {...getTokenProps({ token })} />
                                  ))}
                                </span>
                              </div>
                            ))}
                          </pre>
                        )}
                      </Highlight>
                    </div>
                  )}

                  {/* TAB (C): SIDE-BY-SIDE OR INLINE DIFF */}
                  {outputTab === 'diff' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-orbitron text-[11px] text-[#c084fc] uppercase">
                          Original vs Fixed Diff
                        </span>
                        <div className="flex items-center space-x-1 bg-[#030e1a] p-0.5 rounded-lg border border-[#00f7ff]/20">
                          <button
                            type="button"
                            onClick={() => setDiffMode('side-by-side')}
                            className={`px-2 py-0.5 rounded text-[10px] font-fira cursor-pointer ${
                              diffMode === 'side-by-side'
                                ? 'bg-[#00f7ff]/20 text-[#00f7ff]'
                                : 'text-[#7ba3bc]'
                            }`}
                          >
                            Side-by-Side
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiffMode('inline')}
                            className={`px-2 py-0.5 rounded text-[10px] font-fira cursor-pointer ${
                              diffMode === 'inline'
                                ? 'bg-[#00f7ff]/20 text-[#00f7ff]'
                                : 'text-[#7ba3bc]'
                            }`}
                          >
                            Inline
                          </button>
                        </div>
                      </div>

                      {diffMode === 'inline' ? (
                        <div className="rounded-xl border border-[#00f7ff]/25 bg-[#01060d] overflow-x-auto font-fira text-[11px]">
                          {inlineRows.map((row, idx) => (
                            <div
                              key={idx}
                              className={`flex items-start px-2 py-0.5 whitespace-pre ${
                                row.type === 'added'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : row.type === 'removed'
                                  ? 'bg-[#ff007f]/15 text-[#ff7ab8]'
                                  : 'text-[#a6c8dc]'
                              }`}
                            >
                              <span className="w-8 shrink-0 text-right pr-2 text-[#7ba3bc]/50 select-none">
                                {row.oldLineNo ?? ''}
                              </span>
                              <span className="w-8 shrink-0 text-right pr-2 text-[#7ba3bc]/50 select-none">
                                {row.newLineNo ?? ''}
                              </span>
                              <span className="w-4 shrink-0 select-none font-bold">
                                {row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' '}
                              </span>
                              <span className="flex-1">{row.text || ' '}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#00f7ff]/25 bg-[#01060d] overflow-x-auto font-fira text-[11px]">
                          <div className="grid grid-cols-2 border-b border-[#00f7ff]/20 bg-[#030e1a] text-[10px] font-orbitron text-[#7ba3bc]">
                            <div className="px-3 py-1.5 border-r border-[#00f7ff]/15 text-[#ff7ab8]">
                              ORIGINAL
                            </div>
                            <div className="px-3 py-1.5 text-emerald-400">FIXED</div>
                          </div>
                          {sideBySideRows.map((row, idx) => (
                            <div
                              key={idx}
                              className="grid grid-cols-2 border-b border-white/[0.03]"
                            >
                              <div
                                className={`flex items-start px-2 py-0.5 border-r border-[#00f7ff]/15 whitespace-pre overflow-x-auto ${
                                  row.leftType === 'removed'
                                    ? 'bg-[#ff007f]/15 text-[#ff7ab8]'
                                    : row.leftType === 'empty'
                                    ? 'bg-[#02070f]'
                                    : 'text-[#a6c8dc]'
                                }`}
                              >
                                <span className="w-7 shrink-0 text-right pr-2 text-[#7ba3bc]/50 select-none">
                                  {row.leftLineNo ?? ''}
                                </span>
                                <span>{row.leftText || ' '}</span>
                              </div>
                              <div
                                className={`flex items-start px-2 py-0.5 whitespace-pre overflow-x-auto ${
                                  row.rightType === 'added'
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : row.rightType === 'empty'
                                    ? 'bg-[#02070f]'
                                    : 'text-[#a6c8dc]'
                                }`}
                              >
                                <span className="w-7 shrink-0 text-right pr-2 text-[#7ba3bc]/50 select-none">
                                  {row.rightLineNo ?? ''}
                                </span>
                                <span>{row.rightText || ' '}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-3 text-[#7ba3bc] p-4">
                <div className="w-12 h-12 rounded-2xl bg-[#00f7ff]/5 border border-[#00f7ff]/20 flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-[#7ba3bc]" />
                </div>
                <div>
                  <p className="font-orbitron text-xs font-bold text-[#e0f7fc]">
                    NO ACTIVE DIAGNOSTIC RUN
                  </p>
                  <p className="font-rajdhani text-xs text-[#7ba3bc] mt-1 max-w-xs">
                    Paste code on the left and click &quot;Analyze &amp; Fix&quot; below to run structured diagnostics and diff comparison.
                  </p>
                </div>
              </div>
            )}
          </div>
        </HudPanel>
      </div>

      {/* Action Execution Button */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() => void handleAnalyzeAndFix()}
          disabled={isLoading || isOverLimit}
          className="px-9 py-4 rounded-xl glow-button text-black font-orbitron font-extrabold text-sm sm:text-base flex items-center space-x-3 disabled:opacity-40 transition-all shadow-[0_0_25px_rgba(0,247,255,0.4)] cursor-pointer"
        >
          {isLoading ? (
            <Sparkles className="w-5 h-5 animate-spin" />
          ) : (
            <Play className="w-5 h-5 fill-current" />
          )}
          <span>{isLoading ? 'ANALYZING & FIXING...' : 'Analyze & Fix'}</span>
        </button>
      </div>
    </div>
  );
};
