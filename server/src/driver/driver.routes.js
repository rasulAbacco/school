// server/src/driver/driver.routes.js — mounted at /api/driver
import express, { Router } from "express";
import { requireDriver, driverLoginLimiters } from "./driver.auth.js";
import * as c from "./driver.controller.js";

const router = Router();
router.post("/login", ...driverLoginLimiters, c.login);

router.use(requireDriver);
router.post("/logout", c.logout);
router.get("/my-bus", c.myBus);
router.post("/trip/start", c.tripStart);
router.post("/trip/end", c.tripEnd);
router.get("/trip/active", c.tripActive);
router.get("/trip/route", c.tripRoute);
router.post("/trip/students", c.tripStudents);
router.post("/trip/delay", c.tripDelay);
router.get("/records", c.recordList);
router.post("/records", c.recordAdd);
router.get("/records/photos/:id", c.recordPhotoUrl);
router.post("/records/:id/corrections", c.recordCorrect);
router.post("/records/:id/photos", express.raw({ type: "image/jpeg", limit: "8mb" }), c.recordPhoto);
router.post("/sos", c.sos);
router.get("/sos/:id", c.sosStatus);
router.post("/sos/:id/cancel", c.sosCancel);
router.post("/location", c.locationSingle);
router.post("/location/batch", c.locationBatch);
router.get("/location/status", c.locationStatus);

export default router;
