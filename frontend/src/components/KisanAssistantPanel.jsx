import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send } from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import AiReply from './AiReply.jsx';
import { tx } from '../i18n/runtime.js';
import { detectTextLanguage } from '../utils/langDetect.js';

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

/**
 * Grounded HarvQ Kisan Assistant powered by:
 * - Groq llama-3.3-70b-versatile (Gemini fallback) via POST /api/ai/assistant
 * - Bhashini ASR via POST /api/voice/asr
 * - Bhashini TTS via POST /api/voice/tts (browser speechSynthesis fallback)
 * - Bhashini Translate via POST /api/voice/translate
 */
export default function KisanAssistantPanel({ pincode = '' }) {
  const { session } = useAuth();
  const { lang } = useLanguage();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const mediaRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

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

  async function askAssistant(questionText) {
    const text = String(questionText || input).trim();
    if (!text || busy) return;
    setError('');
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setBusy(true);
    try {
      const detectedLang = detectTextLanguage(text, lang);
      const { data } = await api.post('/ai/assistant', {
        message: text,
        lang: detectedLang,
        detectedLang,
        pincode: pincode || session?.profile?.pincode || '',
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: data.reply, provider: data.provider },
      ]);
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
    <div className="card flex min-w-0 flex-col gap-4 bg-surface p-5">
      <div className="border-b border-border pb-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx("Groq + Bhashini Voice")}</p>
        <h2 className="text-h3 text-ink">{tx("HarvQ Kisan Assistant")}</h2>
        <p className="mt-0.5 text-small text-muted">
          {tx("Ask about crop MSP rates, moisture rules, nearest centres for your pincode, or your active booking.")}
        </p>
      </div>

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
              : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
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
        <input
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
    </div>
  );
}
