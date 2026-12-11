// App.jsx
import "./App.css";
import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { Capacitor } from "@capacitor/core";
import { connectSocket } from "./socket";

import { getAuth } from "./auth/storage";

import ScrollToTop from "./components/ScrollToTop";
import { lazyPage } from "./shared/lazyPage";

// Loaded when needed: a parent never downloads the admin pages or the website
const Login = lazyPage(() => import("./auth/Login"));
const AndroidLogin = lazyPage(() => import("./auth/AndroidLogin"));
const Register = lazyPage(() => import("./auth/Register"));
const ForgotPassword = lazyPage(() => import("./auth/ForgotPassword"));
const VerifyOtp = lazyPage(() => import("./auth/VerifyOtp"));
const ResetPassword = lazyPage(() => import("./auth/ResetPassword"));
const AdminRoutes = lazyPage(() => import("./admin/Routes"));
const StudentRoutes = lazyPage(() => import("./student/Routes"));
const SuperAdminRoutes = lazyPage(() => import("./superAdmin/Routes"));
const TeacherRoutes = lazyPage(() => import("./teacher/Routes"));
const ParentRoutes = lazyPage(() => import("./parent/Routes"));
const FinanceRoutes = lazyPage(() => import("./finance/Routes"));
const BusHeadRoutes = lazyPage(() => import("./busHead/routes/BusHeadRoutes"));
const PublicLayout = lazyPage(() => import("./LandingPages/components/PublicLayout"));
const Home = lazyPage(() => import("./LandingPages/Home"));
const Pricing = lazyPage(() => import("./LandingPages/pricing/Pricing"));
const About = lazyPage(() => import("./LandingPages/About"));
const Contact = lazyPage(() => import("./LandingPages/ContactUs"));
const Terms = lazyPage(() => import("./LandingPages/components/terms"));
const FAQ = lazyPage(() => import("./LandingPages/components/FAQ"));
const PrivacyPolicy = lazyPage(() => import("./LandingPages/components/PrivacyPolicy"));

function App() {
  const auth = getAuth();

  // Detect whether the app is running inside
  // Capacitor Android/iOS or normal web browser.
  const isApp = Capacitor.isNativePlatform();

  useEffect(() => {
    const userId = auth?.user?.id;

    if (!userId) return;

    let socketInstance;

    try {
      socketInstance = connectSocket(userId);
    } catch (error) {
      console.log("Socket connection failed:", error);
    }

    return () => {
      if (socketInstance?.connected) {
        socketInstance.disconnect();
      }
    };
  }, [auth?.user?.id]);

  // Decide where a logged-in user should go
  const getDashboardPath = () => {
    if (!auth) {
      return "/login";
    }

    if (auth.accountType === "staff" && auth.role === "ADMIN") {
      return "/admin/dashboard";
    }

    if (auth.accountType === "staff" && auth.role === "TEACHER") {
      return "/teacher/dashboard";
    }

    if (auth.accountType === "staff" && auth.role === "FINANCE") {
      return "/finance/dashboard";
    }

    if (auth.accountType === "student") {
      return "/student/dashboard";
    }

    if (auth.accountType === "parent") {
      return "/parent/dashboard";
    }

    if (auth.accountType === "superAdmin" || auth.role === "SUPER_ADMIN") {
      return "/superAdmin/dashboard";
    }

    if (auth.accountType === "busHead") {
      return "/busHead/dashboard";
    }

    return "/login";
  };

  return (
    <>
      <Toaster position="top-right" reverseOrder={false} />

      <ScrollToTop />

      <Routes>
        {/* =====================================================
            WEBSITE ONLY - LANDING PAGES
            These routes are available only on normal website.
            They will NOT be used as the APK home page.
        ====================================================== */}

        {!isApp && (
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />

            <Route path="/pricing" element={<Pricing />} />

            <Route path="/about" element={<About />} />

            <Route path="/contact" element={<Contact />} />

            <Route path="/faq" element={<FAQ />} />

            <Route path="/terms" element={<Terms />} />

            <Route path="/privacy" element={<PrivacyPolicy />} />
             <Route path="/login" element={<Login />} />
             
          </Route>
        )}

        {/* =====================================================
            AUTHENTICATION PAGES
            Available on both website and APK.
        ====================================================== */}

        {isApp ? (
          <Route path="/login" element={<AndroidLogin />} />
        ) : (
          <Route path="/login" element={<Login />} />
        )}

        <Route path="/register" element={<Register />} />

        <Route path="/forgot-password" element={<ForgotPassword />} />

        <Route path="/verify-otp" element={<VerifyOtp />} />

        <Route path="/reset-password" element={<ResetPassword />} />

        {/* =====================================================
            APK ROOT
            Android APK opening "/" will go to:
            
            - Login if user is not logged in
            - Dashboard if user is already logged in
        ====================================================== */}

        {isApp && (
          <Route
            path="/"
            element={<Navigate to={getDashboardPath()} replace />}
          />
        )}

        {/* =====================================================
            PRIVATE ROUTES
        ====================================================== */}

        {/* ADMIN */}
        {auth?.accountType === "staff" && auth?.role === "ADMIN" && (
          <Route path="/admin/*" element={<AdminRoutes />} />
        )}

        {/* TEACHER */}
        {auth?.accountType === "staff" && auth?.role === "TEACHER" && (
          <Route path="/teacher/*" element={<TeacherRoutes />} />
        )}

        {/* FINANCE */}
        {auth?.accountType === "staff" && auth?.role === "FINANCE" && (
          <Route path="/finance/*" element={<FinanceRoutes />} />
        )}

        {/* STUDENT */}
        {auth?.accountType === "student" && (
          <Route path="/student/*" element={<StudentRoutes />} />
        )}

        {/* PARENT */}
        {auth?.accountType === "parent" && (
          <Route path="/parent/*" element={<ParentRoutes />} />
        )}

        {/* SUPER ADMIN */}
        {(auth?.accountType === "superAdmin" ||
          auth?.role === "SUPER_ADMIN") && (
          <Route path="/superAdmin/*" element={<SuperAdminRoutes />} />
        )}

        {/* BUS HEAD */}
        {auth?.accountType === "busHead" && (
          <Route path="/busHead/*" element={<BusHeadRoutes />} />
        )}

        {/* =====================================================
            FALLBACK
        ====================================================== */}

        <Route
          path="*"
          element={<Navigate to={getDashboardPath()} replace />}
        />
      </Routes>
    </>
  );
}

export default App;
