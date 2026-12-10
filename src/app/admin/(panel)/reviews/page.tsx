import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { outletOptions } from "@/lib/admin-query";
import { db } from "@/lib/db";
import { sgDateString } from "@/lib/periods";
import { saveReviewAction } from "./actions";

export const metadata = { title: "Reviews" };
const SOURCES = [{ value: "google", label: "Google" }, { value: "facebook", label: "Facebook" }, { value: "instagram", label: "Instagram" }, { value: "direct_testimonial", label: "Direct testimonial (customer gave permission)" }];

export default async function ReviewsPage() {
  await requirePage("reviews.manage");
  const [rows, outlets] = await Promise.all([db()`select * from app.reviews order by created_at desc`, outletOptions()]);
  const outletOpts = outlets.map((o) => ({ value: o.id, label: o.name }));
  return (
    <>
      <PageHeader title="Reviews" description="Add only genuine reviews: copy them exactly from the original source and include the link so anyone can verify them. Never write or edit reviews yourself. Reviews must be marked verified before they can be published." />
      <div className="space-y-4">
        {[null, ...rows].map((r) => (
          <Panel key={(r?.id as string) ?? "new"}>
            <details open={!r}>
              <summary className="cursor-pointer text-sm font-semibold">
                {r ? <>{SOURCES.find((x) => x.value === r.source)?.label.split(" ")[0]} · {r.rating ? `${"★".repeat(r.rating as number)} ` : ""}“{String(r.content).slice(0, 80)}…” {r.is_published ? <Badge tone="green">published</Badge> : <Badge>hidden</Badge>} {r.is_verified ? <Badge tone="blue">verified</Badge> : <Badge tone="yellow">unverified</Badge>}</> : "+ Add a review"}
              </summary>
              <ActionForm action={saveReviewAction} submitLabel="Save review" className="mt-4" resetOnSuccess={!r}>
                {r && <input type="hidden" name="id" value={r.id as string} />}
                <div className="grid gap-3 sm:grid-cols-3">
                  <Select label="Source" name="source" options={SOURCES} defaultValue={(r?.source as string) ?? "google"} />
                  <Select label="Outlet" name="outlet_id" options={outletOpts} placeholder="General / not specific" defaultValue={(r?.outlet_id as string) ?? ""} />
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
                  {r && <Checkbox label="Delete this review" name="delete" />}
                </div>
              </ActionForm>
            </details>
          </Panel>
        ))}
      </div>
    </>
  );
}
