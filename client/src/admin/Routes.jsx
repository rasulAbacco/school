// src/admin/Routes.jsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("./dashboard/Dashboard"));
const StudentsList = lazyPage(() => import("./pages/students/StudentsList"));
const AddStudents = lazyPage(() => import("./pages/students/AddStudents"));
const StudentView = lazyPage(() => import("./pages/students/StudentView"));
const TeachersPage = lazyPage(() => import("./pages/teachers/TeachersPage"));
const ClassesList = lazyPage(() => import("./pages/classes/ClassesList"));
const SchoolTimingsPage = lazyPage(() => import("./pages/classes/SchoolTimingsPage"));
const SubjectsPage = lazyPage(() => import("./pages/classes/SubjectsPage"));
const CreateSectionsPage = lazyPage(() => import("./pages/classes/CreateSectionsPage"));
const TimetablePage = lazyPage(() => import("./pages/classes/TimetablePage"));
const ClassTimetableViewPage = lazyPage(() => import("./pages/classes/ClassTimetableViewPage"));
const AttendanceList = lazyPage(() => import("./pages/attendances/AttendanceList"));
const ExamsList = lazyPage(() => import("./pages/Exams/ExamsList"));
const MeetingsList = lazyPage(() => import("./pages/meeting/MeetingsList"));
const CurriculumList = lazyPage(() => import("./pages/curriculum/CurriculumList"));
const GalleryPage = lazyPage(() => import("./pages/gallery/GalleryPage.jsx"));
const HolidayList = lazyPage(() => import("./pages/holidays/HolidayList.jsx"));
const Settings = lazyPage(() => import("./pages/settings/Settings"));
const StreamsPage = lazyPage(() => import("./pages/classes/StreamsPage"));
const CoursesPage = lazyPage(() => import("./pages/classes/CoursesPage"));
const PromotionPage = lazyPage(() => import("./pages/classes/PromotionPage"));
const ReadmissionPage = lazyPage(() => import("./pages/classes/ReadmissionPage"));
const AdminAwardsPage = lazyPage(() => import("./pages/awardspage/Adminawardspage.jsx"));
const ExamsPage = lazyPage(() => import("./pages/Exams/Examspage.jsx"));
const ActivitiesList = lazyPage(() => import("./pages/activities/ActivitiesList"));
const StaffList = lazyPage(() => import("./pages/Staff/StaffList.jsx"));
const TransportPage = lazyPage(() => import("./pages/transport/TransportPage"));
const ChatPage = lazyPage(() => import("./pages/chat/ChatPage.jsx"));
const TrackingPage = lazyPage(() => import("./pages/tracking/TrackingPage"));
const TutorialTeachersPage = lazyPage(() => import("./pages/tutorials/TutorialTeachersPage"));
const DeletedRecords = lazyPage(() => import("./pages/settings/DeletedRecords"));
const Profile = lazyPage(() => import("./components/Profile.jsx"));
const ScriptViewingSettings = lazyPage(() => import("./pages/ReEvaluation/ScriptViewingSettings.jsx"));
const ScriptViewRequests = lazyPage(() => import("./pages/ReEvaluation/ScriptViewRequests"));
const CertificatesDashboard = lazyPage(() => import("./pages/certificates/CertificatesDashboard.jsx"));
const CertificateGenerate = lazyPage(() => import("./pages/certificates/CertificateGenerate.jsx"));
const CertificateHistory = lazyPage(() => import("./pages/certificates/CertificateHistory.jsx"));
const BiometricManagement = lazyPage(() => import("../superAdmin/pages/Biometric/BiometricManagement.jsx"));

function AdminRoutes() {
  return (
    <PageLayout>
      <Routes>
        {/* /admin/ → /admin/dashboard */}
        <Route index element={<Navigate to="dashboard" replace />} />

        <Route path="dashboard" element={<Dashboard />} />
        <Route path="profile" element={<Profile />} />
        <Route path="biometric" element={<BiometricManagement />} />
        {/* Students */}
        <Route path="students" element={<StudentsList />} />
        <Route path="students/add" element={<AddStudents />} />
        <Route path="students/:id" element={<StudentView />} />
        <Route path="students/:id/edit" element={<AddStudents />} />

        {/* Teachers */}
        <Route path="teachers" element={<TeachersPage />} />

        {/* Classes */}
        <Route path="classes" element={<ClassesList />} />
        <Route path="classes/timings" element={<SchoolTimingsPage />} />
        <Route path="classes/subjects" element={<SubjectsPage />} />
        <Route path="classes/sections" element={<CreateSectionsPage />} />
        <Route path="classes/timetable" element={<TimetablePage />} />
        <Route path="classes/:id/timetable" element={<ClassTimetableViewPage />} />
        <Route path="classes/streams" element={<StreamsPage />} />
        <Route path="classes/courses" element={<CoursesPage />} />
        <Route path="classes/promotion" element={<PromotionPage />} />
        <Route path="classes/readmission" element={<ReadmissionPage />} />
        {/* Staff */}
        <Route path="/staff" element={<StaffList />} />
        {/* <Route path="staff/add"             element={<StaffAdd />} /> */}

        {/* Other */}
        <Route path="attendance" element={<AttendanceList />} />
        <Route path="exams" element={<ExamsList />} />
        <Route path="exams-page" element={<ExamsPage />} />
        <Route path="activities" element={<ActivitiesList />} />
        <Route path="meetings" element={<MeetingsList />} />
        <Route path="curriculum" element={<CurriculumList />} />
        <Route path="gallery" element={<GalleryPage />} />
        <Route path="holidays" element={<HolidayList />} />
        <Route path="awards" element={<AdminAwardsPage />} />
        <Route path="transport" element={<TransportPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="tracking" element={<TrackingPage />} />
        <Route path="tutorial-teachers" element={<TutorialTeachersPage />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
        <Route
          path="deleted-records"
          element={<DeletedRecords />}
        />
        <Route
          path="viewing-settings"
          element={<ScriptViewingSettings />}
        />
        <Route
          path="script-view-requests"
          element={<ScriptViewRequests  />}
        />

        {/* Certificates */}
        <Route path="certificates" element={<CertificatesDashboard />} />
        <Route path="certificates/generate" element={<CertificateGenerate />} />
        <Route path="certificates/history" element={<CertificateHistory />} />
        
      </Routes>
    </PageLayout>
  );
}

export default AdminRoutes;