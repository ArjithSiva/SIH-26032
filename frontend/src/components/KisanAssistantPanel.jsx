import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send, Volume2 } from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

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
  const [speakingIdx, setSpeakingIdx] = useState(-1);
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
      const { data } = await api.post('/ai/assistant', {
        message: text,
        lang,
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

  async function handleListen(text, idx) {
    if (speakingIdx !== -1) return;
    setSpeakingIdx(idx);
    try {
      const { data } = await api.post('/voice/tts', { text, lang });
      if (data?.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => setSpeakingIdx(-1);
        audio.onerror = () => setSpeakingIdx(-1);
        await audio.play();
        return;
      }
    } catch {
      // Fallback to browser speechSynthesis.
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.onend = () => setSpeakingIdx(-1);
      utter.onerror = () => setSpeakingIdx(-1);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeakingIdx(-1);
    }
  }

  async function handleTranslate(text, idx) {
    try {
      const { data } = await api.post('/voice/translate', {
        text,
        sourceLang: 'en',
        targetLang: lang === 'en' ? 'ta' : lang,
      });
      if (data?.translatedText) {
        setMessages((prev) =>
          prev.map((m, i) => (i === idx ? { ...m, text: data.translatedText } : m))
        );
      }
    } catch {
      setError('Translation is temporarily unavailable.');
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
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/wav' });
          const audioBase64 = await blobToBase64(blob);
          setBusy(true);
          const { data } = await api.post('/voice/asr', {
            audioBase64,
            lang,
            audioFormat: 'wav',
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
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Groq + Bhashini Voice</p>
        <h2 className="text-h3 text-ink">HarvQ Kisan Assistant</h2>
        <p className="mt-0.5 text-small text-muted">
          Ask about crop MSP rates, moisture rules, nearest centres for your pincode, or your active booking.
        </p>
      </div>

      <div className="max-h-72 min-h-[140px] space-y-3 overflow-y-auto rounded-lg border border-border bg-paper p-3">
        {messages.length === 0 && (
          <p className="py-6 text-center text-small text-muted">
            Try asking: &ldquo;Which centre near 600100 accepts Groundnut?&rdquo; or &ldquo;What is Paddy max moisture?&rdquo;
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
            <p className="whitespace-pre-wrap break-words">{m.text}</p>
            {m.role === 'assistant' && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2">
                <button
                  type="button"
                  onClick={() => handleListen(m.text, idx)}
                  disabled={speakingIdx !== -1}
                  className="inline-flex items-center gap-1 rounded border border-border-strong bg-paper px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary-light"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{speakingIdx === idx ? 'Playing...' : 'Listen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTranslate(m.text, idx)}
                  className="rounded border border-border-strong bg-paper px-2 py-1 text-[11px] font-bold text-ink hover:bg-surface-alt"
                >
                  Translate ({lang === 'en' ? 'TA' : lang.toUpperCase()})
                </button>
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-small text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Thinking...</span>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded border border-danger/30 bg-danger-light px-3 py-2 text-small font-semibold text-danger">
          {error}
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
          placeholder="Type your question..."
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
          aria-label={recording ? 'Stop voice recording' : 'Speak question'}
        >
          {recording ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="btn-primary h-11 shrink-0 px-4"
          aria-label="Send question"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
