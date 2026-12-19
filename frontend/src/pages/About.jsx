import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext.jsx';
import { AnimatedContent, CountUp, SplitText } from '../components/reactbits/index.js';

const PILLARS = [
  {
    num: '01',
    title: 'Zero Overnight Waiting',
    body: 'Farmers book a time window at their preferred open TNCSC Direct Procurement Centre up to 30 days ahead instead of queueing overnight with loaded tractors.',
  },
  {
    num: '02',
    title: 'Rule-Based & Transparent',
    body: 'Slot assignment and queue order are strictly check-in ordered and deterministic. Every farmer receives a traceable composite token showing centre, date, crop, slot, and daily position.',
  },
  {
    num: '03',
    title: 'Dual-Channel Inclusion',
    body: 'Smartphone users get the full web app and printable QR gate pass; feature-phone farmers use the exact same booking backend via the keypad IVR simulator in Tamil, English, Hindi, or Telugu.',
  },
];

const CAPABILITIES = [
  {
    title: 'Resumable 6-Step Registration',
    body: 'Mobile OTP, demo Aadhar check, separate residence vs. land location, Patta/Chitta, lease PDF upload (stored securely on Cloudinary), and proximity-sorted centres.',
    tag: 'Onboarding',
  },
  {
    title: 'Crop-First Slot Booking',
    body: 'Live official MSP rate preview per bag, preferred centres filtered by crop, calendar-only 30-day date picker, and bank details captured cleanly at booking time.',
    tag: 'Scheduling',
  },
  {
    title: 'Live Check-In Queue & QR Pass',
    body: 'Receipt-style scannable QR gate pass with print support, shorter-queue switch alerts, cancellation capacity release, and real-time ETag-polled queue updates.',
    tag: 'Operations',
  },
  {
    title: 'Payment Status & ETA Tracking',
    body: 'Track every stage from booked → checked in → weighed → payment pending/processing/completed, with clear estimated payout dates.',
    tag: 'Payments',
  },
  {
    title: 'Public Centre Schedules',
    body: 'Browse timings, working days, accepted crops, and map links for all open Tamil Nadu DPCs without needing to log in.',
    tag: 'Discovery',
  },
  {
    title: 'Grievance & Officer Controls',
    body: 'Photo-enabled complaint filing with admin filters, per-centre officer passwords, and admin-enforced policy bounds that automatically clamp centre settings.',
    tag: 'Governance',
  },
];

