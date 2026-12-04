"use client";
// Where an appointment is held: the office (its address and map link come from «بيانات المكتب»), or another place
// written by hand with its own map link (or a Zoom / Teams link for a remote session).
import { useState } from "react";
import { Field, inputCls } from "@/components/ui";

export default function PlaceFields({ officePlace, place, mapUrl, office }: { officePlace: string; place: string | null; mapUrl: string | null; office: { address: string; mapUrl?: string } }) {
  const atOffice0 = !place && !mapUrl ? true : /^مقر (المكتب|مكتب)/.test(place ?? "");
  const [atOffice, setAtOffice] = useState(atOffice0);
  return (
    <>
      <Field label="المكان" wide>
        <select value={atOffice ? "office" : "other"} onChange={(e) => setAtOffice(e.target.value === "office")} className={inputCls}>
          <option value="office">مقر المكتب</option>
          <option value="other">مكان آخر</option>
        </select>
      </Field>
      {atOffice ? (
        <div className="rounded-lg bg-background px-3 py-2 text-sm sm:col-span-2">
          <input type="hidden" name="place" value={officePlace} />
          <input type="hidden" name="map_url" value="" />
          <div>{office.address ? `العنوان: ${office.address}` : <span className="text-amber-800">لم يُسجَّل عنوان المكتب بعد.</span>}</div>
          <div className="text-xs text-muted">
            {office.mapUrl ? (
              <>
                الموقع الجغرافي:{" "}
                <a href={office.mapUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline" dir="ltr">
                  {office.mapUrl}
                </a>
              </>
            ) : (
              "لم يُسجَّل رابط الموقع الجغرافي للمكتب."
            )}{" "}
            يُضافان تلقائياً إلى الإيميل. يُعدَّلان من «الإعدادات» ← «بيانات المكتب».
          </div>
        </div>
      ) : (
        <>
          <Field label="اكتب المكان" wide>
            <input name="place" required defaultValue={atOffice0 ? "" : place ?? ""} placeholder="مثل: موقع المشروع - لوسيل" className={inputCls} />
          </Field>
          <Field label="رابط الموقع الجغرافي: رابط خرائط Google، أو رابط Zoom أو Teams للجلسة عن بُعد" wide>
            <input name="map_url" dir="ltr" defaultValue={atOffice0 ? "" : mapUrl ?? ""} placeholder="https://maps.app.goo.gl/…" className={inputCls} />
          </Field>
        </>
      )}
    </>
  );
}
