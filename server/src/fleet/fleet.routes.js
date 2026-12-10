// server/src/fleet/fleet.routes.js — mounted at /api/fleet (ERP)
import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import * as c from "./fleet.controller.js";

const router = Router();
router.use(requireAuth);
router.get("/schools", c.listSchools);
router.get("/vehicles", c.listVehicles);
router.patch("/vehicles/:id/source", c.switchSource);
router.get("/drivers", c.listDrivers);
router.post("/drivers", c.createDriver);
router.patch("/drivers/:id", c.updateDriver);
router.post("/drivers/:id/reset-password", c.resetPassword);
router.post("/drivers/:id/end-trip", c.endDriverTrip);

export default router;
