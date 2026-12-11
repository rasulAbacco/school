// Fuel and other expenses
import { CATEGORIES, FUELS, PAYMENTS, pricePerLitre } from "../lib/records";
import { useRecords } from "../lib/recordStore";
import { num, t } from "../lib/strings";
import { Choice, DateField, More, NumberField, PhotoField, SelectField, TextField, TimeField } from "../components/fields";
import RecordPage, { useRecordForm } from "../components/RecordPage";
import { lastHint } from "./KmForm";

const named = (prefix, list) => list.map((k) => [k, t(`${prefix}_${k}`)]);

export default function MoneyForm({ type, bus, edit, onBack, onSaved }) {
  const { all } = useRecords();
  const before = all.find((r) => r.type === type); // the same fuel and payment as last time
  const fuel = type === "FUEL";
  const form = useRecordForm(type, bus, edit, { payment: before?.payment || "CASH", ...(fuel ? { fuelType: before?.fuelType || "DIESEL" } : {}) });
  const { v, put } = form;
  const on = (key) => (value) => put({ [key]: value });
  const { time, amount, payment, place, odometer, remarks } = v;
  const record = {
    time, amount, payment, place, odometer, remarks,
    ...(fuel ? { fuelType: v.fuelType, litres: v.litres } : { category: v.category, description: v.description }),
  };
  const price = fuel && pricePerLitre(v);
  const photo = !edit?.sent && <PhotoField label={t(fuel ? "receipt" : "bill")} slot="BILL" value={form.photo("BILL")} onChange={(p) => form.setPhoto("BILL", p)} />;
  const km = (
    <NumberField label={t("odometer")} unit="km" optional={!fuel} value={odometer} onChange={on("odometer")} hint={lastHint(all, bus.id, v.date)} />
  );
  return (
    <RecordPage form={form} title={t(fuel ? "fuel" : "expense")} record={record} km={odometer} onBack={onBack} onSaved={onSaved}>
      <div className="grid grid-cols-[1.6fr_1fr] items-end gap-2.5">
        <DateField value={v.date} onChange={on("date")} />
        <TimeField value={time} onChange={on("time")} />
      </div>
      {fuel ? (
        <>
          <Choice label={t("fuelType")} value={v.fuelType} options={named("fuel", FUELS)} onChange={on("fuelType")} />
          <NumberField label={t("litres")} unit={t("litre")} decimals={2} value={v.litres} onChange={on("litres")} />
        </>
      ) : (
        <SelectField label={t("category")} empty={t("choose")} value={v.category} options={named("cat", CATEGORIES)} onChange={on("category")} />
      )}
      <NumberField label={t("amount")} unit="₹" decimals={2} value={amount} onChange={on("amount")} hint={price ? t("pricePerLitre", { n: num(price) }) : null} />
      {fuel && km}
      {photo}
      <Choice label={t("payment")} value={payment} options={named("pay", PAYMENTS)} onChange={on("payment")} />
      <More>
        {!fuel && <TextField label={t("description")} value={v.description} onChange={on("description")} />}
        <TextField label={t(fuel ? "pump" : "shop")} value={place} onChange={on("place")} max={100} />
        {!fuel && km}
        <TextField label={t("remarks")} value={remarks} onChange={on("remarks")} />
      </More>
    </RecordPage>
  );
}
