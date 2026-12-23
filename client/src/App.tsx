import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';
import { ExplorePage } from './pages/ExplorePage';
import { SkillHubPage } from './pages/SkillHubPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { MatchesPage } from './pages/MatchesPage';
import { RequestsPage } from './pages/RequestsPage';
import { SessionsPage } from './pages/SessionsPage';
import { SessionRoomPage } from './pages/SessionRoomPage';
import { ProfilePage } from './pages/ProfilePage';
import { PassportPage } from './pages/PassportPage';
import { QuizPage } from './pages/QuizPage';
import { AdminPage } from './pages/AdminPage';
import { AdminUsersPage } from './pages/AdminUsersPage';

function StudentOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-16 md:px-6">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-16 md:px-6">
        <div className="h-10 w-56 animate-pulse rounded-lg bg-[var(--surface-muted)]" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function AppShell() {
  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor: 'var(--bg)' }}>
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/skills/:skillId" element={<SkillHubPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route path="/passport/:userId" element={<PassportPage />} />

          <Route path="/dashboard" element={<StudentOnly><DashboardPage /></StudentOnly>} />
          <Route path="/matches" element={<StudentOnly><MatchesPage /></StudentOnly>} />
          <Route path="/sessions" element={<StudentOnly><SessionsPage /></StudentOnly>} />
          <Route path="/sessions/:id/room" element={<Protected><SessionRoomPage /></Protected>} />
          <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
          <Route path="/quizzes" element={<StudentOnly><QuizPage /></StudentOnly>} />
          <Route path="/quizzes/:skillId" element={<StudentOnly><QuizPage /></StudentOnly>} />
          <Route path="/admin" element={<Protected><AdminPage /></Protected>} />
          <Route path="/admin/users" element={<Protected><AdminUsersPage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
