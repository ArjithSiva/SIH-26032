import { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, RotateCcw, CornerUpLeft, Volume2, VolumeX } from 'lucide-react';
import api from '../api/api.js';
import PhoneKeypad from '../components/PhoneKeypad.jsx';
import ThemedSelect from '../components/ThemedSelect.jsx';
import { speakText, cancelSpeech } from '../utils/speech.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { tx } from '../i18n/runtime.js';
import AppInput from '../components/AppInput.jsx';

const LANG_BY_KEY = { 1: 'en', 2: 'ta', 3: 'hi', 4: 'te' };
const LANG_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'ta', label: 'Tamil (தமிழ்)' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
  { value: 'te', label: 'Telugu (తెలుగు)' },
];

const OPTION_PHRASES = {
  en: { option: (n) => `Option ${n}.`, inDistrict: (d) => `in ${d} district.`, seatsLeft: (n) => `${n} seats left.` },
  ta: { option: (n) => `விருப்பம் ${n}.`, inDistrict: (d) => `${d} மாவட்டத்தில்.`, seatsLeft: (n) => `${n} இடங்கள் மீதம்.` },
  hi: { option: (n) => `विकल्प ${n}.`, inDistrict: (d) => `${d} जिले में।`, seatsLeft: (n) => `${n} सीटें बाकी हैं।` },
  te: { option: (n) => `ఎంపిక ${n}.`, inDistrict: (d) => `${d} జిల్లాలో.`, seatsLeft: (n) => `${n} సీట్లు మిగిలి ఉన్నాయి.` },
};

