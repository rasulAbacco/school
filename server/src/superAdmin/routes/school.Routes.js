 
import express from "express";
import authMiddleware from "../../middlewares/authMiddleware.js";
import { authorizeRoles } from "../../middlewares/roleMiddleware.js";

import {
  createSchool,
  getAllSchools,
  getSchoolById,
  updateSchool,
  getSchoolUsage,
} from "../controllers/school.controller.js";

const router = express.Router();

// Usage stats
router.get(
  "/usage",
  authMiddleware,
  getSchoolUsage
);

// Create
router.post(
  "/",
  authMiddleware,
  authorizeRoles("SUPER_ADMIN"),
  createSchool
);

// Get all
router.get(
  "/",
  authMiddleware,
  getAllSchools
);

// Get single
router.get(
  "/:id",
  authMiddleware,
  getSchoolById
);

// Update
router.put(
  "/:id",
  authMiddleware,
  authorizeRoles("SUPER_ADMIN"),
  updateSchool
);

// Activate / Deactivate
router.patch(
  "/:id",
  authMiddleware,
  authorizeRoles("SUPER_ADMIN"),
  updateSchool
);

export default router;
 