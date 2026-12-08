import { useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import type { ActorRole } from '../types/claim';
import { useToast } from './ui/toastContext';

interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface ClaimCopilotPanelProps {
  claimId: string;
  actorRole: ActorRole;
}

const QUICK_PROMPTS = [
  'Explain the risk score and any mismatches in simple terms.',
  'Draft a polite email to the customer requesting any missing or clearer documents.',
  'Summarize the verification checks and key facts for an officer.',
];

export function ClaimCopilotPanel({
  claimId,
  actorRole,
}: ClaimCopilotPanelProps) {
  const { notify } = useToast();
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: CopilotMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.askClaimCopilot(claimId, trimmed, actorRole);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
        },
      ]);
    } catch (err) {
      notify({
        type: 'error',
        title: 'AI Copilot Error',
        description: err instanceof Error ? err.message : 'Unexpected error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify({
        type: 'warning',
        title: 'Copy Failed',
        description: 'Clipboard permission was denied by your browser.',
      });
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F172A] text-[#0D9488]">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-[#0F172A]">
              AI Officer Copilot
            </h4>
            <p className="text-[11px] text-slate-500">
              Ask questions about {claimId} or draft customer emails
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0D9488]">
          <Sparkles className="h-3 w-3" />
          Gemini Grounded
        </span>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(q)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-[11px] font-medium text-[#0F172A] transition hover:border-[#0D9488] hover:bg-teal-50/50 disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Messages */}
      {messages.length > 0 && (
        <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl p-3 text-xs ${
                m.role === 'user'
                  ? 'ml-8 bg-[#0F172A] text-white'
                  : 'mr-4 border border-slate-200 bg-white text-[#0F172A]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <pre className="whitespace-pre-wrap font-sans leading-relaxed">
                  {m.text}
                </pre>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(m.id, m.text)}
                    title="Copy response"
                    className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0F172A]"
                  >
                    {copiedId === m.id ? (
                      <Check className="h-3.5 w-3.5 text-[#0D9488]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488]" />
              Copilot is analyzing claim {claimId}...
            </div>
          )}
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          disabled={loading}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about mismatches, risk rules, or draft an email..."
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:bg-white focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          Ask
        </button>
      </form>
    </div>
  );
}
