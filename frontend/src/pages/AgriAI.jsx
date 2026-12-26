import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CloudRain,
  Clock,
  Info,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sprout,
  Upload,
  WifiOff,
} from 'lucide-react';
import api from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePWA } from '../context/PWAContext.jsx';
import ThemedSelect from '../components/ThemedSelect.jsx';
import ThemedNumberInput from '../components/ThemedNumberInput.jsx';
import { TN_DISTRICTS, districtFromProfile } from '../utils/districts.js';
import AiReply from '../components/AiReply.jsx';
import KisanAssistantPanel from '../components/KisanAssistantPanel.jsx';
import { MotionDiv, sectionMotion } from '../components/motion.js';
import { tx } from '../i18n/runtime.js';
import AppInput from '../components/AppInput.jsx';

const TABS = [
  { id: 'crops', labelKey: 'agriAi.tab.crops', icon: Sprout },
  { id: 'weather', labelKey: 'agriAi.tab.weather', icon: CloudRain },
  { id: 'vision', labelKey: 'agriAi.tab.vision', icon: Camera },
  { id: 'voice', labelKey: 'agriAi.tab.voice', icon: Mic },
  { id: 'insights', labelKey: 'agriAi.tab.insights', icon: Clock },
];

const SEASONS = [
  { value: 'kuruvai', label: 'Kuruvai (Jun–Sep)' },
  { value: 'samba', label: 'Samba (Aug–Jan)' },
  { value: 'thaladi', label: 'Thaladi (Sep–Feb)' },
  { value: 'navarai', label: 'Navarai (Dec–Apr)' },
  { value: 'summer', label: 'Summer / Chithirai (Mar–Jun)' },
];

const SOILS = [
  { value: 'any', label: 'Any Soil Type' },
  { value: 'alluvial', label: 'Alluvial (Delta)' },
  { value: 'clay', label: 'Clay' },
  { value: 'loam', label: 'Loam' },
  { value: 'red', label: 'Red Soil' },
  { value: 'black', label: 'Black Soil' },
  { value: 'sandy', label: 'Sandy' },
];

const WATER = [
  { value: 'any', label: 'Any Water Level' },
  { value: 'high', label: 'High (Canal / Abundant)' },
  { value: 'medium', label: 'Medium (Borewell / Tank)' },
  { value: 'low', label: 'Low (Rainfed)' },
];

const BAG_DEFAULTS = {
  Paddy: 42,
  Maize: 38,
  Groundnut: 18,
  Blackgram: 8,
  Greengram: 7,
  Ragi: 20,
  Sesame: 6,
};

