import { PageHeader, Panel } from "@/components/admin/Page";
import { ActionForm } from "@/components/ui/ActionForm";
import { Badge } from "@/components/ui/Badge";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import { requirePage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { saveSettingAction } from "./actions";

export const metadata = { title: "Settings" };

type Kind = "text" | "bool" | "number" | "select";
const GROUPS: { title: string; items: { key: string; label: string; kind: Kind; hint?: string; options?: { value: string; label: string }[] }[] }[] = [
  { title: "Public contact details", items: [
    { key: "contact.email", label: "Public email", kind: "text", hint: "Shown on the website as soon as you save it, also as the contact for questions about personal data. Singapore's PDPA asks every business to publish one." },
    { key: "contact.phone", label: "Public phone", kind: "text" },
    { key: "social.instagram", label: "Instagram URL", kind: "text" },
    { key: "social.facebook", label: "Facebook URL", kind: "text" },
  ] },
  { title: "GrabFood", items: [
    { key: "ordering.grabfood_url", label: "GrabFood link", kind: "text", hint: "From the Grab app: open the store → Share. Must be a grab.com link. Empty hides the GrabFood button." },
    { key: "ordering.grabfood_listing", label: "Which outlet is on GrabFood", kind: "text", hint: "As named on GrabFood, e.g. Tampines Street 43" },
  ] },
  { title: "Outlets", items: [
    { key: "outlets.hours_disclaimer", label: "Note under opening hours", kind: "text", hint: "Shown on the website under every outlet's hours" },
  ] },
  { title: "Business", items: [
    { key: "business.entity_type", label: "Entity type (internal)", kind: "text", hint: "Verify against the latest ACRA business profile" },
  ] },
  { title: "Finance", items: [
    { key: "finance.gst_registered", label: "Business is GST-registered", kind: "bool", hint: "Only tick if registered with IRAS" },
    { key: "finance.cogs_method", label: "How to calculate cost of goods sold", kind: "select", options: [
      { value: "item_cost", label: "From item costs (recommended)" }, { value: "purchases", label: "From purchases in the period" }] },
  ] },
  { title: "Security & data", items: [
    { key: "security.require_admin_mfa", label: "Require two-factor authentication for admins", kind: "bool" },
    { key: "uploads.max_mb", label: "Maximum upload size (MB, 1–10)", kind: "number" },
    { key: "documents.retention_days", label: "Keep financial documents for (days)", kind: "number", hint: "Default ~5 years. Confirm with your accountant." },
    { key: "ai.extraction_enabled", label: "Allow Claude to read uploaded receipts", kind: "bool" },
    { key: "analytics.enabled", label: "Collect anonymous website analytics (visitors who consent only)", kind: "bool" },
  ] },
];

export default async function SettingsPage() {
  await requirePage("settings.manage");
  const rows = await db()`select s.*, u.full_name from app.site_settings s left join app.users u on u.id = s.updated_by`;
  const by = new Map(rows.map((r) => [r.key as string, r]));
  return (
    <>
      <PageHeader title="Settings" description="Business facts like the UEN and registration date are fixed in the database and changed only by a developer, so they can't be altered by accident." />
      <div className="grid gap-6 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <Panel key={g.title} title={g.title}>
            <div className="space-y-5">
              {g.items.map((it) => {
                const r = by.get(it.key);
                const v = r?.value;
                return (
                  <ActionForm key={it.key} action={saveSettingAction} submitLabel="Save" className="rounded-xl border border-line/70 p-3">
                    <input type="hidden" name="key" value={it.key} /><input type="hidden" name="kind" value={it.kind} />
                    {it.kind === "bool" ? <Checkbox label={it.label} name="value" defaultChecked={v === true} hint={it.hint} />
                      : it.kind === "select" ? <Select label={it.label} name="value" options={it.options!} defaultValue={String(v ?? "")} />
                      : it.kind !== "number" && typeof v === "string" && (v.length > 60 || /^https?:\/\//.test(v))
                        // Long wording (e.g. a notice) gets room to wrap instead of being cut off in a one-line box.
                        ? <TextArea label={it.label} name="value" rows={v.length > 60 ? 3 : 2} defaultValue={v} hint={it.hint} />
                        : <Field label={it.label} name="value" type={it.kind === "number" ? "number" : "text"} defaultValue={v === null || v === undefined ? "" : String(v)} hint={it.hint} />}
                    {it.key.startsWith("contact.") || it.key.startsWith("social.") ? <Checkbox label="Owner has verified this" name="is_verified" defaultChecked={Boolean(r?.is_verified)} /> : <input type="hidden" name="is_verified" value={r?.is_verified ? "on" : ""} />}
                    {r && <p className="text-xs text-muted">{r.is_verified ? <Badge tone="green">verified</Badge> : <Badge tone="yellow">unverified</Badge>} Updated {fmtDateTime(r.updated_at as Date)}{r.full_name ? ` by ${r.full_name}` : ""}</p>}
                  </ActionForm>
                );
              })}
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