export default function About() {
  const { t } = useLanguage();

  return (
    <div className="bg-paper text-ink">
      {/* Full-Bleed Edge-to-Edge Header Band (no inner tinted box) */}
      <section className="relative w-full overflow-hidden border-b border-border bg-primary text-white">
        <img
          src="/images/about-banner.jpg"
          alt="Golden-hour green rice sheaves in a paddy field"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(20, 83, 45, 0.72) 0%, rgba(20, 83, 45, 0.42) 55%, rgba(20, 83, 45, 0.12) 100%)',
          }}
        />
        <div className="relative mx-auto max-w-6xl px-5 py-16 md:py-20">
          <p className="text-[12px] font-bold uppercase tracking-widest text-accent-light">
            {t('about.eyebrow') || 'About HarvQ'}
          </p>
          <h1 className="mt-2 max-w-3xl text-[30px] font-bold leading-tight text-white md:text-[44px]">
            <SplitText text="Built to make every harvest procurement fair, predictable, and dignified." />
          </h1>
          <p className="mt-4 max-w-2xl text-p1 text-white/90">
            HarvQ is a smart procurement queue management system designed for Tamil Nadu’s open Direct Procurement Centres (DPCs). It replaces chaotic yard lines with scheduled slots, transparent queue order, and accessible regional-language booking.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/farmer/register" className="btn bg-accent-bright text-ink hover:bg-accent-light">
              Register as a Farmer
            </Link>
            <Link to="/ivr" className="btn border-[1.5px] border-white/60 bg-white/10 text-white hover:bg-white/20">
              Try IVR Simulator
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="border-b border-border bg-surface-alt">
        <div className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
          <div className="border-b border-r border-border px-5 py-6 md:border-b-0">
            <div className="text-[28px] font-bold text-primary"><CountUp to={873} /></div>
            <p className="mt-1 text-small-strong text-muted">Unique Open DPC Centres</p>
          </div>
          <div className="border-b border-border px-5 py-6 md:border-b-0 md:border-r">
            <div className="text-[28px] font-bold text-primary"><CountUp to={22} /></div>
            <p className="mt-1 text-small-strong text-muted">Tamil Nadu Districts</p>
          </div>
          <div className="border-r border-border px-5 py-6">
            <div className="text-[28px] font-bold text-accent"><CountUp to={22} /></div>
            <p className="mt-1 text-small-strong text-muted">Bhashini UI Languages</p>
          </div>
          <div className="px-5 py-6">
            <div className="text-[28px] font-bold text-primary">2</div>
            <p className="mt-1 text-small-strong text-muted">Booking Channels (Web + IVR)</p>
          </div>
        </div>
      </section>

      {/* Problem & Story with Local Image */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <AnimatedContent>
          <div className="grid overflow-hidden rounded-lg border border-border bg-surface shadow-card md:grid-cols-2">
            <img
              src="/images/about-ground-reality.jpg"
              alt="Farmers transplanting paddy seedlings in Tamil Nadu"
              loading="lazy"
              className="h-64 w-full object-cover md:h-full"
            />
            <div className="flex flex-col justify-center p-7 md:p-9">
              <span className="text-[12px] font-bold uppercase tracking-wider text-accent">The Ground Reality</span>
              <h2 className="mt-2 text-h2">Why procurement queues needed a rethink</h2>
              <p className="mt-3 text-p2 text-muted">
                During peak Kuruvai and Samba harvest seasons, thousands of farmers transport freshly harvested paddy to local DPCs with no visibility into slot availability, queue length, or exact turn times. Unscheduled congestion leads to overnight waits, weather risk to exposed grain, and lost working days.
              </p>
              <p className="mt-3 text-p2 text-muted">
                HarvQ puts scheduling, live queue tracking, and payment status into the farmer’s hands — whether on a budget Android phone or a basic keypad phone using voice prompts.
              </p>
            </div>
          </div>
        </AnimatedContent>
      </section>

      {/* Three Core Pillars */}
      <section className="border-y border-border bg-surface-alt/60 py-14">
        <div className="mx-auto max-w-6xl px-5">
          <AnimatedContent>
            <span className="text-[12px] font-bold uppercase tracking-wider text-accent">Design Principles</span>
            <h2 className="mt-1 text-h2">Three pillars behind every screen</h2>
          </AnimatedContent>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {PILLARS.map((p, idx) => (
              <AnimatedContent key={p.num} delay={idx * 0.06}>
                <div className="card card-hover h-full border-t-4 border-t-primary">
                  <span className="font-mono text-small-strong text-accent">{p.num}</span>
                  <h3 className="mt-2 text-h3">{p.title}</h3>
                  <p className="mt-2 text-p2 text-muted">{p.body}</p>
                </div>
              </AnimatedContent>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Capabilities */}
      <section className="mx-auto max-w-6xl px-5 py-14">
        <AnimatedContent>
          <span className="text-[12px] font-bold uppercase tracking-wider text-accent">What’s Built</span>
          <h2 className="mt-1 text-h2">End-to-end procurement capabilities</h2>
          <p className="mt-1 text-p2 text-muted">Every feature listed below is implemented and live on the HarvQ backend.</p>
        </AnimatedContent>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((item, idx) => (
            <AnimatedContent key={item.title} delay={idx * 0.05}>
              <div className="card card-hover h-full">
                <span className="badge bg-accent-light text-accent">{item.tag}</span>
                <h3 className="mt-3 text-h3">{item.title}</h3>
                <p className="mt-2 text-p2 text-muted">{item.body}</p>
              </div>
            </AnimatedContent>
          ))}
        </div>
      </section>

      {/* Closing Banner with Second Local Photo */}
      <section className="mx-auto max-w-6xl px-5 pb-10">
        <AnimatedContent>
          <div className="grid gap-6 overflow-hidden rounded-lg border border-border bg-surface p-6 shadow-card md:grid-cols-[1.2fr_0.8fr] md:items-center md:p-8">
            <div>
              <span className="text-[12px] font-bold uppercase tracking-wider text-accent">Ready to Explore?</span>
              <h2 className="mt-1 text-h2">See open centres or try booking a slot</h2>
              <p className="mt-2 text-p2 text-muted">
                Browse live TNCSC Direct Procurement Centre schedules, test the keypad IVR voice simulator, or return to the overview page anytime.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/centres/schedules" className="btn-primary">Browse Open Centres</Link>
                <Link to="/welcome" className="btn-outline">Back to Overview</Link>
              </div>
            </div>
            <img
              src="/images/about-procurement.jpg"
              alt="Ripening grain stalks in farmland ready for harvest"
              loading="lazy"
              className="h-52 w-full rounded-lg object-cover"
            />
          </div>
        </AnimatedContent>
      </section>
    </div>
  );
}
