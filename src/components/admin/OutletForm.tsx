import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { DAY_NAMES } from "@/lib/hours";
import type { ActionResult } from "@/lib/action-result";

type Row = Record<string, unknown>;
interface Hours { day: number; open: string | null; close: string | null; closed: boolean }

export function OutletForm({ action, outlet }: { action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; outlet?: Row }) {
  const v = (k: string) => (outlet?.[k] === null || outlet?.[k] === undefined ? "" : String(outlet[k]));
  const hours = (outlet?.opening_hours as Hours[] | undefined) ?? [];
  return (
    <ActionForm action={action} submitLabel={outlet ? "Save outlet" : "Create outlet"}
      confirm={outlet ? "Save changes to this outlet? If it is active, the website updates immediately." : undefined}>
      {outlet && <input type="hidden" name="id" value={v("id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Outlet name" name="name" required maxLength={120} defaultValue={v("name")} />
        <Field label="URL slug" name="slug" maxLength={64} defaultValue={v("slug")} hint="Leave blank to generate" />
        <Field label="Coffeeshop name" name="coffeeshop_name" maxLength={120} defaultValue={v("coffeeshop_name")} />
        <Field label="Phone" name="phone" maxLength={30} defaultValue={v("phone")} />
        <Field label="Street address" name="address_line" maxLength={200} defaultValue={v("address_line")} className="sm:col-span-2" />
        <Field label="Unit no." name="unit_no" maxLength={30} defaultValue={v("unit_no")} />
        <Field label="Postal code" name="postal_code" maxLength={6} pattern="\d{6}" defaultValue={v("postal_code")} />
        <Field label="Latitude" name="latitude" inputMode="decimal" defaultValue={v("latitude")} hint="For the map pin, e.g. 1.3570" />
        <Field label="Longitude" name="longitude" inputMode="decimal" defaultValue={v("longitude")} hint="e.g. 103.9550" />
        <Field label="Google Maps link" name="google_maps_url" type="url" maxLength={500} defaultValue={v("google_maps_url")} className="sm:col-span-2" />
        <Field label="Google Business Profile link" name="google_business_url" type="url" maxLength={500} defaultValue={v("google_business_url")} />
        <Field label="Google Place ID" name="google_place_id" maxLength={200} defaultValue={v("google_place_id")} />
        <Field label="Map embed link (optional)" name="map_embed_url" type="url" maxLength={2000} defaultValue={v("map_embed_url")} className="sm:col-span-2"
          placeholder="https://www.google.com/maps/embed?pb=…"
          hint="Shows a map without a Google API key. In Google Maps: find the stall → Share → Embed a map → Copy HTML, then paste only the link inside src=&quot;…&quot;." />
      </div>
      <fieldset className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Notices &amp; closures</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextArea label="Notice on the website (optional)" name="public_notice" maxLength={300} rows={2} defaultValue={v("public_notice")} className="sm:col-span-2"
            placeholder="e.g. Closed for renovation from 3 to 9 March" />
          <Checkbox label="Temporarily closed" name="temporarily_closed" defaultChecked={Boolean(outlet?.temporarily_closed)} hint="Shows “Temporarily closed” instead of open/closed" />
          <Field label="Closed until (optional)" name="closed_until" type="date" defaultValue={v("closed_until")} hint="After this date the outlet shows as open again automatically" />
        </div>
      </fieldset>
      <fieldset className="rounded-2xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Opening hours</legend>
        <p className="mb-3 text-xs text-muted">If a closing time is earlier than the opening time (e.g. 10:00 → 00:30), it means the stall closes after midnight. Public holidays and one-off changes go under “Changed hours” below.</p>
        <div className="space-y-2">
          {DAY_NAMES.map((d, i) => {
            const h = hours.find((x) => x.day === i);
            return (
              <div key={d} className="grid grid-cols-[6rem_1fr_1fr_auto] items-center gap-2 text-sm">
                <span className="font-semibold">{d}</span>
                <input aria-label={`${d} opens`} type="time" name={`open_${i}`} defaultValue={h?.open ?? ""} className="rounded-lg border border-line px-2 py-1.5" />
                <input aria-label={`${d} closes`} type="time" name={`close_${i}`} defaultValue={h?.close ?? ""} className="rounded-lg border border-line px-2 py-1.5" />
                <label className="flex items-center gap-1"><input type="checkbox" name={`closed_${i}`} defaultChecked={h ? h.closed : true} className="accent-leaf" /> Closed</label>
              </div>
            );
          })}
        </div>
        <Field label="Hours note" name="hours_note" maxLength={200} defaultValue={v("hours_note")} className="mt-3" placeholder="e.g. Closed on alternate Tuesdays" />
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Status" name="status" defaultValue={v("status") || "pending_verification"} options={[
          { value: "pending_verification", label: "Pending verification (hidden)" }, { value: "active", label: "Active (shown on website)" },
          { value: "inactive", label: "Inactive (hidden)" }, { value: "archived", label: "Archived" },
        ]} />
        <Field label="Display order" name="display_order" type="number" min={0} max={999} defaultValue={v("display_order") || "0"} />
        <TextArea label="Internal notes" name="internal_notes" maxLength={1000} rows={2} defaultValue={v("internal_notes")} className="sm:col-span-2" />
        <Checkbox label="The owner has confirmed these details" name="owner_confirmed" hint="Required to make an outlet public" className="sm:col-span-2" />
      </div>
    </ActionForm>
  );
}
