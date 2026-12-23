import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Download } from 'lucide-react';
import api from '../api/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePWA } from '../context/PWAContext.jsx';
import { AnimatedContent, FadeContent, CountUp, SplitText } from '../components/reactbits/index.js';
import { tx } from '../i18n/runtime.js';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Register & Verify Land',
    body: 'Complete mobile OTP, demo Aadhar verification, separate residence vs. land location, Patta/Chitta, and optional lease PDF upload.',
  },
  {
    step: '02',
    title: 'Choose Crop & Book Slot',
    body: 'See official MSP per bag live, pick a nearby open DPC that accepts your crop, and reserve a calendar date up to 30 days ahead.',
  },
  {
    step: '03',
    title: 'Show Receipt-Style QR Pass',
    body: 'Your composite token and scannable QR gate pass stay ready for fast yard check-in — printable and shareable.',
  },
  {
    step: '04',
    title: 'Weigh & Track Payment',
    body: 'Follow check-in queue order, weighing, procurement stage, and estimated DBT payment date in real time.',
  },
];

const TOKEN_PARTS = [
  { code: 'TNJ-014', label: 'Centre Code', detail: 'Unique TNCSC district + sequence' },
  { code: '20261220', label: 'Date', detail: 'Scheduled procurement day' },
  { code: 'PADDY', label: 'Crop', detail: 'Selected MSP commodity' },
  { code: 'S3', label: 'Slot No.', detail: 'Time window order for the day' },
  { code: 'Q05', label: 'Daily Queue', detail: '1-based arrival position' },
];

