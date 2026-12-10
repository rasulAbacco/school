// server/src/driver/driver.auth.js
// Driver tokens carry NO schoolId / universityId on purpose: every other API
// scopes by those, so a driver token is useless outside /api/driver.
import jwt from "jsonwebtoken";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { prisma } from "../config/db.js";
import { verifyToken } from "../modules/auth/auth.utils.js";

const TOKEN_DAYS = Number(process.env.DRIVER_TOKEN_DAYS || 30);

/** "+91 98765 43210", "098765..." → "9876543210"; null when not valid */
export const normalizeDriverPhone = (phone) => {
  const d = String(phone || "").replace(/\D/g, "");
  const ten = d.length > 10 ? d.slice(-10) : d;
  const prefix = d.slice(0, d.length - ten.length);
  if (!/^[6-9]\d{9}$/.test(ten) || !["", "0", "91", "091"].includes(prefix))
    return null;
  return ten;
};

export const signDriverToken = (driver) =>
  jwt.sign(
    {
      id: driver.id,
      role: "DRIVER",
      userType: "driver",
      tv: driver.tokenVersion,
    },
    process.env.JWT_SECRET,
    { expiresIn: `${TOKEN_DAYS}d` },
  );

/** Checks the account on every request, so deactivating works immediately. */
export const requireDriver = async (req, res, next) => {
  const deny = (message) =>
    res.status(401).json({ success: false, code: "LOGIN_REQUIRED", message });
  let claims;
  try {
    claims = verifyToken(req.headers.authorization?.split(" ")[1]);
  } catch {
    return deny("Please log in again");
  }
  if (claims?.userType !== "driver") return deny("Driver login required");
  try {
    const driver = await prisma.driver.findUnique({
      where: { id: claims.id },
      include: {
        school: {
          select: { id: true, name: true, phone: true, isDeactivated: true, deletedAt: true },
        },
        vehicle: {
          select: {
            id: true,
            schoolId: true,
            regNo: true,
            vehicleName: true,
            vehicleType: true,
            isActive: true,
            trackingSource: true,
          },
        },
      },
    });
    if (!driver || driver.tokenVersion !== claims.tv)
      return deny("You were logged out. Please log in again");
    if (!driver.isActive)
      return deny("Your account is inactive. Contact your school");
    if (driver.school.isDeactivated || driver.school.deletedAt)
      return deny("This school account is not active");
    req.driver = driver;
    req.driverTokenExp = claims.exp;
    next();
  } catch (err) {
    // Database trouble must not look like a logout to the phone
    console.error("[requireDriver]", err.message);
    res.status(503).json({ success: false, message: "Server busy, try again" });
  }
};

const limiter = (limit, keyGenerator) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    keyGenerator,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many wrong attempts. Try again in 15 minutes",
    },
  });

// Per phone number stops password guessing; per IP stops number scanning.
export const driverLoginLimiters = [
  limiter(8, (req) => `p:${normalizeDriverPhone(req.body?.phone) || "x"}`),
  limiter(40, (req) => `i:${ipKeyGenerator(req.ip)}`),
];
