import React, { useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Highlight, themes } from 'prism-react-renderer';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  language: string;
  compact?: boolean;
}

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  html: 'markup',
  xml: 'markup'
};

function normalizeLanguage(lang: string): string {
  const cleaned = lang.trim().toLowerCase();
  return LANGUAGE_ALIASES[cleaned] || cleaned || 'text';
}

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

const HighlightedCodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language,
  compact = false
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const normalizedLang = normalizeLanguage(language);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2.5 rounded-xl border border-[#00f7ff]/30 overflow-hidden bg-[#01060d] shadow-[0_0_16px_rgba(0,247,255,0.08)]">
      <div className="bg-[#030e1a] px-3 py-1.5 border-b border-[#00f7ff]/20 flex items-center justify-between text-[11px] font-fira text-[#7ba3bc]">
        <span className="text-[#00f7ff] uppercase font-semibold tracking-wider">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language || 'code'} snippet`}
          className="flex items-center space-x-1 text-[11px] text-[#7ba3bc] hover:text-[#00f7ff] transition cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <Highlight theme={themes.nightOwl} code={code} language={normalizedLang}>
        {({ className, style, tokens, getLineProps, getTokenProps }) => (
          <pre
            className={`${className} overflow-x-auto font-fira leading-relaxed ${
              compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs sm:text-sm'
            }`}
            style={{ ...style, backgroundColor: '#01060d', margin: 0 }}
          >
            {tokens.map((line, i) => (
              <div key={i} {...getLineProps({ line })}>
                {line.map((token, key) => (
                  <span key={key} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  );
};

interface MarkdownRendererProps {
  content: string;
  compact?: boolean;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  compact = false
}) => {
  const components: Components = {
    h1: ({ children }) => (
      <h1
        className={`font-orbitron font-bold text-[#00f7ff] mt-3 mb-1.5 first:mt-0 ${
          compact ? 'text-sm' : 'text-lg sm:text-xl'
        }`}
      >
        {children}
      </h1>
    ),
    h2: ({ children }) => (
      <h2
        className={`font-orbitron font-bold text-[#00f7ff] mt-3 mb-1.5 first:mt-0 ${
          compact ? 'text-xs' : 'text-base sm:text-lg'
        }`}
      >
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3
        className={`font-orbitron font-semibold text-[#c084fc] mt-2.5 mb-1 first:mt-0 ${
          compact ? 'text-xs' : 'text-sm sm:text-base'
        }`}
      >
        {children}
      </h3>
    ),
    p: ({ children }) => (
      <p
        className={`leading-relaxed my-1.5 first:mt-0 last:mb-0 break-words ${
          compact ? 'text-xs' : 'text-sm sm:text-[15px]'
        }`}
      >
        {children}
      </p>
    ),
    ul: ({ children }) => (
      <ul
        className={`list-disc pl-5 my-1.5 space-y-1 ${
          compact ? 'text-xs' : 'text-sm sm:text-[15px]'
        }`}
      >
        {children}
      </ul>
    ),
    ol: ({ children }) => (
      <ol
        className={`list-decimal pl-5 my-1.5 space-y-1 ${
          compact ? 'text-xs' : 'text-sm sm:text-[15px]'
        }`}
      >
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="leading-relaxed marker:text-[#00f7ff]">{children}</li>,
    blockquote: ({ children }) => (
      <blockquote className="border-l-2 border-[#8a2be2] bg-[#8a2be2]/10 pl-3 py-1.5 my-2 rounded-r-lg text-[#d8b4fe] italic">
        {children}
      </blockquote>
    ),
    a: ({ href, children }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#00f7ff] underline decoration-[#00f7ff]/50 hover:text-[#ff007f] transition"
      >
        {children}
      </a>
    ),
    hr: () => <hr className="border-[#00f7ff]/20 my-3" />,
    table: ({ children }) => (
      <div className="my-2.5 overflow-x-auto rounded-lg border border-[#00f7ff]/25">
        <table className={`w-full border-collapse text-left ${compact ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => (
      <thead className="bg-[#030e1a] text-[#00f7ff] font-orbitron uppercase tracking-wider">
        {children}
      </thead>
    ),
    th: ({ children }) => (
      <th className="px-3 py-2 border-b border-[#00f7ff]/25 font-semibold">{children}</th>
    ),
    td: ({ children }) => (
      <td className="px-3 py-1.5 border-b border-[#00f7ff]/10 text-[#e0f7fc]">{children}</td>
    ),
    pre: ({ children }) => {
      if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(children)) {
        const className = children.props.className || '';
        const match = /language-([^\s]+)/.exec(className);
        const lang = match?.[1] || '';
        const rawCode = extractNodeText(children.props.children).replace(/\n$/, '');
        return <HighlightedCodeBlock code={rawCode} language={lang} compact={compact} />;
      }
      return <pre className="p-3 bg-[#01060d] rounded-lg overflow-x-auto">{children}</pre>;
    },
    code: ({ className, children, ...props }) => (
      <code
        className={`${className || ''} px-1.5 py-0.5 rounded bg-[#00f7ff]/10 text-[#00f7ff] border border-[#00f7ff]/20 font-fira ${
          compact ? 'text-[11px]' : 'text-xs sm:text-[13px]'
        }`}
        {...props}
      >
        {children}
      </code>
    )
  };

  return (
    <div className="font-rajdhani text-[#e0f7fc]">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
};
