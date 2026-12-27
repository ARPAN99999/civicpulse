import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { GuestRoute, ProtectedRoute, RoleRoute } from './components/routing/RouteGuards.jsx';
import PublicLayout from './components/layout/PublicLayout.jsx';
import DashboardLayout from './components/layout/DashboardLayout.jsx';

import LandingPage from './pages/public/LandingPage.jsx';
import AboutPage from './pages/public/AboutPage.jsx';
import HowItWorksPage from './pages/public/HowItWorksPage.jsx';
import PublicMapPage from './pages/public/PublicMapPage.jsx';
import NotFoundPage from './pages/public/NotFoundPage.jsx';

import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';

import DashboardPage from './pages/app/DashboardPage.jsx';
import ComplaintsPage from './pages/app/ComplaintsPage.jsx';
import ReportComplaintPage from './pages/app/ReportComplaintPage.jsx';
import ComplaintDetailPage from './pages/app/ComplaintDetailPage.jsx';
import NotificationsPage from './pages/app/NotificationsPage.jsx';
import ProfilePage from './pages/app/ProfilePage.jsx';
import DepartmentsPage from './pages/app/DepartmentsPage.jsx';
import UsersPage from './pages/app/UsersPage.jsx';
import CategoriesPage from './pages/app/CategoriesPage.jsx';
import IoTDashboardPage from './pages/app/IoTDashboardPage.jsx';
import IoTDeviceDetailPage from './pages/app/IoTDeviceDetailPage.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Layout route that restricts every nested admin page to the ADMIN role. */
function AdminOnly() {
  return (
    <RoleRoute roles={['ADMIN']}>
      <Outlet />
    </RoleRoute>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Public site */}
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="how-it-works" element={<HowItWorksPage />} />
          <Route path="map" element={<PublicMapPage />} />
        </Route>

        {/* Authentication (redirects signed-in users to the dashboard) */}
        <Route
          path="login"
          element={
            <GuestRoute>
              <LoginPage />
            </GuestRoute>
          }
        />
        <Route
          path="register"
          element={
            <GuestRoute>
              <RegisterPage />
            </GuestRoute>
          }
        />

        {/* Authenticated workspace */}
        <Route
          path="app"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="complaints" element={<ComplaintsPage />} />
          <Route
            path="complaints/new"
            element={
              <RoleRoute roles={['CITIZEN', 'ADMIN']}>
                <ReportComplaintPage />
              </RoleRoute>
            }
          />
          <Route path="complaints/:complaintId" element={<ComplaintDetailPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />

          {/* Administration (ADMIN only) */}
          <Route path="admin" element={<AdminOnly />}>
            <Route index element={<Navigate to="/app/admin/departments" replace />} />
            <Route path="departments" element={<DepartmentsPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="iot" element={<IoTDashboardPage />} />
            <Route path="iot/:deviceId" element={<IoTDeviceDetailPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