export default function Landing() {
  const { t } = useLanguage();
  const { isStandalone, triggerInstall } = usePWA();
  const [stats, setStats] = useState({ centres: 873, districts: 22, crops: [] });

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/centres').catch(() => ({ data: [] })),
      api.get('/admin/crop-rates').catch(() => ({ data: [] })),
    ]).then(([centresRes, cropsRes]) => {
      if (!active) return;
      const centres = Array.isArray(centresRes.data) ? centresRes.data : [];
      const crops = Array.isArray(cropsRes.data) ? cropsRes.data : [];
      const districtSet = new Set(centres.map((c) => c.district).filter(Boolean));
      setStats({
        centres: centres.length || 873,
        districts: districtSet.size || 22,
        crops,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const paddyRate = stats.crops.find((c) => c.crop?.toLowerCase() === 'paddy')?.ratePerUnit || 1075;

  return (
    <div className="bg-paper text-ink">
      {/* ================= HERO (Photo-Rich Option A) ================= */}
      <section className="relative overflow-hidden border-b border-border bg-primary text-white">
        <img
          src="/images/hero-paddy-field.jpg"
          alt={tx("Lush green paddy fields in Tamil Nadu during harvest season")}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(20, 83, 45, 0.78) 0%, rgba(20, 83, 45, 0.48) 55%, rgba(20, 83, 45, 0.16) 100%)',
          }}
        />

        <div className="relative mx-auto max-w-6xl px-5 py-14 md:py-24">
          <div className="max-w-2xl">
            <h1 className="text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-white md:text-[46px]">
              <SplitText text={t('landing.hero.headline')} />
            </h1>

            <FadeContent delay={0.18}>
              <p className="mt-4 max-w-xl text-p1 text-white/90">
                {t('home.tagline') ||
                  tx("HarvQ connects farmers with open TNCSC Direct Procurement Centres through a transparent, dual-channel queue — online web app or keypad IVR voice simulator.")}
              </p>
            </FadeContent>

            <FadeContent delay={0.28}>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/farmer/register" className="btn bg-accent-bright text-ink hover:bg-accent-light">
                  {t('home.cta.register')}
                </Link>
                <Link
                  to="/ivr"
                  className="btn border-[1.5px] border-white/60 bg-white/10 text-white hover:bg-white/20"
                >
                  {t('landing.hero.tryIvr')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {!isStandalone && (
                  <button
                    type="button"
                    onClick={triggerInstall}
                    className="btn border-[1.5px] border-accent-light/60 bg-transparent text-accent-light hover:bg-white/10"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>{t('home.cta.installApp.label')}</span>
                  </button>
                )}
              </div>
              <Link
                to="/centres/schedules"
                className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/40 bg-black/20 px-4 py-1.5 text-p2 font-semibold text-white no-underline backdrop-blur-[2px] transition-colors hover:border-accent-light hover:bg-white/20"
              >
                <Calendar className="h-4 w-4 text-accent-light" aria-hidden="true" />
                <span>{t('nav.centres')} {t('landing.hero.noLoginSuffix')}</span>
                <ArrowRight className="h-4 w-4 text-accent-light" aria-hidden="true" />
              </Link>
            </FadeContent>
          </div>

        </div>
      </section>

      {/* ================= LIVE STATEWIDE SNAPSHOT ================= */}
      <section className="border-b border-border bg-surface-alt" aria-label={tx("Live statewide procurement stats")}>
        <div className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
          <div className="border-b border-r border-border px-5 py-6 md:border-b-0">
            <div className="text-[30px] font-bold leading-none text-primary">
              <CountUp to={stats.centres} />
            </div>
            <p className="mt-1.5 text-small-strong text-muted">{t('landing.stats.openCentres')}</p>
          </div>
          <div className="border-b border-border px-5 py-6 md:border-b-0 md:border-r">
            <div className="text-[30px] font-bold leading-none text-primary">
              <CountUp to={stats.districts} />
            </div>
            <p className="mt-1.5 text-small-strong text-muted">{t('landing.stats.districts')}</p>
          </div>
          <div className="border-r border-border px-5 py-6">
            <div className="text-[30px] font-bold leading-none text-accent">
              <CountUp to={paddyRate} prefix="₹" />
            </div>
            <p className="mt-1.5 text-small-strong text-muted">{t('landing.stats.paddyMsp')}</p>
          </div>
          <div className="px-5 py-6">
            <div className="text-[30px] font-bold leading-none text-primary">
              <CountUp to={22} />
            </div>
            <p className="mt-1.5 text-small-strong text-muted">{t('landing.stats.languages')}</p>
          </div>
        </div>
      </section>

      {/* Live MSP Ticker Strip */}
      {stats.crops.length > 0 && (
        <div className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-2.5 text-small">
            <span className="shrink-0 font-bold uppercase tracking-wider text-accent">{t('landing.stats.officialMsp')}</span>
            <div className="marquee min-w-0 flex-1 overflow-hidden whitespace-nowrap">
              <div className="marquee-track">
                {[0, 1].map((copy) => (
                  <ul key={copy} aria-hidden={copy === 1 || undefined} className="flex shrink-0 gap-6 pr-6">
                    {stats.crops.map((c) => (
                      <li key={c._id || c.crop} className="font-medium text-ink">
                        {tx(c.crop)}:{' '}
                        <strong className="font-mono text-primary">
                          ₹{Number(c.ratePerUnit).toLocaleString('en-IN')}/{c.unit || tx("bag")}
                        </strong>
                      </li>
                    ))}
                  </ul>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= THE PROBLEM & PHOTO STORY ================= */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <AnimatedContent>
          <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-border bg-surface shadow-card md:grid-cols-2">
            <img
              src="/images/harvest-grains.jpg"
              alt={tx("Harvested paddy crop being collected in an Indian farm field")}
              loading="lazy"
              className="h-64 w-full object-cover md:h-full"
            />
            <div className="flex flex-col justify-center p-7 md:p-9">
              <span className="text-[12px] font-bold uppercase tracking-wider text-accent">
                {t('landing.problem.kicker')}
              </span>
              <h2 className="mt-2 text-h2">
                {t('home.photoBanner.heading') || tx("Fair, predictable procurement without wasted days at the yard.")}
              </h2>
              <p className="mt-3 text-p2 text-muted">
                {t('landing.problem.body')}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/farmer/register" className="btn-primary">
                  {t('landing.problem.ctaRegister')}
                </Link>
                <Link to="/centres/schedules" className="btn-outline">
                  {t('landing.problem.ctaTimings')}
                </Link>
              </div>
            </div>
          </div>
        </AnimatedContent>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section className="border-y border-border bg-surface-alt/60 py-14">
        <div className="mx-auto max-w-6xl px-5">
          <AnimatedContent>
            <h2 className="text-h2">{t('landing.how.heading')}</h2>
            <p className="mt-1 text-p2 text-muted">
              {t('landing.how.subtitle')}
            </p>
          </AnimatedContent>
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item, i) => (
              <AnimatedContent key={item.step} delay={i * 0.06}>
                <div className="card card-hover h-full">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded bg-primary-light font-mono text-small-strong text-primary">
                    {item.step}
                  </span>
                  <h3 className="mt-3 text-h3">{tx(item.title)}</h3>
                  <p className="mt-2 text-p2 text-muted">{tx(item.body)}</p>
                </div>
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      {/* ================= DUAL-CHANNEL SPOTLIGHT ================= */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <AnimatedContent>
          <h2 className="text-h2">{t('landing.channels.heading')}</h2>
          <p className="mt-1 text-p2 text-muted">
            {t('landing.channels.subtitle')}
          </p>
        </AnimatedContent>

        <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2">
          <AnimatedContent delay={0.05}>
            <div className="card card-hover h-full">
              <span className="badge bg-primary-light text-primary">{t('landing.channels.ch1Badge')}</span>
              <h3 className="mt-3 text-h3">{t('landing.channels.ch1Title')}</h3>
              <p className="mt-2 text-p2 text-muted">
                {t('landing.channels.ch1Body')}
              </p>
              <Link to="/farmer/register" className="btn-primary mt-5 w-fit">
                {t('landing.channels.ch1Cta')}
              </Link>
            </div>
          </AnimatedContent>

          <AnimatedContent delay={0.12}>
            <div className="card card-hover h-full">
              <span className="badge bg-accent-light text-accent">{t('landing.channels.ch2Badge')}</span>
              <h3 className="mt-3 text-h3">{t('landing.channels.ch2Title')}</h3>
              <p className="mt-2 text-p2 text-muted">
                {t('landing.channels.ch2Body')}
              </p>
              <Link to="/ivr" className="btn-accent mt-5 w-fit">
                {t('landing.ivr.cta') || tx("Open IVR Simulator")}
              </Link>
            </div>
          </AnimatedContent>
        </div>
      </section>

      {/* ================= COMPOSITE TOKEN ANATOMY ================= */}
      <section className="mx-auto max-w-6xl px-5 pb-14">
        <AnimatedContent>
          <div className="grid grid-cols-1 gap-6 overflow-hidden rounded-lg border border-border bg-surface p-6 shadow-card md:grid-cols-[1.25fr_0.75fr] md:p-8">
            <div>
              <span className="text-[12px] font-bold uppercase tracking-wider text-accent">
                {t('landing.token.kicker')}
              </span>
              <h2 className="mt-1 text-h2">{t('landing.token.heading')}</h2>
              <div className="mt-4 rounded border-[1.5px] border-border-strong bg-paper px-4 py-3 font-mono text-[15px] font-semibold text-primary sm:text-[18px]">
                TNJ-014-20261220-PADDY-S3-Q05
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {TOKEN_PARTS.map((part) => (
                  <div key={part.code} className="rounded border border-border bg-surface-alt/50 p-2.5">
                    <div className="font-mono text-small-strong text-primary">{part.code}</div>
                    <div className="text-small-strong text-ink">{tx(part.label)}</div>
                    <div className="text-[11px] text-muted">{tx(part.detail)}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-lg border border-border-strong bg-surface text-ink shadow-card-hover">
              <div className="flex items-center justify-between bg-surface-alt px-4 py-3 border-b border-border">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{tx("Live Token Format")}</p>
                  <p className="text-p2-strong text-primary">{tx("TNCSC DPC Gate Pass")}</p>
                </div>
                <span className="badge bg-primary-light text-primary">{tx("SAMPLE")}</span>
              </div>
              <div className="p-4">
                <div className="rounded border border-border-strong bg-paper px-3 py-2.5 text-center font-mono text-[15px] font-semibold text-ink">
                  TNJ-001-20261220-PADDY-S1-Q01
                </div>
                <div className="my-3.5 border-t-2 border-dashed border-border-strong" />
                <dl className="grid grid-cols-2 gap-y-2 text-small">
                  <dt className="text-muted">{tx("Centre")}</dt>
                  <dd className="text-right font-semibold text-ink">{tx("Agarappettai DPC")}</dd>
                  <dt className="text-muted">{tx("Crop & Qty")}</dt>
                  <dd className="text-right font-semibold text-ink">{tx("Paddy · 20 Bags")}</dd>
                  <dt className="text-muted">{tx("Est. MSP")}</dt>
                  <dd className="text-right font-mono font-bold text-primary">
                    ₹{(20 * paddyRate).toLocaleString('en-IN')}
                  </dd>
                  <dt className="text-muted">{tx("Channels")}</dt>
                  <dd className="text-right font-semibold text-accent">{tx("Web + IVR")}</dd>
                </dl>
              </div>
            </div>
          </div>
        </AnimatedContent>
      </section>

      {/* ================= NEED HELP ================= */}
      <section className="mx-auto max-w-6xl px-5 pb-8">
        <AnimatedContent>
          <div className="rounded-lg border border-border bg-surface-alt p-6 md:flex md:items-center md:justify-between md:p-8">
            <div className="max-w-2xl">
              <span className="text-[12px] font-bold uppercase tracking-wider text-accent">{t('landing.help.kicker')}</span>
              <h2 className="mt-1 text-h2">{t('landing.help.heading')}</h2>
              <p className="mt-2 text-p2 text-muted">
                {t('landing.help.body')}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3 md:mt-0">
              <Link to="/ivr" className="btn-primary">
                {t('landing.hero.tryIvr')}
              </Link>
              <Link to="/centres/schedules" className="btn-outline">
                {t('landing.help.ctaCentres')}
              </Link>
            </div>
          </div>
        </AnimatedContent>
      </section>
    </div>
  );
}