function formatTimer(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0');
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function IVRSimulator() {
  const { t } = useLanguage();
  const [muted, setMuted] = useState(false);
  const [mobileNumber, setMobileNumber] = useState('');
  const [connected, setConnected] = useState(false);
  const [farmer, setFarmer] = useState(null);
  const ivrTokenRef = useRef('');
  const [lang, setLang] = useState('en');

  const ivrAuthHeaders = () =>
    ivrTokenRef.current ? { Authorization: `Bearer ${ivrTokenRef.current}` } : {};

  const [step, setStep] = useState('idle');
  const [promptText, setPromptText] = useState('');
  const [captionLog, setCaptionLog] = useState([]);
  const [options, setOptions] = useState([]);
  const [flowData, setFlowData] = useState({});
  const [error, setError] = useState('');
  const [callSeconds, setCallSeconds] = useState(0);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const langRef = useRef(lang);
  langRef.current = lang;
  const historyRef = useRef([]);

  useEffect(() => {
    if (!connected) {
      setCallSeconds(0);
      return undefined;
    }
    const id = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [connected]);

  function pushHistory(action) {
    historyRef.current.push(action);
  }

  async function goBack() {
    const prevAction = historyRef.current.pop();
    if (prevAction) {
      await prevAction();
    } else {
      await playPrompt(step);
    }
  }

  function speak(text) {
    setCaptionLog((log) => [...log, text]);
    if (mutedRef.current) return;
    speakText(text, langRef.current);
  }

  async function speakOptions(items) {
    const phrases = OPTION_PHRASES[langRef.current] || OPTION_PHRASES.en;
    for (const item of items) {
      if (mutedRef.current) break;
      const sentence = `${phrases.option(item.key)} ${item.spoken}`;
      setCaptionLog((log) => [...log, sentence]);
      await speakText(sentence, langRef.current);
    }
  }

  async function playPrompt(stepKey, languageOverride) {
    const useLang = languageOverride || lang;
    try {
      const { data } = await api.get(`/ivr/prompt/${stepKey}`, { params: { lang: useLang } });
      setPromptText(data.text);
      speak(data.text);
    } catch {
      setPromptText('');
    }
  }

  async function startCall(e) {
    e.preventDefault();
    setError('');
    historyRef.current = [];
    try {
      const { data } = await api.get('/auth/farmer/lookup', { params: { mobileNumber } });
      ivrTokenRef.current = data.ivrToken || '';
      setFarmer(data);
      setConnected(true);
      const useLang = data.preferredLanguage || lang || 'en';
      setLang(useLang);
      setStep('language_select');
      await playPrompt('welcome', useLang);
      await playPrompt('language_select', useLang);
    } catch (err) {
      setError(err.response?.data?.message || t('ivrSimulator.error.notRegistered'));
    }
  }

  async function goToMainMenu() {
    setStep('main_menu');
    setOptions([]);
    setFlowData({});
    await playPrompt('main_menu');
  }

  async function loadCentres() {
    const { data } = await api.get('/centres');
    const items = data.slice(0, 9).map((c, i) => ({
      key: String(i + 1),
      label: `${tx(c.name)} (${tx(c.district)})`,
      value: c,
      spoken: `${c.name}, ${(OPTION_PHRASES[langRef.current] || OPTION_PHRASES.en).inDistrict(c.district)}`,
    }));
    setOptions(items);
    setStep('choose_centre');
    await playPrompt('choose_centre');
    await speakOptions(items);
  }

  async function loadDates(centre) {
    const { data } = await api.get('/slots/upcoming-dates', { params: { days: 5 } });
    const items = data.dates.map((d, i) => ({ key: String(i + 1), label: d, value: d, spoken: d }));
    setOptions(items);
    setFlowData((f) => ({ ...f, centre }));
    setStep('choose_date');
    await playPrompt('choose_date');
    await speakOptions(items);
  }

  async function loadSlots(date) {
    const { data } = await api.get('/slots', { params: { centreId: flowData.centre._id, date } });
    const available = data.slots.filter((s) => s.status === 'available');
    const items = available.slice(0, 9).map((s, i) => ({
      key: String(i + 1),
      label: `${s.startTime}-${s.endTime} (${s.remaining} left)`,
      value: s,
      spoken: `${s.startTime} to ${s.endTime}. ${(OPTION_PHRASES[langRef.current] || OPTION_PHRASES.en).seatsLeft(s.remaining)}`,
    }));
    setOptions(items);
    setFlowData((f) => ({ ...f, date }));
    setStep('choose_slot');
    await playPrompt('choose_slot');
    await speakOptions(items);
  }

  async function askBags(slot) {
    setFlowData((f) => ({ ...f, slot, bags: '' }));
    setOptions([]);
    setStep('enter_bags');
    await playPrompt('enter_bags');
  }

  async function confirmBooking(slot, bags) {
    try {
      const crop = flowData.centre.supportedCrops?.[0] || 'Paddy';
      const { data: booking } = await api.post(
        '/ivr/bookings',
        { farmerId: farmer._id, slotId: slot._id, crop, plannedQuantity: bags, channel: 'ivr' },
        { headers: ivrAuthHeaders() }
      );
      setFlowData((f) => ({ ...f, booking }));
      setStep('booking_confirmed');
      await playPrompt('booking_confirmed');
      speak(`Token ${booking.token.split('').join(' ')}`);
    } catch (err) {
      setError(err.response?.data?.message || t('ivrSimulator.error.bookingFailed'));
      setStep('main_menu');
    }
  }

  async function checkTokenStatus() {
    const { data } = await api.get(`/ivr/bookings/farmer/${farmer._id}`, { headers: ivrAuthHeaders() });
    if (!data.length) return speak('You have no bookings yet.');
    const latest = data[0];
    const { data: detail } = await api.get(`/ivr/bookings/token/${latest.token}`, { headers: ivrAuthHeaders() });
    speak(
      `Your latest token is ${latest.token.split('').join(' ')}. ${
        detail.queue.aheadCount > 0
          ? `${detail.queue.aheadCount} farmers are ahead of you.`
          : 'You are next or currently being served.'
      }`
    );
  }

  async function checkProcurementStatus() {
    const { data } = await api.get(`/ivr/bookings/farmer/${farmer._id}`, { headers: ivrAuthHeaders() });
    if (!data.length) return speak('You have no bookings yet.');
    speak(`Procurement stage: ${data[0].procurementStage.replace(/_/g, ' ')}.`);
  }

  async function checkPaymentStatus() {
    const { data } = await api.get(`/ivr/bookings/farmer/${farmer._id}`, { headers: ivrAuthHeaders() });
    if (!data.length) return speak('You have no bookings yet.');
    const b = data[0];
    speak(
      b.paymentStatus === 'completed'
        ? `Payment of rupees ${b.paidAmount} has been completed.`
        : `Payment status: ${b.paymentStatus.replace(/_/g, ' ')}.`
    );
  }

  async function handleKey(key) {
    if (key === '*' && step !== 'booking_confirmed') return goBack();

    if (step === 'language_select') {
      const chosen = LANG_BY_KEY[key];
      if (!chosen) return playPrompt('invalid_input').then(() => playPrompt('language_select'));
      setLang(chosen);
      pushHistory(() => { setStep('language_select'); return playPrompt('language_select'); });
      setStep('main_menu');
      await playPrompt('main_menu', chosen);
      return;
    }

    if (step === 'main_menu') {
      if (key === '1') { pushHistory(() => goToMainMenu()); return loadCentres(); }
      if (key === '2') return checkTokenStatus();
      if (key === '3') return checkProcurementStatus();
      if (key === '4') return checkPaymentStatus();
      if (key === '5') { pushHistory(() => goToMainMenu()); setStep('language_select'); return playPrompt('language_select'); }
      return playPrompt('invalid_input').then(() => playPrompt('main_menu'));
    }

    if (step === 'choose_centre') {
      const match = options.find((o) => o.key === key);
      if (!match) return playPrompt('invalid_input').then(() => playPrompt('choose_centre'));
      pushHistory(() => loadCentres());
      return loadDates(match.value);
    }

    if (step === 'choose_date') {
      const match = options.find((o) => o.key === key);
      if (!match) return playPrompt('invalid_input').then(() => playPrompt('choose_date'));
      pushHistory(() => loadDates(flowData.centre));
      return loadSlots(match.value);
    }

    if (step === 'choose_slot') {
      const match = options.find((o) => o.key === key);
      if (!match) return playPrompt('invalid_input').then(() => playPrompt('choose_slot'));
      pushHistory(() => loadSlots(flowData.date));
      return askBags(match.value);
    }

    if (step === 'enter_bags') {
      if (key === '#') {
        const bags = Number(flowData.bags);
        if (!bags) return playPrompt('invalid_input').then(() => playPrompt('enter_bags'));
        pushHistory(() => askBags(flowData.slot));
        return confirmBooking(flowData.slot, bags);
      }
      setFlowData((f) => ({ ...f, bags: `${f.bags || ''}${key}`.slice(0, 5) }));
      return undefined;
    }

    if (step === 'booking_confirmed') return goToMainMenu();
  }

  function endCall() {
    cancelSpeech();
    setConnected(false);
    ivrTokenRef.current = '';
    setFarmer(null);
    setStep('idle');
    setCaptionLog([]);
    setOptions([]);
    setFlowData({});
    setPromptText('');
    setError('');
    historyRef.current = [];
  }

  useEffect(() => () => cancelSpeech(), []);

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 md:py-10 animate-fade-in">

      <div className="border-b border-border pb-5">
        <p className="text-[12px] font-bold uppercase tracking-wider text-accent">{tx("Zero-Smartphone Channel")}</p>
        <h1 className="mt-1 text-h1">{t('ivrSimulator.title')}</h1>
        <p className="mt-1 max-w-2xl text-p2 text-muted">{t('ivrSimulator.subtitle')}</p>
      </div>

      {/* 2-Column Option A Interactive Handset Studio */}
      <div className="mt-7 grid grid-cols-1 items-start gap-8 lg:grid-cols-[360px_1fr]">
        {/* Left: Tactile Paddy-Green & Charcoal Phone Handset */}
        <div className="mx-auto w-full max-w-[360px] rounded-[28px] border-[4px] border-ink bg-ink p-4 shadow-card-hover">
          <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/20" />

          {/* Call Screen */}
          <div className="rounded-2xl border border-primary bg-primary p-4 text-white">
            <div className="flex items-center justify-between text-[11px] font-semibold text-white/80">
              <span>{connected ? tx("LIVE CALL") : tx("READY")}</span>
              <span className="font-mono">{connected ? formatTimer(callSeconds) : tx("HARVQ IVR")}</span>
            </div>

            {!connected ? (
              <form onSubmit={startCall} className="mt-4 space-y-3">
                <p className="text-small text-white/85">{t('ivrSimulator.callingFrom')}</p>
                <AppInput
                  required
                  pattern="[0-9]{10}"
                  inputMode="numeric"
                  className="w-full rounded-lg border border-white/30 bg-white/15 px-3 py-2.5 text-center font-mono text-[18px] font-semibold tracking-wider text-white placeholder:text-white/50 focus:border-accent-bright focus:outline-none"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="9876543211"
                />
                {error && <p className="rounded bg-danger/90 px-2.5 py-1.5 text-[12px] text-white">{tx(error)}</p>}
                <button type="submit" className="btn w-full bg-accent-bright text-ink hover:bg-accent-light">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span>{t('ivrSimulator.startCall')}</span>
                </button>
              </form>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="rounded-lg bg-white/10 p-3">
                  <p className="text-[11px] uppercase tracking-wider text-accent-light">{farmer?.name}</p>
                  <p className="mt-1 min-h-[56px] text-[13px] leading-snug text-white">
                    {promptText || tx("Connecting...")}
                  </p>
                </div>

                {step === 'enter_bags' && (
                  <p className="mt-2 font-mono text-h2 text-primary" aria-live="polite">{flowData.bags || '_'} #</p>
                )}
                {step === 'booking_confirmed' && flowData.booking && (
                  <div className="rounded-lg bg-accent-light px-3 py-2 text-center font-mono text-[14px] font-bold text-ink">
                    {flowData.booking.token}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 px-2 py-2 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{muted ? tx("Muted") : tx("Voice")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goBack}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 px-2 py-2 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    <CornerUpLeft className="h-3.5 w-3.5" />
                    <span>{tx("Back")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => playPrompt(step)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/15 px-2 py-2 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{tx("Replay")}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={endCall}
                  className="btn w-full bg-danger text-white hover:opacity-90"
                >
                  <PhoneOff className="h-4 w-4" aria-hidden="true" />
                  <span>{t('ivrSimulator.endCall')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Tactile Keypad */}
          <div className="mt-4 rounded-2xl bg-paper p-3">
            <PhoneKeypad onPress={handleKey} disabled={!connected || step === 'idle'} />
            <p className="mt-2 text-center text-[11px] font-semibold text-muted">{t('ivrSimulator.backHint')}</p>
          </div>
        </div>

        {/* Right: Active Menu Options + Call Transcript Panel */}
        <div className="space-y-5">
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-h3">{tx("Voice Language")}</h2>
                <p className="text-small text-muted">{tx("Pre-verified IVR prompts with Bhashini TTS playback.")}</p>
              </div>
              <ThemedSelect
                value={lang}
                onChange={setLang}
                options={LANG_OPTIONS}
                className="w-48"
              />
            </div>
          </div>

          <div className="card">
            <h2 className="text-h3">{tx("Active Step Options")}</h2>
            {!connected ? (
              <p className="mt-2 text-p2 text-muted">
                {tx("Enter a registered 10-digit mobile number (try")}{' '}<span className="font-mono font-semibold text-ink">9876543211</span>{tx(") and press Start Call to browse the voice menu via keypad.")}
              </p>
            ) : options.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {options.map((o) => (
                  <li key={o.key} className="flex items-center justify-between gap-3 rounded border border-border bg-paper px-3 py-2 text-p2">
                    <span>
                      <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded bg-primary font-mono text-xs font-bold text-white">
                        {o.key}
                      </span>
                      <span className="font-semibold text-ink">{tx(o.label)}</span>
                    </span>
                    <button type="button" onClick={() => handleKey(o.key)} className="btn-outline px-2.5 py-1 text-[12px]">{tx("Press {p0}", { p0: o.key })}</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-p2 text-muted">
                {tx("Current step:")}{' '}<span className="font-mono font-semibold text-primary">{step}</span>{tx(". Use the handset keypad (or press 1–5) to navigate.")}
              </p>
            )}
          </div>

          <div className="card">
            <h2 className="text-h3">{tx("Live Call Transcript")}</h2>
            {captionLog.length === 0 ? (
              <p className="mt-2 text-p2 text-muted">{tx("Spoken prompts and dynamic centre/slot readouts appear here.")}</p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1 text-p2">
                {captionLog.map((line, i) => (
                  <li key={i} className="rounded border border-border bg-paper px-3 py-2 text-ink">
                    {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
