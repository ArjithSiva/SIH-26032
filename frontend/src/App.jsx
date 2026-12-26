import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { A11yProvider, useA11y } from './context/A11yContext.jsx';
import Navbar from './components/Navbar.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';
import PwaManager from './components/PwaManager.jsx';
import PullToRefresh from './components/PullToRefresh.jsx';
import BrandSplash from './components/BrandSplash.jsx';
import FirstRunSetup from './components/FirstRunSetup.jsx';
import Footer from './components/Footer.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { SkeletonCard } from './components/Skeleton.jsx';
import useAppMode from './hooks/useAppMode.js';
import { useAuth } from './context/AuthContext.jsx';
import usePageTitle from './hooks/usePageTitle.js';
import {
  isSetupDone,
  loadUserPrefs,
  mergeServerPrefs,
  saveUserPrefs,
  shouldShowFirstRunSetup,
} from './utils/preferences.js';

import Landing from './pages/Landing.jsx';

import FarmerLogin from './pages/farmer/Login.jsx';
import FarmerHome from './pages/farmer/Home.jsx';

import { tx } from './i18n/runtime.js';
import { useLanguage } from './context/LanguageContext.jsx';

// Heavy secondary routes are code-split so initial landing load stays fast.
const OfficerLogin = lazy(() => import('./pages/officer/Login.jsx'));
const PaymentStatus = lazy(() => import('./pages/farmer/PaymentStatus.jsx'));
const MyBookings = lazy(() => import('./pages/farmer/Dashboard.jsx'));
const ChangePassword = lazy(() => import('./pages/ChangePassword.jsx'));
const StaffLogin = lazy(() => import('./pages/StaffLogin.jsx'));
const About = lazy(() => import('./pages/About.jsx'));
const CentreSchedules = lazy(() => import('./pages/CentreSchedules.jsx'));
const IVRSimulator = lazy(() => import('./pages/IVRSimulator.jsx'));
const CentreMap = lazy(() => import('./pages/CentreMap.jsx'));
const KioskDisplay = lazy(() => import('./pages/KioskDisplay.jsx'));
const FarmerRegister = lazy(() => import('./pages/farmer/Register.jsx'));
const BookSlot = lazy(() => import('./pages/farmer/BookSlot.jsx'));
const ReportComplaint = lazy(() => import('./pages/farmer/ReportComplaint.jsx'));
const TrackBooking = lazy(() => import('./pages/farmer/TrackBooking.jsx'));
const FarmerProfile = lazy(() => import('./pages/farmer/Profile.jsx'));
const AgriAI = lazy(() => import('./pages/AgriAI.jsx'));
const OfficerDashboard = lazy(() => import('./pages/officer/Dashboard.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));

const routeFallback = (
  <div className="mx-auto max-w-6xl p-6">
    <SkeletonCard lines={4} />
  </div>
);

function AppShell() {
  const { lang, setLang } = useLanguage();
  const { prefs: a11yPrefs, setPrefs: setA11yPrefs } = useA11y();
  usePageTitle();
  const location = useLocation();
  const appMode = useAppMode();
  const { session } = useAuth();
  const [setupTick, setSetupTick] = useState(0);
  const appHome = { farmer: '/farmer/home', officer: '/officer/dashboard', admin: '/admin' }[session?.role] || '/farmer/login';
  // In the installed phone app these web-only pages go straight to the app itself.
  const webOnly = (page) => (appMode ? <Navigate to={appHome} replace /> : page);
  const showSetup = setupTick >= 0 && shouldShowFirstRunSetup(location.pathname);

  // Sync saved backend preferences on fresh browser login without overwriting explicit local setup.
  useEffect(() => {
    if (session?.role !== 'farmer' || !session?.profile) return;
    if (isSetupDone()) return;
    const merged = mergeServerPrefs({
      localUserPrefs: loadUserPrefs(),
      localA11yPrefs: a11yPrefs,
      localLang: lang,
      serverFarmer: session.profile,
      hasLocalSetup: false,
    });
    if (merged.lang && merged.lang !== lang) setLang(merged.lang);
    setA11yPrefs(merged.a11y);
    saveUserPrefs(merged.user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.role, session?.profile?._id]);

  // Reset scroll cleanly to top on route transitions (native app behavior).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <>
      <BrandSplash />
      <PullToRefresh />
      {showSetup && <FirstRunSetup onDone={() => setSetupTick((n) => n + 1)} />}
      <div className="flex min-h-screen flex-col overflow-x-hidden bg-paper">
        <a href="#main-content" className="skip-link">{tx("Skip to main content")}</a>
        <Navbar />
        <PwaManager />
        <main id="main-content" className={`flex-1 ${appMode ? 'pb-20 md:pb-0' : ''}`}>
            <div key={location.pathname} className="animate-enter">
              <Suspense fallback={routeFallback}>
                <Routes location={location}>
                  <Route path="/" element={webOnly(<Landing />)} />
                  <Route path="/welcome" element={webOnly(<Landing />)} />
                  <Route path="/about" element={webOnly(<About />)} />
                  <Route path="/centres/schedules" element={<CentreSchedules />} />
                  <Route path="/centres/map" element={<CentreMap />} />
                  <Route path="/kiosk/:centreCode" element={<KioskDisplay />} />

                  <Route path="/farmer/register" element={<FarmerRegister />} />
                  <Route path="/farmer/login" element={<FarmerLogin />} />
                  <Route path="/farmer/home" element={<ProtectedRoute roles={['farmer']}><FarmerHome /></ProtectedRoute>} />
                  <Route path="/farmer/book" element={<ProtectedRoute roles={['farmer']}><BookSlot /></ProtectedRoute>} />
                  <Route path="/farmer/bookings" element={<ProtectedRoute roles={['farmer']}><MyBookings /></ProtectedRoute>} />
                  <Route path="/farmer/payments" element={<ProtectedRoute roles={['farmer']}><PaymentStatus /></ProtectedRoute>} />
                  <Route path="/farmer/complaint" element={<ProtectedRoute roles={['farmer']}><ReportComplaint /></ProtectedRoute>} />
                  <Route path="/farmer/profile" element={<ProtectedRoute roles={['farmer']}><FarmerProfile /></ProtectedRoute>} />
                  <Route path="/farmer/settings" element={<ProtectedRoute roles={['farmer']}><FarmerProfile initialTab="settings" /></ProtectedRoute>} />
                  <Route path="/farmer/ai" element={<ProtectedRoute roles={['farmer']}><AgriAI /></ProtectedRoute>} />
                  <Route path="/farmer/track/:token" element={<TrackBooking />} />

                  <Route path="/staff/login" element={<StaffLogin />} />
                  <Route path="/officer/login" element={<OfficerLogin />} />
                  <Route path="/change-password" element={<ChangePassword />} />
                  <Route path="/officer/dashboard" element={<ProtectedRoute roles={['officer']}><OfficerDashboard /></ProtectedRoute>} />
                  <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />

                  <Route path="/ivr" element={webOnly(<IVRSimulator />)} />
                </Routes>
              </Suspense>
            </div>
        </main>
        <Footer />
        <MobileBottomNav />
      </div>
    </>
  );
}

export default function App() {
  return (
    <A11yProvider>
      <AppShell />
    </A11yProvider>
  );
}
