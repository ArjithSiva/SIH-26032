import { useEffect, useRef, useState } from 'react';
import { History, Loader2, MessageSquarePlus, MessageSquareText, Mic, MicOff, Send, Trash2 } from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import AiReply from './AiReply.jsx';
import { tx } from '../i18n/runtime.js';
import { detectTextLanguage } from '../utils/langDetect.js';
import {
  clearAiThreads,
  deleteAiThread,
  loadAiThreads,
  makeThreadId,
  saveAiThread,
  threadPreview,
} from '../utils/aiHistory.js';
import AppInput from './AppInput.jsx';

function detectAudioFormat(mimeType) {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('mp4') || m.includes('m4a')) return 'mp4';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  if (m.includes('flac')) return 'flac';
  return 'wav';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function formatThreadTime(ts) {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Grounded HarvQ Kisan Assistant powered by:
 * - Groq llama-3.3-70b-versatile (Gemini fallback) via POST /api/ai/assistant
 * - Bhashini ASR via POST /api/voice/asr
 * - Bhashini TTS via POST /api/voice/tts (browser speechSynthesis fallback)
 * - Bhashini Translate via POST /api/voice/translate
 * Includes per-user localStorage History tab (never sent to Bhashini automatically).
 */
export default function KisanAssistantPanel({ pincode = '' }) {
  const { session } = useAuth();
  const { lang } = useLanguage();
  const userId = session?.profile?._id || session?.profile?.id || 'guest';

  const [panelTab, setPanelTab] = useState('chat'); // 'chat' | 'history'
  const [tabDir, setTabDir] = useState('fwd');
  const [threadId, setThreadId] = useState(makeThreadId);
  const [threads, setThreads] = useState(() => loadAiThreads(userId));
  const [confirmClear, setConfirmClear] = useState(false);

  const switchTab = (next) => {
    if (next === panelTab) return;
    setTabDir(next === 'history' ? 'fwd' : 'back');
    if (next === 'history') setConfirmClear(false);
    setPanelTab(next);
  };

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const mediaRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    setThreads(loadAiThreads(userId));
  }, [userId]);

  useEffect(() => {
    return () => {
      if (mediaRef.current && mediaRef.current.state !== 'inactive') {
        try {
          mediaRef.current.onstop = null;
          mediaRef.current.stop();
        } catch {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  function startNewChat() {
    setThreadId(makeThreadId());
    setMessages([]);
    setInput('');
    setError('');
    setConfirmClear(false);
    switchTab('chat');
  }

  function openThread(thread) {
    setThreadId(thread.id);
    setMessages(Array.isArray(thread.messages) ? thread.messages : []);
    setError('');
    setConfirmClear(false);
    switchTab('chat');
  }

  function removeThread(id) {
    const next = deleteAiThread(userId, id);
    setThreads(next);
    if (id === threadId) {
      setThreadId(makeThreadId());
      setMessages([]);
    }
  }

  function confirmClearAll() {
    clearAiThreads(userId);
    setThreads([]);
    setConfirmClear(false);
    setThreadId(makeThreadId());
    setMessages([]);
  }

  async function askAssistant(questionText) {
    const text = String(questionText || input).trim();
    if (!text || busy) return;
    setError('');
    setInput('');
    switchTab('chat');
    const detectedLang = detectTextLanguage(text, lang);
    const withUser = [...messages, { role: 'user', text }];
    setMessages(withUser);
    setBusy(true);
    try {
      const { data } = await api.post('/ai/assistant', {
        message: text,
        lang: detectedLang,
        detectedLang,
        pincode: pincode || session?.profile?.pincode || '',
      });
      const withReply = [
        ...withUser,
        { role: 'assistant', text: data.reply, provider: data.provider },
      ];
      setMessages(withReply);
      const saved = saveAiThread(userId, {
        id: threadId,
        title: threadPreview(withReply),
        lang: detectedLang,
        updatedAt: Date.now(),
        messages: withReply,
      });
      setThreads(saved);
    } catch (err) {
      const { message: reason, detail } = err.response?.data || {};
      setError([reason || 'Kisan Assistant is temporarily unavailable.', detail].filter(Boolean).join(' — '));
    } finally {
      setBusy(false);
    }
  }

  async function toggleMic() {
    if (recording && mediaRef.current) {
      mediaRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      setError('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (streamRef.current === stream) streamRef.current = null;
        try {
          const mime = recorder.mimeType || 'audio/webm';
          const audioFormat = detectAudioFormat(mime);
          const blob = new Blob(chunksRef.current, { type: mime });
          const audioBase64 = await blobToBase64(blob);
          setBusy(true);
          const { data } = await api.post('/voice/asr', {
            audioBase64,
            lang,
            audioFormat,
          });
          setBusy(false);
          if (data?.transcript) {
            await askAssistant(data.transcript);
          } else {
            setError('Could not transcribe voice. Please try typing your question.');
          }
        } catch {
          setBusy(false);
          setError('Voice recognition is unavailable right now. Please type your question.');
        }
      };
      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission was denied.');
    }
  }

  return (
    <div className="card flex min-w-0 flex-col gap-4 bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx("Groq + Bhashini Voice")}</p>
          <h2 className="text-h3 text-ink">{tx("HarvQ Kisan Assistant")}</h2>
          <p className="mt-0.5 text-small text-muted">
            {tx("Ask about crop MSP rates, moisture rules, nearest centres for your pincode, or your active booking.")}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div
            className="relative inline-grid h-11 grid-cols-2 items-center rounded-xl border border-border-strong bg-surface-alt/70 p-1"
            role="tablist"
            aria-label={tx('Kisan Assistant views')}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-[7px] bg-primary shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${
                panelTab === 'history' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === 'chat'}
              onClick={() => switchTab('chat')}
              className={`relative z-10 flex h-full !min-h-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-0 text-sm font-semibold leading-none transition-colors duration-200 motion-reduce:transition-none ${
                panelTab === 'chat' ? 'text-white' : 'text-ink hover:text-primary'
              }`}
            >
              <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="leading-none">{tx('Chat')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === 'history'}
              onClick={() => switchTab('history')}
              className={`relative z-10 flex h-full !min-h-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-0 text-sm font-semibold leading-none transition-colors duration-200 motion-reduce:transition-none ${
                panelTab === 'history' ? 'text-white' : 'text-ink hover:text-primary'
              }`}
            >
              <History className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="leading-none">{tx('History')}</span>
              {threads.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none transition-colors duration-200 ${
                    panelTab === 'history' ? 'bg-white/25 text-white' : 'bg-primary-light text-primary'
                  }`}
                >
                  {threads.length}
                </span>
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={startNewChat}
            className="inline-flex h-11 !min-h-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border-strong bg-paper px-3.5 py-0 text-sm font-semibold leading-none text-primary transition-colors hover:bg-primary-light"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="leading-none">{tx('New chat')}</span>
          </button>
        </div>
      </div>

      <div key={panelTab} className={`flex flex-col gap-4 ${tabDir === 'fwd' ? 'animate-step-fwd' : 'animate-step-back'}`}>
      {panelTab === 'history' ? (
        <div className="space-y-3">
          {threads.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-small text-muted">
                {tx('{p0} saved conversations on this device', { p0: threads.length })}
              </p>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-danger/40 bg-paper px-3 text-[12px] font-bold text-danger hover:bg-danger-light"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tx('Clear all')}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="btn-outline min-h-[38px] px-3 py-1 text-[12px]"
                  >
                    {tx('Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={confirmClearAll}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-danger bg-danger px-3 py-1 text-[12px] font-bold text-white"
                  >
                    {tx('Confirm clear')}
                  </button>
                </div>
              )}
            </div>
          )}

          {threads.length === 0 ? (
            <div className="rounded-lg border border-border bg-paper px-4 py-8 text-center">
              <p className="text-p2 font-semibold text-ink">{tx('No saved chats yet')}</p>
              <p className="mt-1 text-small text-muted">
                {tx('Ask a question in the Chat tab and it will be saved here automatically.')}
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border-strong bg-paper">
              {threads.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-2 p-3 hover:bg-surface-alt/60">
                  <button
                    type="button"
                    onClick={() => openThread(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="line-clamp-2 break-words text-p2-strong text-ink">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      <span className="rounded bg-primary-light px-1.5 py-0.5 font-mono font-bold uppercase text-primary">
                        {item.lang || 'en'}
                      </span>
                      <span>{tx('{p0} msgs', { p0: item.messages.length })}</span>
                      <span>· {formatThreadTime(item.updatedAt)}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeThread(item.id)}
                    aria-label={tx('Delete conversation')}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border bg-surface text-muted hover:border-danger hover:bg-danger-light hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          <div className="max-h-72 min-h-[140px] space-y-3 overflow-y-auto rounded-lg border border-border bg-paper p-3">
            {messages.length === 0 && (
              <p className="py-6 text-center text-small text-muted">
                {tx("Try asking: “Which centre near 600100 accepts Groundnut?” or “What is Paddy max moisture?”")}
              </p>
            )}
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-lg border p-3 text-p2 ${
                  m.role === 'user'
                    ? 'ml-auto max-w-[85%] border-primary/30 bg-primary-light text-ink'
                    : 'mr-auto max-w-[92%] border-border bg-surface text-ink'
                }`}
              >
                {m.role === 'assistant'
                  ? <AiReply text={m.text} />
                  : <p className="selectable-text whitespace-pre-wrap break-words">{m.text}</p>}
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-small text-muted">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                <span>{tx("Thinking...")}</span>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded border border-danger/30 bg-danger-light px-3 py-2 text-small font-semibold text-danger">
              {tx(error)}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAssistant(input);
            }}
            className="flex items-center gap-2"
          >
            <AppInput
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tx("Type your question...")}
              className="field-input min-w-0 flex-1"
              disabled={busy}
            />
            <button
              type="button"
              onClick={toggleMic}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border transition-colors ${
                recording
                  ? 'border-danger bg-danger text-white'
                  : 'border-border-strong bg-paper text-primary hover:bg-primary-light'
              }`}
              aria-label={recording ? tx("Stop voice recording") : tx("Speak question")}
            >
              {recording ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="btn-primary h-11 shrink-0 px-4"
              aria-label={tx("Send question")}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </>
      )}
      </div>
    </div>
  );
}
