// What the four record screens share: kept drafts, date and bus, errors, the Save button
import { useEffect, useRef, useState } from "react";
import { dayOf, lastKm, looksOdd, mistakeOf, timeOf } from "../lib/records";
import { getDraft, saveCorrection, saveRecord, setDraft, useRecords } from "../lib/recordStore";
import { dateText, num, t } from "../lib/strings";
import { Button, Note, Page, Sheet } from "./ui";
import { TextField } from "./fields";

/**
 * edit: null | { record, sent }. A sent record is only changed after the school agrees.
 * Returns the form values and what RecordPage needs.
 */
export function useRecordForm(type, bus, edit, first = {}) {
  const key = edit ? `${type}:${edit.record.id}` : type;
  const [v, setV] = useState(() => getDraft(key) || { date: dayOf(), time: timeOf(), photos: [], ...first, ...edit?.record, ...(edit ? { photos: edit.photos || [] } : {}) });
  const put = (patch) =>
    setV((old) => {
      const next = { ...old, ...patch };
      setDraft(key, next);
      return next;
    });
  return {
    v, put, type, bus, edit,
    photo: (slot) => v.photos.find((p) => p.slot === slot) || null,
    setPhoto: (slot, p) => put({ photos: [...v.photos.filter((x) => x.slot !== slot), ...(p ? [p] : [])] }),
    clear: () => setDraft(key, null),
  };
}

/** `record`: what is saved; `km`: the odometer number to look at twice; `other`: the day's KM record;
 *  `changing`: id of the record whose own number must not be compared */
export default function RecordPage({ form, title, record, photos, km, other, changing, label, hideSave, onBack, onSaved, children }) {
  const { bus, edit, type, v, put } = form;
  const { all } = useRecords();
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const saving = useRef(false); // a second tap must not save it twice
  const vehicleId = edit?.record.vehicleId || bus.id;
  const last = lastKm(all.filter((r) => r.id !== (edit?.record.id || changing)), vehicleId, v.date);
  const full = { ...record, type, date: v.date, vehicleId, regNo: edit?.record.regNo || bus.regNo };
  useEffect(() => setError(""), [v]);

  const save = async (sure) => {
    const mistake = mistakeOf(full, dayOf(), other);
    if (mistake) return setError(t(mistake));
    if (!sure && km && looksOdd(km, last)) return setAsking(true);
    if (saving.current) return;
    saving.current = true;
    if (edit?.sent) await saveCorrection(edit.record.id, full, v.reason || "");
    else await saveRecord(full, photos || v.photos, edit?.record.id);
    form.clear();
    onSaved(edit?.sent ? "recAsked" : "recSaved");
  };

  return (
    <Page
      title={title}
      onBack={onBack}
      footer={
        !hideSave && (
          <>
            {error && <Note tone="bad">{error}</Note>}
            <Button tone="bus" onClick={() => save(false)} className="min-h-18 leading-tight">
              <span className="block text-2xl font-extrabold">{edit?.sent ? t("recSendFix") : label || t("save")}</span>
              <span className="block text-base font-semibold">{dateText(v.date)}</span>
            </Button>
          </>
        )
      }
    >
      <p className="m-0 flex items-baseline justify-between gap-3 text-lg text-mute">
        {t("bus")} <strong className="text-xl text-ink wrap-anywhere">{full.regNo}</strong>
      </p>
      {edit?.sent && <Note tone="info">{t("recFixNote")}</Note>}
      {children}
      {edit?.sent && <TextField label={t("recReason")} value={v.reason} onChange={(reason) => put({ reason })} />}
      {asking && (
        <Sheet title={t("recOddTitle")}>
          <p className="mt-2 mb-5 text-lg">{t("recOdd", { last: num(last), now: num(km) })}</p>
          <div className="grid gap-3">
            <Button onClick={() => setAsking(false)}>{t("recOddChange")}</Button>
            <Button tone="plain" onClick={() => save(true)}>{t("recOddYes")}</Button>
          </div>
        </Sheet>
      )}
    </Page>
  );
}
