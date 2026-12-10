import { uploadToCloud } from "./cloud.service.js";


// JSON has no BigInt (used for some record ids): write it as text
const bigIntSafe = (_key, value) =>
  typeof value === "bigint" ? value.toString() : value;

export async function saveSchoolBackup({
  schoolId,
  module,
  recordId,
  action,
  data,
}) {

  try {

    const timestamp = Date.now();

    // safe file name
    const safeModule = module.toLowerCase();

  const schoolName =
  data?.school?.name ||
  data?.schoolName ||
  "school";

const safeSchoolName = schoolName
  .replace(/[^a-zA-Z0-9]/g, "_");

const key =
  `record-backups/${schoolId}/` +
  `${safeModule}/` +
  `${recordId}/` +
  `${action}-${timestamp}.json`;

    // upload json
    await uploadToCloud(
      {
        buffer: Buffer.from(
          JSON.stringify(data, bigIntSafe, 2)
        ),
        mimetype: "application/json",
      },
      key
    );

    // optional DB tracking
  

    console.log("✅ Backup saved:", key);

  } catch (err) {

    console.error(
      "❌ School backup failed:",
      err.message
    );

  }

}