import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { NeonRealtimeShell } from './lib/realtime';
import { HomePage } from './pages/customer/HomePage';
import { RaiseComplaintPage } from './pages/customer/RaiseComplaintPage';
import { ConfirmationPage } from './pages/customer/ConfirmationPage';
import { TrackComplaintPage } from './pages/customer/TrackComplaintPage';
import { StaffLoginPage } from './pages/employee/StaffLoginPage';
import { StaffDashboardPage } from './pages/employee/StaffDashboardPage';
import { TicketListPage } from './pages/employee/TicketListPage';
import { TicketDetailsPage } from './pages/employee/TicketDetailsPage';
import { ProfilePage } from './pages/employee/ProfilePage';
import { ManagementPage } from './pages/management/ManagementPage';
import { AdminPage } from './pages/admin/AdminPage';

function RequireStaff({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex items-center justify-center text-sm font-medium text-[#65758A]">
        Verifying session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/staff/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <NeonRealtimeShell>
      <AuthProvider>
        <BrowserRouter>
        <Routes>
          {/* Customer Portal */}
          <Route path="/" element={<HomePage />} />
          <Route path="/raise-complaint" element={<RaiseComplaintPage />} />
          <Route path="/confirmation" element={<ConfirmationPage />} />
          <Route path="/track" element={<TrackComplaintPage />} />

          {/* Employee Portal */}
          <Route path="/staff/login" element={<StaffLoginPage />} />
          <Route
            path="/staff"
            element={
              <RequireStaff>
                <StaffDashboardPage />
              </RequireStaff>
            }
          />
          <Route
            path="/staff/tickets"
            element={
              <RequireStaff>
                <TicketListPage />
              </RequireStaff>
            }
          />
          <Route
            path="/staff/tickets/:id"
            element={
              <RequireStaff>
                <TicketDetailsPage />
              </RequireStaff>
            }
          />
          <Route
            path="/staff/profile"
            element={
              <RequireStaff>
                <ProfilePage />
              </RequireStaff>
            }
          />

          {/* Management & Administration Portals */}
          <Route
            path="/management/*"
            element={
              <RequireStaff>
                <ManagementPage />
              </RequireStaff>
            }
          />
          <Route
            path="/admin/*"
            element={
              <RequireStaff>
                <AdminPage />
              </RequireStaff>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </NeonRealtimeShell>
  );
}

export default App;
