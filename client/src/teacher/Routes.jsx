// client/src/teacher/Routes.jsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("./dashboard/Dashboard"));
const Attendance = lazyPage(() => import("./pages/Attendance/Attendance"));
const CurriculumPage = lazyPage(() => import("./pages/curriculum/CurriculumPage"));
const ActivitiesAndEvents = lazyPage(() => import("./pages/Activities/index"));
const AwardsPage = lazyPage(() => import("./pages/awardspage/Awardspage"));
const OnlineClassesPage = lazyPage(() => import("./pages/onlineClasses/OnlineClassesPage"));
const TimetablePage = lazyPage(() => import("./pages/timetable/TimetablePage"));
const Result = lazyPage(() => import("./pages/result/Result"));
const CertificatesUploadPage = lazyPage(() => import("./pages/Certificates/CertificatesUploadPage"));
const AssignmentsPage = lazyPage(() => import("./pages/assignments/AssignmentsPage"));
const TeacherChatPage = lazyPage(() => import("./pages/chat/TeacherChatPage"));
const TeacherHolidayPage = lazyPage(() => import("./pages/holidays/HolidayPage"));
const TeacherProfilePage = lazyPage(() => import("./pages/profile/profile.jsx"));
const SubmissionsViewPage = lazyPage(() => import("./pages/assignments/SubmissionsViewPage"));
const GalleryViewer = lazyPage(() => import("../shared/components/GalleryViewer"));
const GalleryVideos = lazyPage(() => import("../shared/components/GalleryVideos"));

function TeacherRoutes() {
  return (
    <PageLayout>
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"      element={<Dashboard />} />
        <Route path="attendance"     element={<Attendance />} />
        <Route path="curriculum"     element={<CurriculumPage />} />
        <Route path="holidays" element={<TeacherHolidayPage />} />
        <Route path="activities"     element={<ActivitiesAndEvents />} />
        <Route path="awards"         element={<AwardsPage />} />
        <Route path="online-classes" element={<OnlineClassesPage />} />
        <Route path="timetable"      element={<TimetablePage />} />
        <Route path="results"        element={<Result />} />
        <Route path="certificates" element={<CertificatesUploadPage />} />
        <Route path="assignments" element={<AssignmentsPage />} />
        <Route path="chat" element={<TeacherChatPage />} />
        <Route path="profile" element={<TeacherProfilePage />} />
        <Route path="assignments/:assignmentId/submissions" element={<SubmissionsViewPage />} />
         <Route path="gallery"        element={<GalleryViewer />} />
        <Route path="gallery-videos" element={<GalleryVideos />} />
        <Route path="*"              element={<Navigate to="dashboard" replace />} />
      </Routes>
    </PageLayout>
  );
}

export default TeacherRoutes;