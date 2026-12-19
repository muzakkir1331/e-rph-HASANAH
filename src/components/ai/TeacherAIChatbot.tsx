'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Trash2,
  Copy,
  Check,
  Bot,
  User,
  Lightbulb,
  FilePlus2,
  Minimize2,
  MessageSquarePlus
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getCurrentWeekFromDate } from '@/lib/rpt-helper';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'gemini' | 'fallback';
}

export interface OpenChatbotEventDetail {
  prompt?: string;
  subject?: string;
  form?: string;
  week?: number;
}

const QUICK_PROMPTS = [
  {
    label: 'Draf RPH Lengkap',
    prompt: 'Bantu saya bina draf RPH lengkap (Objektif SMART, Kriteria Kejayaan, dan 5 langkah aktiviti 60 minit).'
  },
  {
    label: 'Idea Aktiviti PAK-21',
    prompt: 'Brainstorm 3 idea aktiviti PAK-21 yang kreatif dan mudah dilaksanakan di dalam kelas.'
  },
  {
    label: 'Set Induksi Menarik',
    prompt: 'Cadangkan 3 set induksi 5 minit yang menarik minat murid untuk memulakan PdPc.'
  },
  {
    label: 'Soalan KBAT & TP',
    prompt: 'Cadangkan contoh soalan KBAT dan kaedah pentaksiran formatif (TP3–TP6) untuk topik pengajaran saya.'
  }
];

/**
 * Helper untuk membuka chatbot dari mana-mana komponen/halaman
 */
export function openTeacherAIChatbot(detail?: OpenChatbotEventDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('open-teacher-ai-chatbot', { detail }));
  }
}

/**
 * Renderer Markdown ringkas & selamat (tanpa dangerouslySetInnerHTML)
 */
function renderInlineText(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-slate-800">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-100 text-emerald-800 text-[11px] font-mono"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-extrabold text-emerald-900 text-xs pt-1">
              {renderInlineText(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-extrabold text-slate-900 text-[13px] pt-1">
              {renderInlineText(line.slice(3))}
            </h3>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start space-x-1.5 pl-1">
              <span className="text-emerald-600 font-bold mt-0.5">&bull;</span>
              <span className="flex-1">{renderInlineText(line.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }
        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start space-x-1.5 pl-1">
              <span className="text-emerald-700 font-bold flex-shrink-0">{numMatch[1]}</span>
              <span className="flex-1">{renderInlineText(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineText(line)}</p>;
      })}
    </div>
  );
}

