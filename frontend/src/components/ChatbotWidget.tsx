import {
  Bot,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../contexts/I18nContext';
import { api } from '../services/api';
import { ChatUiAction } from '../types';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'text' | 'voice';
  timestamp: string;
}

interface ChatbotWidgetProps {
  onUiAction: (action: ChatUiAction) => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function ChatbotWidget({ onUiAction }: ChatbotWidgetProps) {
  const { lang, locale, speechLocale, t } = useI18n();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: t.chatbot.welcome,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([...t.chatbot.quickPrompts]);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const langRef = useRef(lang);
  langRef.current = lang;

  // Actualizar mensaje de bienvenida y sugerencias cuando cambia el idioma
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? { ...m, text: t.chatbot.welcome } : m))
    );
    setSuggestions([...t.chatbot.quickPrompts]);
  }, [t]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, interimTranscript]);

  // Limpiar reconocimiento y síntesis al desmontar
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const speakText = useCallback(
    (text: string, messageId: string, overrideLang?: 'es' | 'en') => {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const targetLocale = overrideLang
        ? overrideLang === 'en'
          ? 'en-US'
          : 'es-ES'
        : speechLocale;
      utterance.lang = targetLocale;
      utterance.rate = 1.03;

      const voices = window.speechSynthesis.getVoices();
      const prefix = targetLocale.slice(0, 2).toLowerCase();
      const matchedVoice = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      utterance.onstart = () => setSpeakingId(messageId);
      utterance.onend = () => setSpeakingId((cur) => (cur === messageId ? null : cur));
      utterance.onerror = () => setSpeakingId((cur) => (cur === messageId ? null : cur));

      window.speechSynthesis.speak(utterance);
    },
    [speechLocale]
  );

  const sendMessage = useCallback(
    async (rawText: string, mode: 'text' | 'voice') => {
      const clean = rawText.trim();
      if (!clean || sending) return;

      setVoiceError(null);
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: clean,
        mode,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setInterimTranscript('');
      setSending(true);

      try {
        const res = await api.sendChatMessage({
          message: clean,
          language: langRef.current,
          input_mode: mode,
          actor: 'soc-operator',
        });

        const botMsgId = `a-${Date.now()}`;
        const botMsg: ChatMessage = {
          id: botMsgId,
          role: 'assistant',
          text: res.reply,
          timestamp: res.timestamp || new Date().toISOString(),
        };

        setMessages((prev) => [...prev, botMsg]);
        if (Array.isArray(res.suggestions) && res.suggestions.length > 0) {
          setSuggestions(res.suggestions);
        }

        if (res.action) {
          onUiAction(res.action);
        }

        if (voiceEnabled) {
          const speakLang =
            res.action === 'SWITCH_LANG_EN'
              ? 'en'
              : res.action === 'SWITCH_LANG_ES'
              ? 'es'
              : langRef.current;
          speakText(res.reply, botMsgId, speakLang);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: t.chatbot.errorReply,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [sending, onUiAction, voiceEnabled, speakText, t.chatbot.errorReply]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input, 'text');
  };

  const toggleVoiceInput = () => {
    setVoiceError(null);

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognitionClass = getSpeechRecognitionCtor();
    if (!SpeechRecognitionClass) {
      setVoiceError(t.chatbot.micUnsupported);
      return;
    }

    stopSpeaking();

    const recognition = new SpeechRecognitionClass();
    recognition.lang = speechLocale;
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalTranscript = '';

    recognition.onstart = () => {
      setListening(true);
      setInterimTranscript('');
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      setInterimTranscript(finalTranscript || interim);
    };

    recognition.onerror = () => {
      setListening(false);
      setInterimTranscript('');
      setVoiceError(t.chatbot.micError);
    };

    recognition.onend = () => {
      setListening(false);
      const captured = finalTranscript.trim();
      setInterimTranscript('');
      if (captured) {
        sendMessage(captured, 'voice');
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceError(t.chatbot.micError);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <div className="mb-3 flex h-[540px] w-[calc(100vw-2.5rem)] max-w-[400px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition-colors dark:border-slate-700/80 dark:bg-slate-900">
          {/* Cabecera del Chatbot */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 py-3 text-white dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-xs font-bold tracking-wide">{t.chatbot.title}</h3>
                <p className="text-[10px] text-cyan-100">{t.chatbot.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled) stopSpeaking();
                  setVoiceEnabled((v) => !v);
                }}
                title={voiceEnabled ? t.chatbot.ttsOn : t.chatbot.ttsOff}
                className="rounded-lg p-1.5 text-white/90 transition hover:bg-white/15"
              >
                {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  if (listening) recognitionRef.current?.stop();
                  setIsOpen(false);
                }}
                className="rounded-lg p-1.5 text-white/90 transition hover:bg-white/15"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Historial de mensajes */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3.5 dark:bg-slate-950/70">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSpeakingThis = speakingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                      isUser
                        ? 'rounded-br-sm bg-cyan-600 text-white'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-500">
                    {isUser && msg.mode && (
                      <span className="inline-flex items-center gap-0.5 font-medium text-cyan-700 dark:text-cyan-400">
                        {msg.mode === 'voice' ? (
                          <>
                            <Mic className="h-2.5 w-2.5" />
                            {t.chatbot.voiceBadge}
                          </>
                        ) : (
                          t.chatbot.textBadge
                        )}
                      </span>
                    )}
                    <span>{new Date(msg.timestamp).toLocaleTimeString(locale)}</span>
                    {!isUser && 'speechSynthesis' in window && (
                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingThis ? stopSpeaking() : speakText(msg.text, msg.id)
                        }
                        title={isSpeakingThis ? t.chatbot.stopSpeak : t.chatbot.speakMsg}
                        className="inline-flex items-center gap-0.5 text-cyan-700 hover:underline dark:text-cyan-400"
                      >
                        {isSpeakingThis ? (
                          <Square className="h-2.5 w-2.5 fill-current" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-cyan-500" />
                <span>{t.chatbot.thinking}</span>
              </div>
            )}

            {listening && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-200">
                <div className="flex items-center gap-2 font-semibold">
                  <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                  {t.chatbot.listening}
                </div>
                {interimTranscript && (
                  <p className="mt-1 italic opacity-85">“{interimTranscript}”</p>
                )}
              </div>
            )}

            {voiceError && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                {voiceError}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Sugerencias rápidas */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
            {suggestions.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(prompt, 'text')}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-cyan-500/50 hover:bg-cyan-50 hover:text-cyan-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-cyan-500/15 dark:hover:text-cyan-200"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Barra de entrada por voz y escritura */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={sending}
              title={listening ? t.chatbot.micStop : t.chatbot.micStart}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition disabled:opacity-50 ${
                listening
                  ? 'animate-pulse border-rose-500 bg-rose-500 text-white shadow-md shadow-rose-500/30'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:border-cyan-500 hover:bg-cyan-50 hover:text-cyan-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-cyan-500 dark:hover:text-cyan-300'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.chatbot.placeholder}
              disabled={sending}
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              title={t.chatbot.send}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white transition hover:bg-cyan-500 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Botón flotante de apertura */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="group inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-gradient-to-r from-cyan-600 to-indigo-600 px-4 py-3 text-xs font-bold text-white shadow-lg shadow-cyan-900/30 transition hover:scale-105 hover:from-cyan-500 hover:to-indigo-500"
      >
        {isOpen ? (
          <X className="h-4 w-4" />
        ) : (
          <MessageSquare className="h-4 w-4 transition-transform group-hover:scale-110" />
        )}
        <span>{t.chatbot.fabLabel}</span>
        {!isOpen && (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
            <Mic className="h-3 w-3" />
          </span>
        )}
      </button>
    </div>
  );
}
