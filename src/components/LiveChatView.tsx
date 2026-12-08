import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Headphones, Send } from 'lucide-react';
import type { UserProfile } from '../types';

interface ChatMessage {
  id: string;
  sender: 'user' | 'ava';
  text: string;
  time: string;
}

const AVA_AUTO_REPLY =
  'HELLO DEAR IAM AVA PLEASE TEEL ME YOUR PROBLM AND I WILL SOLVE JUST 10 MINUTES';

interface LiveChatViewProps {
  user: UserProfile;
  siteName?: string;
  supportUrl?: string;
  telegramGroupUrl?: string;
  onBack: () => void;
}

export function LiveChatView({
  user,
  siteName = 'Bestbuy.com',
  supportUrl,
  telegramGroupUrl,
  onBack,
}: LiveChatViewProps) {
  const storageKey = `nexas_live_chat_${user.id}`;

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return [
      {
        id: 'msg_welcome',
        sender: 'ava',
        text: `Welcome to ${siteName} 24/7 Live Support. Send your message below and Ava will assist you right away.`,
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  });

  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota issues
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, storageKey]);

  const sendMessageText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: clean,
      time: nowTime,
    };
    const avaMsg: ChatMessage = {
      id: `a_${Date.now() + 1}`,
      sender: 'ava',
      text: AVA_AUTO_REPLY,
      time: nowTime,
    };

    setMessages((prev) => [...prev, userMsg, avaMsg]);
    setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessageText(input);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="rounded-3xl bg-[#0F172A] border border-slate-800 overflow-hidden shadow-2xl flex flex-col h-[calc(100vh-148px)] min-h-[500px] max-h-[760px]">
        {/* Chat Page Top Bar */}
        <div className="px-4 py-3.5 bg-[#0B1221] border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="min-h-[40px] min-w-[40px] rounded-full bg-slate-900 border border-slate-700 text-white flex items-center justify-center hover:bg-slate-800 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                Live Support · Ava
              </h1>
              <p className="text-[11px] text-emerald-400 font-medium truncate">
                24/7 Support Desk · Replies within 10 minutes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {supportUrl && (
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] px-3 rounded-full bg-slate-900 border border-slate-700 text-xs font-semibold text-sky-400 hover:text-white inline-flex items-center whitespace-nowrap"
              >
                Telegram
              </a>
            )}
            {telegramGroupUrl && (
              <a
                href={telegramGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex min-h-[36px] px-3 rounded-full bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white items-center whitespace-nowrap"
              >
                Community
              </a>
            )}
          </div>
        </div>

        {/* Scrollable Chat Transcript */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#081123]/60">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white rounded-br-sm'
                      : 'bg-[#162036] border border-slate-700/80 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words font-medium">{msg.text}</p>
                </div>
                <span className="text-[10px] font-mono text-slate-500 mt-1 px-1">
                  {isUser ? 'You' : 'Ava · Support'} · {msg.time}
                </span>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Quick Topic Buttons + Input Form */}
        <div className="p-3.5 sm:p-4 bg-[#0B1221] border-t border-slate-800 space-y-2.5 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              'Deposit Help',
              'Withdrawal Status',
              'Bot Wallet 24h',
              'Referral Commission',
            ].map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => sendMessageText(topic)}
                className="min-h-[34px] px-3 rounded-full bg-slate-900 border border-slate-700 text-[11px] font-medium text-slate-200 hover:border-sky-500 whitespace-nowrap shrink-0 transition-colors"
              >
                {topic}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message to Ava support..."
              className="flex-1 min-h-[46px] px-4 rounded-full bg-[#101A30] border border-slate-700 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="min-h-[46px] px-5 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-95 transition-all shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
