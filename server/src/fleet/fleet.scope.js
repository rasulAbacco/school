// server/src/fleet/fleet.scope.js — which schools may this ERP user manage?
import { prisma } from "../config/db.js";
import { getBusHeadSchoolsService } from "../busHead/busHead.service.js";

/** Super Admin → every school of the university, Admin → own school. */
export const staffSchoolWhere = (user) => {
  if (!user?.universityId) return null;
  if (user.role === "SUPER_ADMIN") return { universityId: user.universityId };
  if (user.role === "ADMIN" && user.schoolId)
    return { universityId: user.universityId, id: user.schoolId };
  return null;
};

export const requireTransportStaff = (req, res, next) =>
  staffSchoolWhere(req.user)
    ? next()
    : res.status(403).json({
        success: false,
        message: "Admin or Super Admin access required",
      });

/** Schools for Super Admin, Admin and Bus Head. Throws 403 for anyone else. */
export async function schoolsInScope(user) {
  if (user?.userType === "busHead") {
    const { schools } = await getBusHeadSchoolsService({
      busHeadId: user.id,
      universityId: user.universityId,
    });
    return schools;
  }
  const where = staffSchoolWhere(user);
  if (!where) throw { status: 403, message: "You do not have access" };
  return prisma.school.findMany({
    where: { ...where, deletedAt: null },
    select: { id: true, name: true, code: true },
    orderBy: { name: "asc" },
  });
}

export async function schoolIdsInScope(user, requested) {
  const ids = (await schoolsInScope(user)).map((s) => s.id);
  if (!requested) return ids;
  if (!ids.includes(requested))
    throw { status: 403, message: "You do not have access to this school" };
  return [requested];
}
