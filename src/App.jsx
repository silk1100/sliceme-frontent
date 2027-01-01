import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import RouteEffects from './components/RouteEffects';
import ConsentBanner from './components/ConsentBanner';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Projects from './pages/Projects';
import Account from './pages/Account';
import NotFound from './pages/NotFound';
import { Terms, Privacy, Cookies, Refunds } from './pages/Legal';
import Editor from './pages/Editor';
import Billing from './pages/Billing';
import BillingReturn from './pages/BillingReturn';
import HowItWorks from './pages/HowItWorks';
import AuthCallback from './pages/AuthCallback';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Team from './pages/Team';
import Invite from './pages/Invite';
import Brands from './pages/Brands';
import KlaviyoInstall from './pages/KlaviyoInstall';
import FigmaConnect from './pages/FigmaConnect';
import KlaviyoGuide from './pages/KlaviyoGuide';

function ProtectedRoute({ children }) {
  const { session, loading } = useAuth();

  if (loading) {
    return <div className="brand-page app-loading" role="status">Loading…</div>;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// Signed-in visitors go straight to their projects.
function Home() {
  const { session, loading } = useAuth();
  if (!loading && session) return <Navigate to="/projects" replace />;
  return <Landing />;
}

// Also rendered to HTML at build time (entry-server.jsx).
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/how-it-works" element={<HowItWorks />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route
        path="/projects"
        element={
          <ProtectedRoute>
            <Projects />
          </ProtectedRoute>
        }
      />
      {/* Old addresses: Catalog and Upload were merged into Projects. */}
      <Route path="/catalog" element={<Navigate to="/projects" replace />} />
      <Route path="/upload" element={<Navigate to="/projects" replace />} />
      <Route
        path="/editor/:taskId"
        element={
          <ProtectedRoute>
            <Editor />
          </ProtectedRoute>
        }
      />
      <Route
        path="/billing"
        element={
          <ProtectedRoute>
            <Billing />
          </ProtectedRoute>
        }
      />
      <Route
        path="/billing/return"
        element={
          <ProtectedRoute>
            <BillingReturn />
          </ProtectedRoute>
        }
      />
      <Route
        path="/account"
        element={
          <ProtectedRoute>
            <Account />
          </ProtectedRoute>
        }
      />
      <Route
        path="/team"
        element={
          <ProtectedRoute>
            <Team />
          </ProtectedRoute>
        }
      />
      <Route
        path="/brands"
        element={
          <ProtectedRoute>
            <Brands />
          </ProtectedRoute>
        }
      />
      <Route path="/invite/:token" element={<Invite />} />
      <Route path="/integrations/klaviyo" element={<KlaviyoInstall />} />
      <Route path="/figma/connect" element={<FigmaConnect />} />
      <Route path="/guides/klaviyo" element={<KlaviyoGuide />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/cookies" element={<Cookies />} />
      <Route path="/refunds" element={<Refunds />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RouteEffects />
        <AppRoutes />
        <ConsentBanner />
      </AuthProvider>
    </BrowserRouter>
  );
}