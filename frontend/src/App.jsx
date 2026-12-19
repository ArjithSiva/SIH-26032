import { lazy, Suspense } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { A11yProvider, useA11y } from './context/A11yContext.jsx';
import Navbar from './components/Navbar.jsx';
import PwaManager from './components/PwaManager.jsx';
import Footer from './components/Footer.jsx';
import NotificationSimulatorPanel from './components/NotificationSimulatorPanel.jsx';
import DemoQuickSwitch from './components/DemoQuickSwitch.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { SkeletonCard } from './components/Skeleton.jsx';
import usePageTitle from './hooks/usePageTitle.js';

import Landing from './pages/Landing.jsx';
import About from './pages/About.jsx';
import StaffLogin from './pages/StaffLogin.jsx';
import IVRSimulator from './pages/IVRSimulator.jsx';
import CentreSchedules from './pages/CentreSchedules.jsx';

import FarmerRegister from './pages/farmer/Register.jsx';
import FarmerLogin from './pages/farmer/Login.jsx';
import FarmerHome from './pages/farmer/Home.jsx';
import BookSlot from './pages/farmer/BookSlot.jsx';
import MyBookings from './pages/farmer/Dashboard.jsx';
import PaymentStatus from './pages/farmer/PaymentStatus.jsx';
import ReportComplaint from './pages/farmer/ReportComplaint.jsx';
import TrackBooking from './pages/farmer/TrackBooking.jsx';
import FarmerProfile from './pages/farmer/Profile.jsx';
import AgriAI from './pages/AgriAI.jsx';

const CentreMap = lazy(() => import('./pages/CentreMap.jsx'));
const KioskDisplay = lazy(() => import('./pages/KioskDisplay.jsx'));

import OfficerLogin from './pages/officer/Login.jsx';
import OfficerDashboard from './pages/officer/Dashboard.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';

function AppShell() {
  usePageTitle();
  const location = useLocation();
  const { prefs } = useA11y();

  return (
    <MotionConfig reducedMotion={prefs.reduceMotion ? 'always' : 'user'}>
      <div className="flex min-h-screen flex-col bg-paper">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <Navbar />
        <PwaManager />
        <main id="main-content" className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <Routes location={location}>
                <Route path="/" element={<Landing />} />
                <Route path="/welcome" element={<Landing />} />
                <Route path="/about" element={<About />} />
                <Route path="/centres/schedules" element={<CentreSchedules />} />
                <Route
                  path="/centres/map"
                  element={
                    <Suspense fallback={<div className="mx-auto max-w-6xl p-6"><SkeletonCard lines={4} /></div>}>
                      <CentreMap />
                    </Suspense>
                  }
                />
                <Route
                  path="/kiosk/:centreCode"
                  element={
                    <Suspense fallback={<div className="mx-auto max-w-6xl p-6"><SkeletonCard lines={4} /></div>}>
                      <KioskDisplay />
                    </Suspense>
                  }
                />

                <Route path="/farmer/register" element={<FarmerRegister />} />
                <Route path="/farmer/login" element={<FarmerLogin />} />
                <Route path="/farmer/home" element={<ProtectedRoute roles={['farmer']}><FarmerHome /></ProtectedRoute>} />
                <Route path="/farmer/book" element={<ProtectedRoute roles={['farmer']}><BookSlot /></ProtectedRoute>} />
                <Route path="/farmer/bookings" element={<ProtectedRoute roles={['farmer']}><MyBookings /></ProtectedRoute>} />
                <Route path="/farmer/payments" element={<ProtectedRoute roles={['farmer']}><PaymentStatus /></ProtectedRoute>} />
                <Route path="/farmer/complaint" element={<ProtectedRoute roles={['farmer']}><ReportComplaint /></ProtectedRoute>} />
                <Route path="/farmer/profile" element={<ProtectedRoute roles={['farmer']}><FarmerProfile /></ProtectedRoute>} />
                <Route path="/farmer/ai" element={<ProtectedRoute roles={['farmer']}><AgriAI /></ProtectedRoute>} />
                <Route path="/farmer/track/:token" element={<TrackBooking />} />

                <Route path="/staff/login" element={<StaffLogin />} />
                <Route path="/officer/login" element={<OfficerLogin />} />
                <Route path="/officer/dashboard" element={<ProtectedRoute roles={['officer']}><OfficerDashboard /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />

                <Route path="/ivr" element={<IVRSimulator />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
        <Footer />
        <DemoQuickSwitch />
        <NotificationSimulatorPanel />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <A11yProvider>
      <AppShell />
    </A11yProvider>
  );
}
