import { CHECKS, counts, weekOf } from "../lib/records";
import { useRecords } from "../lib/recordStore";
import { dateText, t } from "../lib/strings";
import { Card, Note } from "../components/ui";
import { Choice, DateField, More, NumberField, PhotoField, TextField } from "../components/fields";
import RecordPage, { useRecordForm } from "../components/RecordPage";

export default function CheckForm({ bus, edit, onBack, onSaved }) {
  const form = useRecordForm("CHECK", bus, edit, { checks: {} });
  const { v, put } = form;
  const { all } = useRecords();
  const items = Object.entries(CHECKS);
  const count = items.filter(([k]) => v.checks[k]?.value).length;
  const done = !edit && all.find((r) => r.type === "CHECK" && r.vehicleId === bus.id && counts(r) && weekOf(r.date) === weekOf(v.date));
  const set = (key, patch) => put({ checks: { ...v.checks, [key]: { ...v.checks[key], ...patch } } });
  const problem = ([key, [good]]) => v.checks[key]?.value && v.checks[key].value !== good;
  const bad = items.filter(problem).map(([k]) => k);
  // A note or photo of an item that is good again is left out
  const checks = Object.fromEntries(Object.entries(v.checks).map(([k, c]) => [k, bad.includes(k) ? c : { value: c.value }]));

  return (
    <RecordPage
      form={form} title={t("check")} record={{ checks, odometer: v.odometer, remarks: v.remarks }}
      photos={v.photos.filter((p) => bad.includes(p.slot))} hideSave={!!done} onBack={onBack} onSaved={onSaved}
    >
      <DateField value={v.date} onChange={(date) => put({ date })} />
      {done ? (
        <Note tone="ok">{t("checkDone", { date: dateText(done.date) })}</Note>
      ) : (
        <>
          <div aria-live="polite">
            <p className="mt-0 mb-2 text-lg font-bold">{t("checkCount", { n: count, total: items.length })}</p>
            <div className="h-3 overflow-hidden rounded-full bg-line"><div className="h-full bg-ok" style={{ width: `${(100 * count) / items.length}%` }} /></div>
          </div>
          {items.map(([key, answers]) => (
            <Card key={key} className="grid gap-3 !p-4">
              <h2 className="m-0 text-xl font-extrabold">{t(`check_${key}`)}</h2>
              <Choice
                hideLabel label={t(`check_${key}`)} value={v.checks[key]?.value} onChange={(value) => set(key, { value })}
                options={answers.map((a, i) => [a, t(`answer_${a}`), i ? "bad" : "ok"])}
              />
              {bad.includes(key) && (
                <>
                  <TextField label={t("problemWhat")} value={v.checks[key].note} onChange={(note) => set(key, { note })} />
                  {!edit?.sent && <PhotoField label={t("problemPhoto")} slot={key} value={form.photo(key)} onChange={(p) => form.setPhoto(key, p)} />}
                </>
              )}
            </Card>
          ))}
          <More>
            <NumberField label={t("odometer")} unit="km" optional value={v.odometer} onChange={(odometer) => put({ odometer })} />
            <TextField label={t("remarks")} value={v.remarks} onChange={(remarks) => put({ remarks })} />
          </More>
        </>
      )}
    </RecordPage>
  );
}
