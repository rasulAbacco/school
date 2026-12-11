// client/src/busHead/routes/BusHeadRoutes.jsx
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import PageLayout from "../components/PageLayout";
import { lazyPage } from "../../shared/lazyPage";

// Each page is loaded when it is opened, so the app starts quickly
const Dashboard = lazyPage(() => import("../pages/Dashboard"));
const VehicleTracking = lazyPage(() => import("../pages/VehicleTracking"));
const BusRecords = lazyPage(() => import("../pages/BusRecords"));
const GpsDrivers = lazyPage(() => import("../pages/GpsDrivers"));

function BusHeadRoutes() {
  return (
    <PageLayout>
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="vehicle-tracking" element={<VehicleTracking />} />
        <Route path="bus-records" element={<BusRecords />} />
        <Route path="gps-drivers" element={<GpsDrivers />} />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
      </Routes>
    </PageLayout>
  );
}

export default BusHeadRoutes;