function AiDisclaimerBanner({ text }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-accent/40 bg-accent-light/70 px-3.5 py-2.5 text-small text-ink">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

// Client-side image compression to <= ~1 MB JPEG before sending to Vision API.
async function compressImageToBase64(file, maxDim = 1200, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          previewUrl: dataUrl,
          base64: dataUrl.split(',')[1],
          mimeType: 'image/jpeg',
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function AgriAI() {
  const { session } = useAuth();
  const { t, lang } = useLanguage();
  const { online } = usePWA();

  const profileDistrict = districtFromProfile(session?.profile);
  const [activeTab, setActiveTab] = useState('crops');

  // Shared district: the farmer's own, unless they pick another one here.
  const [pickedDistrict, setDistrict] = useState('');
  const district = pickedDistrict || profileDistrict || 'Thanjavur';
  const needsDistrict = !pickedDistrict && !profileDistrict;

  // Tab 1: Crop Recommender
  const [season, setSeason] = useState('samba');
  const [soilType, setSoilType] = useState('alluvial');
  const [waterLevel, setWaterLevel] = useState('medium');
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [recResult, setRecResult] = useState(null);

  // Tab 2: Weather & Bag Estimator
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [forecast, setForecast] = useState(null);
  const [estCrop, setEstCrop] = useState('Paddy');
  const [estAcres, setEstAcres] = useState('2');
  const [mspRates, setMspRates] = useState([]);

  // Tab 3: Vision Disease & Grain Quality
  const [visionMode, setVisionMode] = useState('disease');
  const [visionCrop, setVisionCrop] = useState('Paddy');
  const [visionImage, setVisionImage] = useState(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionError, setVisionError] = useState('');
  const [visionResult, setVisionResult] = useState(null);

  // Tab 4: Voice-First Assistant
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [recording, setRecording] = useState(false);
  const mediaRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    return () => {
      if (mediaRef.current && mediaRef.current.state !== 'inactive') {
        try {
          mediaRef.current.onstop = null;
          mediaRef.current.stop();
        } catch {
          // Ignore stop errors during unmount.
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Tab 5: Insights
  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  useEffect(() => {
    api.get('/admin/crop-rates').then(({ data }) => {
      if (Array.isArray(data)) setMspRates(data);
    }).catch(() => {});
  }, []);

  const estBags = useMemo(() => {
    const acres = Number(estAcres);
    if (!Number.isFinite(acres) || acres <= 0) return 0;
    return Math.round(acres * (BAG_DEFAULTS[estCrop] || 20));
  }, [estCrop, estAcres]);

  const estRate = useMemo(() => {
    const match = mspRates.find((r) => String(r.crop || '').toLowerCase() === estCrop.toLowerCase());
    return match ? Number(match.ratePerUnit) : 0;
  }, [mspRates, estCrop]);

  async function runCropRecommender() {
    if (!online) return;
    setRecLoading(true);
    setRecError('');
    try {
      const { data } = await api.post('/ai/recommend-crops', {
        district,
        season,
        soilType,
        waterAvailability: waterLevel,
        lang,
      });
      setRecResult(data);
    } catch (err) {
      setRecError(err.response?.data?.message || 'Could not generate crop recommendations.');
    } finally {
      setRecLoading(false);
    }
  }

  async function loadWeather() {
    if (!online) return;
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const { data } = await api.get('/ai/weather', { params: { district } });
      setForecast(data);
    } catch (err) {
      setWeatherError(err.response?.data?.message || 'Could not fetch Open-Meteo weather forecast.');
    } finally {
      setWeatherLoading(false);
    }
  }

  async function handlePhotoSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVisionError('');
    setVisionResult(null);
    try {
      const compressed = await compressImageToBase64(file);
      setVisionImage(compressed);
    } catch (err) {
      setVisionError(err.message);
    }
  }

  async function runVisionCheck() {
    if (!online || !visionImage) return;
    setVisionLoading(true);
    setVisionError('');
    try {
      const { data } = await api.post('/ai/vision-check', {
        imageBase64: visionImage.base64,
        imageMimeType: visionImage.mimeType,
        mode: visionMode,
        crop: visionCrop,
        lang,
      });
      setVisionResult(data);
    } catch (err) {
      setVisionError(err.response?.data?.message || 'Could not analyze image.');
    } finally {
      setVisionLoading(false);
    }
  }

  async function sendChat(textOverride) {
    const message = String(textOverride ?? chatInput).trim();
    if (!message || !online) return;
    setChatLoading(true);
    setChatError('');
    setChatInput('');
    const nextHistory = [...chatHistory, { role: 'user', content: message }];
    setChatHistory(nextHistory);
    try {
      const { data } = await api.post('/ai/chat', {
        message,
        history: chatHistory.slice(-6),
        lang,
        district,
      });
      setChatHistory([...nextHistory, { role: 'assistant', content: data.reply, meta: data.meta }]);
    } catch (err) {
      setChatError(err.response?.data?.message || 'Assistant is temporarily unavailable.');
    } finally {
      setChatLoading(false);
    }
  }

  async function toggleRecording() {
    if (recording && mediaRef.current) {
      mediaRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setChatError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      setChatError('');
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
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const form = new FormData();
        form.append('audio', blob, 'voice.webm');
        form.append('language', lang);
        setChatLoading(true);
        try {
          const { data } = await api.post('/ai/stt', form);
          if (data.transcript) {
            await sendChat(data.transcript);
          }
        } catch (err) {
          setChatError(err.response?.data?.message || 'Voice transcription failed. Try typing instead.');
          setChatLoading(false);
        }
      };
      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setChatError('Microphone permission was denied.');
    }
  }

  async function loadInsights() {
    if (!online) return;
    setInsightsLoading(true);
    setInsightsError('');
    try {
      const { data } = await api.get('/ai/insights', { params: { district } });
      setInsights(data);
    } catch (err) {
      setInsightsError(err.response?.data?.message || 'Could not load procurement insights.');
    } finally {
      setInsightsLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'weather' && !forecast && online) loadWeather();
    if (activeTab === 'insights' && !insights && online) loadInsights();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-10">

      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-accent">
            {t('agriAi.kicker')}
          </p>
          <h1 className="mt-1 text-h1">{t('agriAi.title')}</h1>
          <p className="mt-1 max-w-2xl text-p2 text-muted">{t('agriAi.subtitle')}</p>
        </div>
        <div className="w-full md:w-64">
          <label className="mb-1 block text-small-strong text-muted">{tx("District")}</label>
          <ThemedSelect
            value={needsDistrict ? '' : district}
            searchable
            onChange={(val) => {
              setDistrict(val);
              setForecast(null);
            }}
            options={TN_DISTRICTS.map((d) => ({ value: d, label: d }))}
            placeholder={tx("Select district")}
          />
          {needsDistrict && (
            <p className="mt-1 text-small text-accent">
              {tx("Choose your district, or")}{' '}<Link to="/farmer/profile" className="font-bold">{tx("add it to your profile")}</Link>.
            </p>
          )}
        </div>
      </div>

      {!online && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-accent bg-accent-light px-4 py-2.5 text-small-strong text-accent">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx("{p0} — AI and live weather tools require an internet connection.", { p0: t('pwa.needsInternet') })}</span>
        </div>
      )}

      {/* Disclaimer */}
      <div className="mt-4">
        <AiDisclaimerBanner text={t('agriAi.disclaimer')} />
      </div>

      {/* Grounded Kisan Assistant (Groq + Bhashini Voice ASR/TTS/Translate) */}
      <div className="mt-5">
        <KisanAssistantPanel pincode={session?.profile?.pincode || ''} />
      </div>

      {/* Tab Strip */}
      <div className="mt-6 grid grid-cols-2 gap-2 border-b border-border pb-3 sm:flex sm:flex-wrap" role="tablist" aria-label={tx("Agri AI tools")}>
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const spanFull = idx === TABS.length - 1 && TABS.length % 2 === 1;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-full border-[1.5px] px-3 py-2 text-center text-small-strong transition-colors active:scale-[0.98] sm:px-4 ${
                spanFull ? 'col-span-2 sm:col-span-1' : ''
              } ${
                active
                  ? 'border-primary bg-primary text-white'
                  : 'border-border-strong bg-surface text-ink hover:border-primary hover:bg-primary-light hover:text-primary'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-words leading-tight">{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>

      <MotionDiv key={activeTab} className="animate-enter mt-6" {...sectionMotion}>
        {/* TAB 1: Crop & Variety Recommender */}
        {activeTab === 'crops' && (
          <div className="space-y-5">
            <div className="card grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-small-strong text-muted">{tx("Season")}</label>
                <ThemedSelect value={season} onChange={setSeason} options={SEASONS} />
              </div>
              <div>
                <label className="mb-1 block text-small-strong text-muted">{tx("Soil Type")}</label>
                <ThemedSelect value={soilType} onChange={setSoilType} options={SOILS} />
              </div>
              <div>
                <label className="mb-1 block text-small-strong text-muted">{tx("Water Availability")}</label>
                <ThemedSelect value={waterLevel} onChange={setWaterLevel} options={WATER} />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={recLoading || !online}
                  onClick={runCropRecommender}
                  className="btn-primary w-full disabled:opacity-60"
                >
                  <Sprout className="h-4 w-4" aria-hidden="true" />
                  <span>{recLoading ? tx("Analyzing...") : !online ? t('pwa.needsInternet') : tx("Get Recommendations")}</span>
                </button>
              </div>
            </div>

            {recError && (
              <div className="card flex items-center justify-between gap-3 border-danger bg-danger-light text-danger">
                <p className="text-p2 font-medium">{recError}</p>
                <button type="button" onClick={runCropRecommender} className="btn-outline px-3 py-1.5 text-small">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />{' '}{tx("Retry")}
                </button>
              </div>
            )}

            {recResult && (
              <div className="space-y-5">
                <div className="card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-h3">{tx("AI Agronomist Summary ({p0})", { p0: tx(recResult.season?.name) })}</h2>
                    <span className="badge bg-primary-light font-mono text-[11px] text-primary">
                      {recResult.meta?.provider} · {recResult.meta?.model}
                    </span>
                  </div>
                  <div className="mt-3 text-p2 text-ink"><AiReply text={recResult.aiSummary || ''} /></div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {(recResult.recommendations || []).slice(0, 6).map((c) => (
                    <div key={c.crop} className="card card-hover">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-h3 text-ink">{tx(c.crop)}</h3>
                        <span className="badge bg-accent-light font-mono text-accent">{tx("Score {p0}", { p0: c.score })}</span>
                      </div>
                      <p className="mt-1 text-small text-muted">{tx("{p0} · {p1} days · ~{p2} bags/acre", { p0: c.category, p1: c.durationDays, p2: c.avgBagsPerAcre })}</p>
                      <p className="mt-2 text-small font-semibold text-ink">
                        {tx("Varieties:")}{' '}{c.varieties?.slice(0, 3).join(', ')}
                      </p>
                      {c.officialMsp ? (
                        <p className="mt-2 rounded bg-primary-light px-2.5 py-1.5 text-small-strong text-primary">{tx("Official MSP: ₹{p0}/{p1} · {p2} DPC(s) in {p3}", { p0: c.officialMsp.ratePerUnit, p1: c.officialMsp.unit, p2: c.nearbyDpcCount, p3: tx(district) })}</p>
                      ) : (
                        <p className="mt-2 text-small text-muted">{tx("Not currently listed under Admin DPC MSP")}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Rain-Risk Advisor & Bag Estimator */}
        {activeTab === 'weather' && (
          <div className="space-y-5">
            <div className="card">
              <h2 className="text-h3">{tx("Yield & Official MSP Payout Estimator")}</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-small-strong text-muted">{tx("Crop")}</label>
                  <ThemedSelect
                    value={estCrop}
                    onChange={setEstCrop}
                    options={Object.keys(BAG_DEFAULTS).map((k) => ({ value: k, label: k }))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-small-strong text-muted">{tx("Cultivated Area (Acres)")}</label>
                  <ThemedNumberInput
                    min={0.5}
                    step={0.5}
                    allowDecimal
                    unit="acres"
                    value={estAcres}
                    onChange={setEstAcres}
                  />
                </div>
                <div className="rounded-lg border border-border bg-primary-light p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{tx("Estimated Yield & Payout")}</p>
                  <p className="mt-1 font-mono text-[22px] font-bold text-primary">{tx("{p0} bags", { p0: estBags })}</p>
                  <p className="text-small text-muted">
                    {estRate ? tx("≈ ₹{p0} at ₹{p1}/bag MSP", { p0: (estBags * estRate).toLocaleString('en-IN'), p1: estRate }) : tx("No DPC MSP rate set")}
                  </p>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-h3">{tx("16-Day Rain Risk & Harvest Drying Window ({p0})", { p0: tx(district) })}</h2>
                  <p className="text-small text-muted">{tx("Powered by live Open-Meteo forecast — align your HarvQ 30-day slot booking with dry days.")}</p>
                </div>
                <button type="button" onClick={loadWeather} disabled={weatherLoading || !online} className="btn-outline px-3 py-1.5 text-small">
                  <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} aria-hidden="true" />{' '}{tx("Refresh")}
                </button>
              </div>
              {weatherError && <p className="mt-3 text-small text-danger">{weatherError}</p>}
              {forecast?.days?.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                  {forecast.days.map((d) => (
                    <div
                      key={d.date}
                      className={`rounded-lg border p-2.5 text-center ${
                        d.risk === 'high'
                          ? 'border-danger/50 bg-danger-light'
                          : d.risk === 'moderate'
                          ? 'border-accent/50 bg-accent-light'
                          : 'border-primary/30 bg-primary-light/60'
                      }`}
                    >
                      <p className="font-mono text-[11px] font-bold text-ink">{d.date.slice(5)}</p>
                      <p className="mt-1 font-mono text-small-strong text-ink">{Math.round(d.tempMax)}°C</p>
                      <p className="text-[11px] text-muted">{tx("{p0} mm", { p0: d.rainMm.toFixed(1) })}</p>
                      <span className="mt-1 inline-block text-[10px] font-bold uppercase text-ink">{d.risk}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-4">
                <Link to="/farmer/book" className="btn-primary">{tx("Book Dry-Day Slot in Calendar")}</Link>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Crop Disease & Grain-Quality Vision Check */}
        {activeTab === 'vision' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="card space-y-4">
              <h2 className="text-h3">{tx("Crop Photo & Grain-Quality Check")}</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-small-strong text-muted">{tx("Inspection Mode")}</label>
                  <ThemedSelect
                    value={visionMode}
                    onChange={setVisionMode}
                    options={[
                      { value: 'disease', label: 'Leaf Disease / Pest' },
                      { value: 'grain_quality', label: 'Pre-Procurement Grain Quality' },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-small-strong text-muted">{tx("Crop")}</label>
                  <ThemedSelect
                    value={visionCrop}
                    onChange={setVisionCrop}
                    options={Object.keys(BAG_DEFAULTS).map((k) => ({ value: k, label: k }))}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border-strong bg-paper p-6 text-center hover:border-primary">
                <Upload className="h-6 w-6 text-primary" aria-hidden="true" />
                <span className="mt-2 text-p2-strong text-ink">{tx("Choose or capture a photo")}</span>
                <span className="text-small text-muted">{tx("Automatically compressed to ≤ 1 MB JPEG before upload")}</span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhotoSelected} className="sr-only" />
              </label>

              {visionImage && (
                <img
                  src={visionImage.previewUrl}
                  alt={tx("Selected crop or grain sample")}
                  className="max-h-64 w-full rounded-lg border border-border object-cover"
                />
              )}

              <button
                type="button"
                disabled={!visionImage || visionLoading || !online}
                onClick={runVisionCheck}
                className="btn-primary w-full disabled:opacity-60"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>{visionLoading ? tx("Inspecting Photo...") : !online ? t('pwa.needsInternet') : tx("Analyze Photo")}</span>
              </button>

              {visionError && <p className="text-small text-danger">{visionError}</p>}
            </div>

            <div className="card">
              <h2 className="text-h3">{tx("Structured Inspection Report")}</h2>
              {!visionResult ? (
                <p className="mt-3 text-p2 text-muted">
                  {tx("Upload a clear daylight photo of a leaf or harvested grain sample to receive a structured check.")}
                </p>
              ) : (
                <div className="mt-4 space-y-3 text-p2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-p1-strong text-ink">{visionResult.analysis?.likelyIssue}</p>
                    <span className="badge bg-accent-light text-accent">{tx("Confidence: {p0} · Severity: {p1}", { p0: visionResult.analysis?.confidence, p1: visionResult.analysis?.severity })}</span>
                  </div>
                  <span className="badge bg-primary-light font-mono text-[11px] text-primary">
                    {visionResult.meta?.provider} · {visionResult.meta?.model}
                  </span>
                  {Array.isArray(visionResult.analysis?.observations) && (
                    <div>
                      <h3 className="text-small-strong uppercase text-muted">{tx("Observations")}</h3>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {visionResult.analysis.observations.map((o, i) => <li key={i}>{o}</li>)}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(visionResult.analysis?.immediateSteps) && (
                    <div>
                      <h3 className="text-small-strong uppercase text-muted">{tx("Recommended Steps")}</h3>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {visionResult.analysis.immediateSteps.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(visionResult.analysis?.procurementTips) && (
                    <div>
                      <h3 className="text-small-strong uppercase text-muted">{tx("Pre-Procurement DPC Tips")}</h3>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {visionResult.analysis.procurementTips.map((tip, i) => <li key={i}>{tip}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: Voice-First Regional Agri Assistant */}
        {activeTab === 'voice' && (
          <div className="card space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="text-h3">{tx("Voice & Chat Agri Assistant")}</h2>
                <p className="text-small text-muted">{tx("Ask about moisture, drying, varieties, or your next HarvQ DPC slot in your selected language.")}</p>
              </div>
              <button
                type="button"
                onClick={toggleRecording}
                disabled={!online}
                className={`btn ${recording ? 'bg-danger text-white' : 'btn-outline'} shrink-0`}
              >
                {recording ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
                <span>{recording ? tx("Stop Recording") : tx("Speak")}</span>
              </button>
            </div>

            <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-border bg-paper p-4">
              {chatHistory.length === 0 && (
                <p className="text-center text-p2 text-muted">
                  {tx("Try asking: \"What moisture % should paddy have before bringing to a DPC?\"")}
                </p>
              )}
              {chatHistory.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg p-3 text-p2 ${
                    m.role === 'user'
                      ? 'ml-auto max-w-[85%] bg-primary text-white'
                      : 'max-w-[90%] border border-border bg-surface text-ink'
                  }`}
                >
                  {m.role === 'user' ? <p className="whitespace-pre-line">{m.content}</p> : <AiReply text={m.content} />}
                  {m.meta && (
                    <p className="mt-1 font-mono text-[10px] text-muted">
                      {m.meta.provider} · {m.meta.model}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {chatError && <p className="text-small text-danger">{chatError}</p>}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat();
              }}
              className="flex gap-2"
            >
              <AppInput
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={tx("Type your farming or booking question...")}
                className="input flex-1"
              />
              <button type="submit" disabled={chatLoading || !online || !chatInput.trim()} className="btn-primary shrink-0 disabled:opacity-60">
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{chatLoading ? '...' : tx("Send")}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: Wait-Time & MSP Insights */}
        {activeTab === 'insights' && (
          <div className="space-y-5">
            {insightsError && <p className="text-small text-danger">{insightsError}</p>}
            {insightsLoading ? (
              <div className="card text-p2 text-muted">{tx("Loading live procurement insights...")}</div>
            ) : insights ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="card">
                    <p className="text-small-strong uppercase text-muted">{tx("Open DPC Centres ({p0})", { p0: tx(district) })}</p>
                    <p className="mt-1 text-[28px] font-bold text-primary">{insights.centreCount}</p>
                  </div>
                  <div className="card">
                    <p className="text-small-strong uppercase text-muted">{tx("Active Queue Bookings")}</p>
                    <p className="mt-1 text-[28px] font-bold text-ink">{insights.activeBookingsStatewide}</p>
                  </div>
                  <div className="card">
                    <p className="text-small-strong uppercase text-muted">{tx("Avg. Processing Pace")}</p>
                    <p className="mt-1 font-mono text-[24px] font-bold text-primary">{tx("~{p0} min/farmer", { p0: insights.estMinutesPerFarmer })}</p>
                  </div>
                </div>

                <div className="card overflow-hidden p-0">
                  <div className="border-b border-border px-5 py-3">
                    <h2 className="text-p1-strong text-ink">{tx("Official Admin MSP Baseline")}</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] text-left text-p2">
                      <thead>
                        <tr className="border-b border-border bg-surface-alt/70 text-[12px] font-bold text-muted">
                          <th className="px-4 py-2.5">{tx("Crop")}</th>
                          <th className="px-4 py-2.5">{tx("Official MSP")}</th>
                          <th className="px-4 py-2.5">{tx("Reference Note")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {(insights.mspRates || []).map((r) => (
                          <tr key={r.crop}>
                            <td className="px-4 py-3 font-semibold text-ink">{tx(r.crop)}</td>
                            <td className="px-4 py-3 font-mono font-bold text-primary">₹{r.ratePerUnit}/{r.unit}</td>
                            <td className="px-4 py-3 text-small text-muted">{r.mandiReferenceNote}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        )}
      </MotionDiv>
    </div>
  );
}
