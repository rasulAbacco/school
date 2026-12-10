// client/src/admin/pages/tracking/TrackingPage.jsx
// Same live map, GPS source switch and driver management as the Super Admin.
// The server limits everything to the admin's own school.
import VehicleManagement from "../../../superAdmin/pages/VehicleTracking/VehicleManagement";

export default function TrackingPage() {
  return <VehicleManagement />;
}