export default function TeacherAIChatbot() {
  const pathname = usePathname();
  const { user, teacherName, teacherEmail, timetable } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedForm, setSelectedForm] = useState<string>('');
  const [selectedWeekOverride, setSelectedWeekOverride] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const currentWeekInfo = useMemo(() => getCurrentWeekFromDate(), []);
  const currentWeek = currentWeekInfo?.minggu_ke || 1;
  const activeWeek = selectedWeekOverride || currentWeek;

  const uniqueSubjects = useMemo(() => {
    return Array.from(new Set(timetable.map((s) => s.subjek).filter(Boolean)));
  }, [timetable]);

  const storageKey = `erph_ai_chat_history_${user?.uid || teacherEmail || 'alhasanah'}`;

  // Muat sejarah perbualan dari localStorage
  useEffect(() => {
    if (!user) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch {}
  }, [storageKey, user]);

  // Simpan sejarah perbualan
  useEffect(() => {
    if (!user || messages.length === 0) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {}
  }, [messages, storageKey, user]);

  // Auto-scroll ke bawah
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading]);

  // Dengar event global untuk buka chatbot dari halaman lain
  useEffect(() => {
    const handleOpen = (event: Event) => {
      const customEvent = event as CustomEvent<OpenChatbotEventDetail | undefined>;
      const detail = customEvent.detail;
      if (detail?.subject) setSelectedSubject(detail.subject);
      if (detail?.form) setSelectedForm(detail.form);
      if (detail?.week) setSelectedWeekOverride(detail.week);
      if (detail?.prompt) setInput(detail.prompt);
      setIsOpen(true);
      setTimeout(() => inputRef.current?.focus(), 150);
    };

    window.addEventListener('open-teacher-ai-chatbot', handleOpen);
    return () => window.removeEventListener('open-teacher-ai-chatbot', handleOpen);
  }, []);

  // Jangan papar di halaman login atau pautan semakan luar Pengetua
  if (!user || pathname === '/login' || pathname.startsWith('/semak')) {
    return null;
  }

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' })
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          context: {
            teacherName,
            currentWeek,
            selectedWeek: activeWeek,
            subjects: uniqueSubjects,
            activeSubject: selectedSubject || undefined,
            activeForm: selectedForm || undefined
          }
        })
      });

      const data = await res.json();
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content:
          data?.reply ||
          data?.error ||
          'Maaf, tidak dapat menjana jawapan buat masa ini. Sila cuba sebentar lagi.',
        timestamp: new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }),
        source: data?.source
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content:
            'Sambungan ke Pembantu AI terganggu buat seketika. Sila semak rangkaian internet anda dan cuba lagi.',
          timestamp: new Date().toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' }),
          source: 'fallback'
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleClearChat = () => {
    setMessages([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <>
      {/* Butang Terapung AI Chatbot */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 group flex items-center space-x-2.5 pl-4 pr-5 py-3 rounded-full bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-600 hover:from-emerald-800 hover:to-teal-800 text-white shadow-xl shadow-emerald-900/25 border border-emerald-400/40 transition-all hover:scale-105 active:scale-95 no-print"
          aria-label="Buka Pembantu AI Guru"
          id="floating-ai-chatbot-btn"
        >
          <div className="relative flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-300 animate-ping" />
          </div>
          <div className="text-left leading-tight">
            <span className="block text-xs font-extrabold tracking-tight">AI Bantu Guru</span>
            <span className="block text-[9.5px] text-emerald-100 font-medium">
              Jana RPH &amp; Brainstorm
            </span>
          </div>
        </button>
      )}

      {/* Tetingkap Chat AI */}
      {isOpen && (
        <div
          className="fixed inset-x-2 bottom-20 top-16 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[410px] sm:h-[600px] sm:max-h-[82vh] z-50 flex flex-col bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200 no-print"
          role="dialog"
          aria-label="Pembantu AI Guru e-RPH"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-emerald-900 via-teal-800 to-emerald-800 text-white flex items-center justify-between flex-shrink-0">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center flex-shrink-0">
                <Bot className="w-5 h-5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5">
                  <h3 className="font-extrabold text-sm truncate">Pembantu AI Guru</h3>
                  <span className="px-1.5 py-0.5 text-[9px] font-black uppercase bg-amber-400 text-slate-900 rounded-full">
                    M{activeWeek}
                  </span>
                </div>
                <p className="text-[10.5px] text-emerald-100 truncate">
                  Jana draf RPH &amp; brainstorm idea PdPc
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors"
                  title="Perbualan Baharu"
                  aria-label="Perbualan Baharu"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors"
                title="Tutup"
                aria-label="Tutup Pembantu AI"
              >
                <Minimize2 className="w-4 h-4 sm:hidden" />
                <X className="w-4 h-4 hidden sm:block" />
              </button>
            </div>
          </div>

          {/* Bar Konteks Subjek & Pintasan Borang */}
          <div className="px-3 py-2 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between gap-2 flex-shrink-0">
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="flex-1 min-w-0 text-[11px] font-semibold text-slate-700 bg-white border border-emerald-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              aria-label="Pilih subjek fokus"
            >
              <option value="">Semua Subjek (Umum)</option>
              {uniqueSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>

            <Link
              href={`/rph/baharu?minggu=${activeWeek}`}
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-600 hover:text-white text-[10.5px] font-bold transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-3 h-3" />
              <span>Borang e-RPH</span>
            </Link>
          </div>

          {/* Ruang Mesej */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
            {messages.length === 0 ? (
              <div className="space-y-4 py-3">
                <div className="text-center space-y-1.5 px-2">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <Lightbulb className="w-5 h-5" />
                  </div>
                  <h4 className="font-extrabold text-slate-800 text-sm">
                    Assalamualaikum, {teacherName || 'Cikgu'}!
                  </h4>
                  <p className="text-[11.5px] text-slate-500 leading-relaxed">
                    Saya boleh bantu anda merangka objektif SMART, aktiviti PAK-21, soalan KBAT, atau draf penuh e-RPH untuk Minggu {activeWeek}.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1">
                    Cadangan Pantas
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          const subjNote = selectedSubject ? ` bagi subjek ${selectedSubject}` : '';
                          sendMessage(`${item.prompt}${subjNote}`);
                        }}
                        className="text-left px-3 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 group-hover:text-emerald-800">
                            {item.label}
                          </span>
                          <MessageSquarePlus className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600" />
                        </div>
                        <p className="text-[10.5px] text-slate-500 mt-0.5 line-clamp-1">
                          {item.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start space-x-2 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          isUser
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white border border-emerald-200 text-emerald-700 shadow-xs'
                        }`}
                      >
                        {isUser ? <User className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                      </div>

                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                          isUser
                            ? 'bg-emerald-700 text-white rounded-tr-sm'
                            : 'bg-white border border-slate-200 text-slate-700 rounded-tl-sm'
                        }`}
                      >
                        {isUser ? (
                          <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                        ) : (
                          <FormattedMessage content={msg.content} />
                        )}

                        <div
                          className={`mt-1.5 pt-1 flex items-center justify-between gap-2 text-[9.5px] ${
                            isUser ? 'text-emerald-200' : 'text-slate-400 border-t border-slate-100'
                          }`}
                        >
                          <span>
                            {msg.timestamp}
                            {!isUser && msg.source === 'fallback' && ' • Templat Asas'}
                          </span>
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center space-x-1 font-semibold text-emerald-700 hover:text-emerald-900"
                              title="Salin jawapan"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Disalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex items-start space-x-2">
                    <div className="w-7 h-7 rounded-xl bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3.5 py-2.5 flex items-center space-x-2 text-xs text-slate-500 shadow-xs">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                      <span>Sedang merangka idea pengajaran...</span>
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-3 bg-white border-t border-slate-200 flex-shrink-0">
            <div className="flex items-end space-x-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tanya AI: 'Bantu jana RPH Bahasa Arab T2 tentang...'"
                className="flex-1 resize-none max-h-24 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={!input.trim() || isLoading}
                className="w-9 h-9 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white flex items-center justify-center flex-shrink-0 transition-colors shadow-xs"
                aria-label="Hantar mesej"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-[9.5px] text-slate-400 mt-1.5 text-center">
              Tekan Enter untuk hantar &bull; Shift+Enter untuk baris baharu
            </p>
          </div>
        </div>
      )}
    </>
  );
}
