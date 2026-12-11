// client/src/student/Routes.jsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("./dashboard/Dashboard"));
const Profile = lazyPage(() => import("./pages/profile/profile.jsx"));
const Attendance = lazyPage(() => import("./pages/attendance/Attendance"));
const Marks = lazyPage(() => import("./pages/marks/Marks"));
const TimeTable = lazyPage(() => import("./pages/TimeTable/TimeTable"));
const ActivitiesPage = lazyPage(() => import("./pages/Activities/ActivitiesPage"));
const OnlineClassesPage = lazyPage(() => import("./pages/onlineClasses/OnlineClassesPage"));
const StudentCertificatesPage = lazyPage(() => import("./pages/Certificates/StudentCertificatesPage"));
const HomeworkPage = lazyPage(() => import("./pages/Homework/HomeworkPage.jsx"));
const StudentHolidayPage = lazyPage(() => import("./pages/holidays/HolidayPage"));
const TakeAssignmentPage = lazyPage(() => import("./pages/Homework/TakeAssignmentPage"));
const ExamTimetablePage = lazyPage(() => import("./pages/Exams/ExamTimetable.jsx"));
const GalleryViewer = lazyPage(() => import("../shared/components/GalleryViewer"));
const GalleryVideos = lazyPage(() => import("../shared/components/GalleryVideos"));


function StudentRoutes() {
  return (
    <PageLayout>
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard"       element={<Dashboard />} />
        <Route path="profile"         element={<Profile />} />
        <Route path="attendance"      element={<Attendance />} />
        <Route path="marks"           element={<Marks />} />
        <Route path="time-table"      element={<TimeTable />} />
        <Route path="activites"       element={<ActivitiesPage />} />
        <Route path="my-certificates" element={<StudentCertificatesPage />} />
        <Route path="online-classes"  element={<OnlineClassesPage />} />
        <Route path="homework"        element={<HomeworkPage />} />
        <Route path="holidays"        element={<StudentHolidayPage />} />
        <Route path="assignment/:id"  element={<TakeAssignmentPage />} />
        <Route path="exam-timetable"  element={<ExamTimetablePage />} />  
         <Route path="gallery"        element={<GalleryViewer />} />
        <Route path="gallery-videos" element={<GalleryVideos />} />{/* ← NEW */}
        <Route path="*"               element={<Navigate to="dashboard" replace />} />
      </Routes>
    </PageLayout>
  );
}

export default StudentRoutes;