//client\src\parent\Routes.jsx
import { Routes, Route, Navigate } from "react-router-dom";

import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("./dashboard/Dashboard"));
const Profile = lazyPage(() => import("./pages/Profile/Profile"));
const Attendance = lazyPage(() => import("./pages/Attendance/Attendance"));
const SyllabusProgress = lazyPage(() => import("./pages/SyllabusProgress/SyllabusProgress"));
const Marks = lazyPage(() => import("./pages/Marksresults/Marks"));
const Timetable = lazyPage(() => import("./pages/Timetable/Timetable"));
const Activities = lazyPage(() => import("./pages/Activities/Activities"));
const Certificates = lazyPage(() => import("./pages/Certificates/Certificates"));
const ParentChatPage = lazyPage(() => import("./pages/chat/ParentChatPage"));
const ParentHolidayPage = lazyPage(() => import("./pages/holidays/HolidayPage"));
const TutorialRecommendations = lazyPage(() => import("./pages/TutorialRecommendations/TutorialRecommendations"));
const ParentScriptViewing = lazyPage(() => import("./pages/ReEvaluation/ParentScriptViewing"));
const MyScriptViewRequests = lazyPage(() => import("./pages/ReEvaluation/MyScriptViewRequests"));
const VehicleTracking = lazyPage(() => import("./pages/VehicleTracking/VehicleTracking"));
const GalleryViewer = lazyPage(() => import("../shared/components/GalleryViewer"));
const GalleryVideos = lazyPage(() => import("../shared/components/GalleryVideos"));
const FeesAndPayments = lazyPage(() => import("./pages/FeesAndPayments/FeesAndPayments"));



// import CertificatesUploadPage from "../teacher/pages/Certificates/CertificatesUploadPage";


const ParentRoutes = () => {
  return (
    <Routes>
      <Route element={<PageLayout />}>

        <Route index element={<Navigate to="dashboard" replace />} />

        <Route path="dashboard" element={<Dashboard />} />
        <Route path="profile" element={<Profile />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="syllabus-progress" element={<SyllabusProgress />} />
        <Route path="marks" element={<Marks />} />          {/* ← added */}
        <Route path="timetable" element={<Timetable />} />
        <Route path="activities" element={<Activities />} />
        <Route path="certificates" element={<Certificates />} />
        {/* <Route path="certificates" element={<CertificatesUploadPage />} /> */}

        <Route path="fees-payments" element={<FeesAndPayments />} />
        <Route path="chat" element={<ParentChatPage />} />
        <Route path="holidays" element={<ParentHolidayPage />} />
        <Route path="tutorial-recommendations" element={<TutorialRecommendations />} />
        <Route path="parent-script-viewing" element={<ParentScriptViewing />} />
        <Route path="my-myScript-view-requests" element={<MyScriptViewRequests  />} />
        <Route path="bus-tracking" element={<VehicleTracking />} />
        <Route path="gallery"        element={<GalleryViewer />} />
        <Route path="gallery-videos" element={<GalleryVideos />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />

      </Route>
    </Routes>
  );
};

export default ParentRoutes;