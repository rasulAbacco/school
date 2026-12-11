// server/test/schools.test.js — who may edit a school's details.
// Needs a THROWAWAY database, like driverGps.test.js.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import jwt from "jsonwebtoken";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway database");
// School backups go to this fake cloud storage, never to the real one in .env
const storage = http.createServer((req, res) => req.resume().on("end", () => res.end()));
await new Promise((r) => storage.listen(0, "127.0.0.1", r));
Object.assign(process.env, {
  R2_ENDPOINT: `http://127.0.0.1:${storage.address().port}`,
  R2_BUCKET: "test",
  R2_ACCESS_KEY: "test",
  R2_SECRET_KEY: "test",
  REDIS_URL: "",
  DATABASE_URL: url,
  JWT_SECRET: "test-secret",
});
const quiet = console.log;
console.log = () => {};
const { prisma } = await import("../src/config/db.js");
const { default: schoolRoutes } = await import("../src/superAdmin/routes/school.Routes.js");

const tag = `sc${Date.now().toString(36)}`;
const sign = (p) => jwt.sign(p, process.env.JWT_SECRET, { expiresIn: "1h" });
let server, base, one, two;
const edit = async (method, id, token, body) => {
  const res = await fetch(`${base}/api/schools/${id}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return res.status;
};
const read = (id) => prisma.school.findUnique({ where: { id } });

before(async () => {
  const mk = async (n) => {
    const uni = await prisma.university.create({ data: { name: n, code: `${n}${tag}` } });
    const sa = await prisma.superAdmin.create({
      data: { name: n, email: `${n}${tag}@t.test`, password: "x", universityId: uni.id },
    });
    const school = await prisma.school.create({
      data: {
        name: n, code: `S${n}${tag}`, type: "SCHOOL", phone: "111",
        universityId: uni.id, superAdminId: sa.id,
      },
    });
    const token = sign({ id: sa.id, role: "SUPER_ADMIN", userType: "superAdmin", universityId: uni.id });
    return { uni, school, token };
  };
  one = await mk("A");
  two = await mk("B");
  const app = express();
  app.use(express.json());
  app.use("/api/schools", schoolRoutes);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  console.log = quiet;
  server.closeAllConnections();
  server.close();
  storage.closeAllConnections();
  storage.close();
  await prisma.$disconnect();
});

test("only a Super Admin can edit a school", async () => {
  const { school, uni } = one;
  for (const [role, userType] of [
    ["ADMIN", "staff"], ["TEACHER", "staff"], ["FINANCE", "staff"],
    ["PARENT", "parent"], ["STUDENT", "student"], ["BUS_HEAD", "busHead"], ["DRIVER", "driver"],
  ]) {
    const token = sign({ id: "x", role, userType, schoolId: school.id, universityId: uni.id });
    for (const method of ["PUT", "PATCH"])
      assert.equal(await edit(method, school.id, token, { phone: "999" }), 403, `${role} ${method}`);
  }
  assert.equal((await read(school.id)).phone, "111");
});

test("a Super Admin edits only their own schools", async () => {
  assert.equal(await edit("PUT", two.school.id, one.token, { phone: "999" }), 404);
  assert.equal(await edit("PATCH", two.school.id, one.token, { isActive: false }), 404);
  const noUni = sign({ id: "x", role: "SUPER_ADMIN", userType: "superAdmin" });
  assert.equal(await edit("PUT", two.school.id, noUni, { phone: "999" }), 404);
  const other = await read(two.school.id);
  assert.equal(other.phone, "111");
  assert.equal(other.isActive, true);
});

test("the Super Admin's own edit form still works, and cannot move a school", async () => {
  const { school, token, uni } = one;
  assert.equal(
    await edit("PUT", school.id, token, {
      name: "New name", code: school.code, type: "SCHOOL", phone: "222",
      universityId: two.uni.id, invoiceSeq: 500,
    }),
    200,
  );
  assert.equal(await edit("PATCH", school.id, token, { isActive: false }), 200);
  const s = await read(school.id);
  assert.deepEqual(
    [s.name, s.phone, s.isActive, s.universityId, s.invoiceSeq, s.code],
    ["New name", "222", false, uni.id, 0, school.code],
  );
});
