# SHATHIDAR AI — Neural HUD Assistant

SHATHIDAR AI is a cyberpunk HUD neural assistant built with React 19, TypeScript, Vite 8, Tailwind CSS v4, and Framer Motion, packaged for Web and **Tauri v2** (Windows desktop).

## Platforms

- **Web Application**: Vite 8 + React 19 SPA
- **Native Desktop App**: Tauri v2 (Rust runtime, Windows Job Object process control)

## Key Features

- **Voice HUD & Command Router**: Web Speech API in browsers + MediaRecorder & Groq Whisper STT (`whisper-large-v3-turbo`) as the primary speech engine on Tauri desktop (`WebView2`).
- **Allowlisted Desktop Control + Windows Job Object**: Launch `explorer.exe` / `notepad.exe` tracked via Win32 Job Objects (`list_launched_processes`, `close_launched_processes`, configurable `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`), plus confirmed `shutdown /s /t 5` / `shutdown /r /t 5` with `shutdown /a` abort.
- **Gemini 2.5 Flash Chat & Floating Mini Chatbot**: Token-by-token SSE streaming, Markdown + GFM + syntax-highlighted code blocks, localStorage persistence, and Groq fallback.
- **Structured AI Code Fixer**: Gemini JSON schema diagnostics with line numbers, severity badges, full fixed code, and side-by-side / inline diffs.

## Prerequisites (Desktop Build)

- **Node.js** 20+ and npm
- **Rust** (`rustup`, `rustc`, `cargo` 1.90+)
- **Visual Studio C++ Build Tools** (MSVC v143 + Windows 10/11 SDK)
- **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11)


## Screenshots

![Screenshot 1](Screenshot%202026-11-28%20112542.png)
![Screenshot 2](Screenshot%202026-11-28%20112554.png)
![Screenshot 3](Screenshot%202026-11-28%20112603.png)

## Commands

```bash
# Development
npm run dev           # Web dev server
npm run tauri:dev     # Tauri v2 desktop dev app

# Production & Verification
npm run lint          # Oxlint check
npm run build         # TypeScript check + Vite bundle (dist/)
npm run tauri:build   # Native Windows Tauri v2 installer/executable
```
