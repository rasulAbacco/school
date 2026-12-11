// server/src/fleet/fleet.routes.js — mounted at /api/fleet (ERP)
import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import * as c from "./fleet.controller.js";
import * as b from "./fleet.safety.js";
import * as r from "./fleet.records.js";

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
router.get("/boarding", b.listBoarding);
router.get("/alerts", b.listAlerts);
router.post("/alerts/:id/seen", b.seeAlert);
router.post("/alerts/:id/resolve", b.resolveAlert);
router.get("/records", r.listRecords);
router.get("/records/open", r.countOpen);
router.get("/records/report", r.report);
router.get("/records/report.xlsx", r.reportFile);
router.get("/records/:id", r.getRecord);
router.patch("/records/:id", r.correctRecord);
router.post("/records/:id/review", r.reviewRecord);
router.post("/records/:id/solved", r.solveProblems);
router.post("/records/:id/corrections/:changeId", r.reviewCorrection);

export default router;
