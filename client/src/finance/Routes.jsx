// client/src/finance/Routes.jsx
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "./components/PageLayout";
import { lazyPage } from "../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const FinanceDashboard = lazyPage(() => import("./FinanceDashboard"));
const Studentfinance = lazyPage(() => import("./pages/Studentfinance/Studentfinance"));
const Teachersfinance = lazyPage(() => import("./pages/Teachersfinance/Teachersfinance"));
const GroupASalary = lazyPage(() => import("./pages/Teachersfinance/GroupASalary"));
const GroupBSalary = lazyPage(() => import("./pages/Teachersfinance/GroupBSalary"));
const GroupCSalary = lazyPage(() => import("./pages/Teachersfinance/GroupCSalary"));
const GroupDSalary = lazyPage(() => import("./pages/Teachersfinance/GroupDSalary"));
const Expense = lazyPage(() => import("./pages/Expense/Expense"));
const FinanceChat = lazyPage(() => import("./pages/chat/FinanceChat"));
const FinanceHolidayPage = lazyPage(() => import("./pages/holidays/HolidayPage"));
const FinanceProfile = lazyPage(() => import("./components/Profile"));
const GalleryViewer = lazyPage(() => import("../shared/components/GalleryViewer"));
const GalleryVideos = lazyPage(() => import("../shared/components/GalleryVideos"));
 
 
const FinanceRoutes = () => {
  return (
<PageLayout>
  <Routes>
    <Route index                  element={<Navigate to="dashboard" replace />} />
    <Route path="dashboard"       element={<FinanceDashboard />} />
    <Route path="profile"         element={<FinanceProfile />} />
     <Route path="gallery"        element={<GalleryViewer />} />
  <Route path="gallery-videos" element={<GalleryVideos />} />
    <Route path="studentfinance"  element={<Studentfinance />} />
    <Route path="teachersfinance" element={<Teachersfinance />} />
    <Route path="group-a"         element={<GroupASalary />} />
    <Route path="group-b"         element={<GroupBSalary />} />
    <Route path="group-c"         element={<GroupCSalary />} />
    <Route path="group-d"         element={<GroupDSalary />} />
    <Route path="/expenses"       element={<Expense />} />
    <Route path="/chat"           element={<FinanceChat />} />
    <Route path="holidays"        element={<FinanceHolidayPage />} />
    <Route path="*"               element={<Navigate to="dashboard" replace />} />
  </Routes>
</PageLayout>
  );
};
 
export default FinanceRoutes;