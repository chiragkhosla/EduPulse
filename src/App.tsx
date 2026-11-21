import { useCallback, useState } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AlertsPage } from './pages/AlertsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { StudentsPage } from './pages/StudentsPage';
import type { AppRoute, NavigateOptions, PredictionWorkflowTab } from './types';

function EduPulseRouter() {
  const { session, initializing } = useAuth();
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [predictionTabHint, setPredictionTabHint] = useState<{
    tab: PredictionWorkflowTab;
    key: number;
  } | null>(null);
  const [addStudentTrigger, setAddStudentTrigger] = useState<number>(0);

  const handleNavigate = useCallback((nextRoute: AppRoute, options?: NavigateOptions) => {
    setRoute(nextRoute);
    if (nextRoute === 'predictions' && options?.predictionTab) {
      setPredictionTabHint({ tab: options.predictionTab, key: Date.now() });
    } else if (nextRoute !== 'predictions') {
      setPredictionTabHint(null);
    }

    if (nextRoute === 'students' && options?.openAddStudent) {
      setAddStudentTrigger((prev) => prev + 1);
    }
  }, []);

  if (initializing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm shadow-xs space-y-3 animate-pulse">
          <div className="h-5 w-32 bg-slate-200 rounded" />
          <div className="h-4 w-48 bg-slate-100 rounded" />
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  return (
    <AppLayout activeRoute={route} onNavigate={handleNavigate}>
      {route === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
      {route === 'students' && <StudentsPage openAddTrigger={addStudentTrigger} />}
      {route === 'predictions' && (
        <PredictionsPage
          initialTab={predictionTabHint?.tab}
          tabRequestKey={predictionTabHint?.key}
        />
      )}
      {route === 'alerts' && <AlertsPage />}
      {route === 'analytics' && <AnalyticsPage />}
    </AppLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <EduPulseRouter />
    </AuthProvider>
  );
}
