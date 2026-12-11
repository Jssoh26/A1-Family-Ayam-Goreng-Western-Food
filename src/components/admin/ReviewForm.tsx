import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/action-result";
import { sgDateString } from "@/lib/periods";

export const REVIEW_SOURCES = [
  { value: "google", label: "Google" }, { value: "facebook", label: "Facebook" }, { value: "instagram", label: "Instagram" },
  { value: "direct_testimonial", label: "Direct testimonial (customer gave permission)" },
];

type Row = Record<string, unknown>;

/** Add/edit a genuine review. Copy text exactly from the source; never write or reword reviews. */
export function ReviewForm({ action, review: r, outlets }: {
  action: (p: ActionResult | null, fd: FormData) => Promise<ActionResult>; review?: Row; outlets: { value: string; label: string }[];
}) {
  return (
    <ActionForm action={action} submitLabel={r ? "Save changes" : "Add review"}
      confirm={r ? "Save changes to this review? If it is published, the website updates immediately." : undefined}>
      {r && <input type="hidden" name="id" value={r.id as string} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Source" name="source" options={REVIEW_SOURCES} defaultValue={(r?.source as string) ?? "google"} />
        <Select label="Outlet" name="outlet_id" options={outlets} placeholder="General / not specific" defaultValue={(r?.outlet_id as string) ?? ""} />
        <Select label="Rating" name="rating" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))} placeholder="No rating" defaultValue={r?.rating ? String(r.rating) : ""} />
        <TextArea label="Review text (exactly as written)" name="content" required maxLength={4000} rows={4} defaultValue={(r?.content as string) ?? ""} className="sm:col-span-3" />
        <Field label="Reviewer name" name="reviewer_name" maxLength={80} defaultValue={(r?.reviewer_name as string) ?? ""} />
        <Field label="Review date" name="review_date" type="date" defaultValue={r?.review_date ? sgDateString(new Date(r.review_date as string)) : ""} />
        <Field label="Link to original" name="source_url" type="url" maxLength={500} defaultValue={(r?.source_url as string) ?? ""} />
        <Field label="Permission note" name="permission_note" maxLength={300} defaultValue={(r?.permission_note as string) ?? ""} className="sm:col-span-3"
          hint="For testimonials: how and when the customer agreed to be quoted" />
        <Checkbox label="Show reviewer's name" name="show_reviewer_name" defaultChecked={Boolean(r?.show_reviewer_name)} hint="Otherwise shown as “Verified customer”" />
        <Checkbox label="I checked this against the original" name="is_verified" defaultChecked={Boolean(r?.is_verified)} />
        <Checkbox label="Published on website" name="is_published" defaultChecked={Boolean(r?.is_published)} />
      </div>
    </ActionForm>
  );
}
