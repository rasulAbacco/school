import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { counts, lastKm, totalKm } from "../lib/records";
import { useRecords } from "../lib/recordStore";
import { num, t } from "../lib/strings";
import { Button, Card, Note } from "../components/ui";
import { Choice, DateField, More, NumberField, PhotoField, TextField } from "../components/fields";
import RecordPage, { useRecordForm } from "../components/RecordPage";

const FIELD = { START: "startKm", END: "endKm" };

export default function KmForm({ bus, edit, onBack, onSaved, onCorrect }) {
  const form = useRecordForm("KM", bus, edit);
  const { v, put } = form;
  const { all, box } = useRecords();
  const day = all.find((r) => r.type === "KM" && r.date === v.date && r.vehicleId === bus.id && counts(r));
  const [picked, pick] = useState(null);
  const [again, setAgain] = useState(false); // changing a reading that is still on the phone
  const setPicked = (x) => {
    pick(x);
    setAgain(false);
  };

  if (edit)
    return (
      <RecordPage form={form} title={t("km")} record={{ startKm: v.startKm, endKm: v.endKm, remarks: v.remarks }} onBack={onBack} onSaved={onSaved}>
        <NumberField label={t("startKm")} unit="km" value={v.startKm} onChange={(startKm) => put({ startKm })} />
        <NumberField label={t("endKm")} unit="km" value={v.endKm} onChange={(endKm) => put({ endKm })} />
        <TextField label={t("remarks")} value={v.remarks} onChange={(remarks) => put({ remarks })} />
      </RecordPage>
    );

  const part = picked || (day?.startKm == null ? "START" : "END");
  const field = FIELD[part];
  const done = day?.[field] != null && !again;
  const unsent = box.find((i) => i.kind === "RECORD" && !i.serverId && !i.error && i.record.type === "KM" && i.record.date === v.date && i.record.vehicleId === bus.id && i.record[field] != null);
  const total = totalKm({ ...day, [field]: done ? day[field] : v[field] });
  return (
    <RecordPage
      form={form} title={t("km")} record={{ [field]: v[field], remarks: v.remarks }} photos={v.photos.filter((p) => p.slot === part)}
      km={v[field]} other={day} changing={again ? day?.id : null} label={t(`save_${part}`)} hideSave={done} onBack={onBack} onSaved={onSaved}
    >
      <DateField value={v.date} onChange={(date) => { setPicked(null); put({ date }); }} />
      <Choice
        label={t("km")} hideLabel value={part} onChange={setPicked}
        options={["START", "END"].map((k) => [k, `${day?.[FIELD[k]] != null ? "✓ " : ""}${t(FIELD[k])}`])}
      />
      {done ? (
        <Card className="text-center">
          <CircleCheck size={40} aria-hidden className="mx-auto text-ok" />
          <p className="mt-2 mb-0 text-lg text-mute">{t(field)}</p>
          <p className="m-0 text-4xl font-extrabold tabular-nums">{num(day[field])} km</p>
          <p className={`mt-1 mb-0 text-base font-semibold ${unsent ? "text-warn" : "text-ok"}`}>{t(unsent ? "recWaiting" : "recSent")}</p>
        </Card>
      ) : (
        <>
          <NumberField big label={t(field)} unit="km" value={v[field]} onChange={(x) => put({ [field]: x })} hint={lastHint(again ? all.filter((r) => r !== day) : all, bus.id, v.date)} />
          <PhotoField key={part} label={t("kmPhoto")} slot={part} value={form.photo(part)} onChange={(p) => form.setPhoto(part, p)} />
        </>
      )}
      {total !== null && total >= 0 && (
        <p className="m-0 flex items-baseline justify-between rounded-2xl bg-white p-5 text-lg">
          {t("totalKm")} <strong className="text-3xl tabular-nums">{num(total)} km</strong>
        </p>
      )}
      {done && unsent && (
        <Button tone="plain" onClick={() => { put({ [field]: unsent.record[field], remarks: unsent.record.remarks, photos: unsent.photos }); setAgain(true); }}>{t("recEdit")}</Button>
      )}
      {done && !day.waiting && (
        day.correction?.status === "PENDING" ? <Note tone="info">{t("recAsked")}</Note> : <Button tone="plain" onClick={() => onCorrect(day)}>{t("recWrong")}</Button>
      )}
      {!done && <More><TextField label={t("remarks")} value={v.remarks} onChange={(remarks) => put({ remarks })} /></More>}
    </RecordPage>
  );
}
export function lastHint(all, vehicleId, day) {
  const last = lastKm(all, vehicleId, day);
  return last === null ? null : t("lastKm", { n: num(last) });
}
