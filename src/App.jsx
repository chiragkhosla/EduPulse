import { useCallback, useState } from "react";
import { AppLayout } from "./components/layout/AppLayout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AlertsPage } from "./pages/AlertsPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { InterventionsPage } from "./pages/InterventionsPage";
import { LoginPage } from "./pages/LoginPage";
import { PredictionsPage } from "./pages/PredictionsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StudentProfilePage } from "./pages/StudentProfilePage";
import { StudentsPage } from "./pages/StudentsPage";
function EduPulseRouter() {
  const { session, initializing } = useAuth();
  const [route, setRoute] = useState("dashboard");
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [predictionTabHint, setPredictionTabHint] = useState(null);
  const [addStudentTrigger, setAddStudentTrigger] = useState(0);
  const handleNavigate = useCallback((nextRoute, options) => {
    setRoute(nextRoute);
    if (nextRoute === "student-profile" && options?.studentId) {
      setSelectedStudentId(options.studentId);
    }
    if (nextRoute === "predictions" && options?.predictionTab) {
      setPredictionTabHint({ tab: options.predictionTab, key: Date.now() });
    } else if (nextRoute !== "predictions") {
      setPredictionTabHint(null);
    }
    if (nextRoute === "students" && options?.openAddStudent) {
      setAddStudentTrigger((prev) => prev + 1);
    }
  }, []);
  if (initializing) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm shadow-xs space-y-3 animate-pulse">
          <div className="h-5 w-32 bg-slate-200 rounded" />
          <div className="h-4 w-48 bg-slate-100 rounded" />
        </div>
      </div>;
  }
  if (!session) {
    return <LoginPage />;
  }
  return <AppLayout activeRoute={route} onNavigate={handleNavigate}>
      {route === "dashboard" && <DashboardPage onNavigate={handleNavigate} />}
      {route === "students" && <StudentsPage
    openAddTrigger={addStudentTrigger}
    onOpenProfile={(studentId) => handleNavigate("student-profile", { studentId })}
  />}
      {route === "student-profile" && <StudentProfilePage studentId={selectedStudentId} onNavigate={handleNavigate} />}
      {route === "interventions" && <InterventionsPage onNavigate={handleNavigate} />}
      {route === "predictions" && <PredictionsPage
    initialTab={predictionTabHint?.tab}
    tabRequestKey={predictionTabHint?.key}
    onNavigate={handleNavigate}
  />}
      {route === "alerts" && <AlertsPage onNavigate={handleNavigate} />}
      {route === "analytics" && <AnalyticsPage onNavigate={handleNavigate} />}
      {route === "settings" && <SettingsPage />}
    </AppLayout>;
}
function App() {
  return <AuthProvider>
      <EduPulseRouter />
    </AuthProvider>;
}
export {
  App as default
};
