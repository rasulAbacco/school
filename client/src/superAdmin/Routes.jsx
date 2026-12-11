// client/src/superAdmin/Routes.jsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("./dashboard/Dashboard"));
const Profile = lazyPage(() => import("./components/Profile"));
const StudentsList = lazyPage(() => import("./pages/students/StudentsList"));
const Schools = lazyPage(() => import("./pages/schools/Schools"));
const SchoolAdmins = lazyPage(() => import("./pages/schoolAdmins/SchoolAdmins"));
const UsersManagement = lazyPage(() => import("./pages/UsersManagement/UsersManagement"));
const RolesPermissions = lazyPage(() => import("./pages/roles/RolesPermissions"));
const Plans = lazyPage(() => import("./pages/Subscription/Plans"));
const Analytics = lazyPage(() => import("./pages/Analytics/Analytics"));
const Mettings = lazyPage(() => import("./pages/mettings/MeetingsList"));
const Fees = lazyPage(() => import("./pages/Fees/Fees"));
const AddFee = lazyPage(() => import("./pages/Fees/AddFee"));
const Finance = lazyPage(() => import("./pages/Finance/Finance"));
const AddFinance = lazyPage(() => import("./pages/Finance/AddFinancers"));
const ChatPage = lazyPage(() => import("./pages/chat/ChatPage.jsx"));
const SchoolRecovery = lazyPage(() => import("./pages/Recovery/SchoolRecovery"));
const FinanceReports = lazyPage(() => import("./pages/FinanceReports/FinanceReports.jsx"));
const ResultReports = lazyPage(() => import("./pages/ResultReports/ResultReports"));
const BiometricManagement = lazyPage(() => import("./pages/Biometric/BiometricManagement"));
const PayrollManagement = lazyPage(() => import("./pages/PayrollManagement/PayrollManagement.jsx"));
const VehicleManagement = lazyPage(() => import("./pages/VehicleTracking/VehicleManagement"));
const BusHeadManagement = lazyPage(() => import("./pages/BusHead/BusHeadManagement"));
const VoiceAnnouncements = lazyPage(() => import("./pages/VoiceAnnouncements/VoiceAnnouncements.jsx"));
const IdCardManagement = lazyPage(() => import("./pages/IdCards/IdCardManagement"));
const GalleryViewer = lazyPage(() => import("../shared/components/GalleryViewer"));
const GalleryVideos = lazyPage(() => import("../shared/components/GalleryVideos"));



function SuperAdminRoutes() {
  return (
    <PageLayout>
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="profile" element={<Profile />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="students" element={<StudentsList />} />
        <Route path="schools" element={<Schools />} />
        <Route path="schools-admins" element={<SchoolAdmins />} />
        <Route path="users-management" element={<UsersManagement />} />
        <Route path="roles-permissions" element={<RolesPermissions />} />
        <Route path="subscription-Plans" element={<Plans />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="mettings" element={<Mettings />} />
        <Route path="fees" element={<Fees />} />
        <Route path="fees-add" element={<AddFee />} />
        <Route path="finance" element={<Finance />} />
        <Route path="finance-add" element={<AddFinance />} />
        <Route path="settings" element={<div>Global Settings</div>} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="recovery" element={<SchoolRecovery />} />
        <Route path="gallery"        element={<GalleryViewer />} />
        <Route path="gallery-videos" element={<GalleryVideos />} />
        <Route path="finance-reports" element={<FinanceReports />} />
        <Route path="results-reports" element={<ResultReports />} />
        <Route path="biometric" element={<BiometricManagement />} />
        <Route path="payroll" element={<PayrollManagement />} />
        <Route path="vehicles" element={<VehicleManagement />} />
        <Route path="bus-heads" element={<BusHeadManagement />} />
        <Route path="voice-announcements" element={<VoiceAnnouncements />} />
        <Route path="id-cards" element={<IdCardManagement />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
      </Routes>
    </PageLayout>
  );
}

export default SuperAdminRoutes;