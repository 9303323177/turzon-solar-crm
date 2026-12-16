import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { EmployeesPage } from "@/pages/EmployeesPage";
import { PermissionsPage } from "@/pages/PermissionsPage";
import { AuditLogsPage } from "@/pages/AuditLogsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { LeadsPage } from "@/pages/LeadsPage";
import { LeadDetailPage } from "@/pages/LeadDetailPage";
import { FollowupsPage } from "@/pages/FollowupsPage";
import { CallingDeskPage } from "@/pages/CallingDeskPage";
import { SalesPipelinePage } from "@/pages/SalesPipelinePage";
import { CustomersPage } from "@/pages/CustomersPage";
import { QuotationsPage } from "@/pages/QuotationsPage";
import { ProjectsPage } from "@/pages/ProjectsPage";
import { TasksPage } from "@/pages/TasksPage";
import { AttendanceLeavePage } from "@/pages/AttendanceLeavePage";
import { PayrollPage } from "@/pages/PayrollPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { ProfilePage } from "@/pages/ProfilePage";

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <ProtectedRoute moduleKey="dashboard">
                    <OverviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/employees"
                element={
                  <ProtectedRoute moduleKey="employees">
                    <EmployeesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/permissions"
                element={
                  <ProtectedRoute moduleKey="settings">
                    <PermissionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/audit-logs"
                element={
                  <ProtectedRoute moduleKey="audit_logs">
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute moduleKey="settings">
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/profile" element={<ProfilePage />} />

              {/* Phase 2 Modules */}
              <Route
                path="/leads"
                element={
                  <ProtectedRoute moduleKey="leads">
                    <LeadsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/leads/:id"
                element={
                  <ProtectedRoute moduleKey="leads">
                    <LeadDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/followups"
                element={
                  <ProtectedRoute moduleKey="followups">
                    <FollowupsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/calling"
                element={
                  <ProtectedRoute moduleKey="calling">
                    <CallingDeskPage />
                  </ProtectedRoute>
                }
              />

              {/* Phase 3 Modules */}
              <Route
                path="/sales"
                element={
                  <ProtectedRoute moduleKey="sales">
                    <SalesPipelinePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customers"
                element={
                  <ProtectedRoute moduleKey="customers">
                    <CustomersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/quotations"
                element={
                  <ProtectedRoute moduleKey="quotations">
                    <QuotationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/projects"
                element={
                  <ProtectedRoute moduleKey="projects">
                    <ProjectsPage />
                  </ProtectedRoute>
                }
              />

              {/* Phase 4 Modules */}
              <Route
                path="/tasks"
                element={
                  <ProtectedRoute moduleKey="tasks">
                    <TasksPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance"
                element={
                  <ProtectedRoute moduleKey="hr_attendance">
                    <AttendanceLeavePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/payroll"
                element={
                  <ProtectedRoute moduleKey="hr_salary">
                    <PayrollPage />
                  </ProtectedRoute>
                }
              />

              {/* Phase 5 Modules */}
              <Route
                path="/reports"
                element={
                  <ProtectedRoute moduleKey="reports">
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
