import Image from "next/image";
import { ActionForm } from "@/components/ui/ActionForm";
import { Checkbox, Field, Select, TextArea } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/action-result";
import { mediaSrc } from "@/lib/press-date";

type Action = (p: ActionResult | null, fd: FormData) => Promise<ActionResult>;
type Row = Record<string, unknown>;
const v = (r: Row | undefined, k: string) => ((r?.[k] ?? "") as string);
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

function Legend({ children }: { children: React.ReactNode }) {
  return <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{children}</legend>;
}

/** Create/edit a dated Our Journey entry, with one optional real photograph. */
export function JourneyForm({ action, row }: { action: Action; row?: Row }) {
  const img = v(row, "image_path");
  return (
    <ActionForm action={action} submitLabel={row ? "Save changes" : "Add entry"}
      confirm={row ? { title: "Save changes to this journey entry?", description: row.is_published ? "It is on the website, so the change shows straight away." : undefined, confirmLabel: "Save" } : undefined}>
      {row && <input type="hidden" name="id" value={v(row, "id")} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Year" name="year" type="number" min={1900} max={2200} required defaultValue={row ? String(row.year) : ""} />
        <Field label="Date label" name="date_label" maxLength={40} defaultValue={v(row, "date_label")} hint="Shown instead of the year, e.g. “10 October 2000” or “Today”" />
        <Field label="Order within the year" name="display_order" type="number" min={0} max={999} defaultValue={String(row?.display_order ?? 0)} />
        <Field label="Title" name="title" required maxLength={140} defaultValue={v(row, "title")} className="sm:col-span-3" />
        <TextArea label="Text" name="body" required maxLength={2000} rows={3} defaultValue={v(row, "body")} className="sm:col-span-3" />
        <Field label="Source name" name="source_label" maxLength={120} defaultValue={v(row, "source_label")} hint="Where this fact comes from" />
        <Field label="Source link" name="source_url" type="url" maxLength={500} placeholder="https://…" defaultValue={v(row, "source_url")} className="sm:col-span-2" />
      </div>
      <fieldset className="mt-5 rounded-xl border border-line p-4">
        <Legend>Photo (optional)</Legend>
        {img && (
          <div className="mb-4 flex flex-wrap items-start gap-4">
            <Image src={mediaSrc(img)} alt={v(row, "image_alt")} width={240} height={160} className="h-28 w-auto rounded-lg object-cover ring-1 ring-line" unoptimized />
            <Checkbox label="Remove this photo" name="remove_image" />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={img ? "Replace with a new photo" : "Upload a photo"} name="image" type="file" accept={IMAGE_ACCEPT} hint="JPG, PNG or WebP, up to 4 MB" className="sm:col-span-2" />
          <Checkbox name="image_is_real" defaultChecked={Boolean(row?.image_is_real)} className="sm:col-span-2"
            label="This is a real photograph of our stall, food or people"
            hint="Required for any photo. Don't use AI-generated, stock or other people's images." />
          <Field label="Alt text (describe the photo)" name="image_alt" maxLength={200} defaultValue={v(row, "image_alt")} className="sm:col-span-2" />
          <Field label="Caption (optional)" name="image_caption" maxLength={200} defaultValue={v(row, "image_caption")} />
          <Field label="Photo credit (optional)" name="image_credit" maxLength={120} defaultValue={v(row, "image_credit")} />
        </div>
      </fieldset>
      <div className="mt-5 flex flex-wrap gap-6">
        <Checkbox label="Verified fact" name="is_verified" defaultChecked={Boolean(row?.is_verified)} hint="Only verified entries can be published" />
        <Checkbox label="Show on website" name="is_published" defaultChecked={Boolean(row?.is_published)} />
      </div>
    </ActionForm>
  );
}

const MONTH_OPTIONS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
  .map((m, i) => ({ value: String(i + 1), label: m }));

/** Create/edit a "Featured in" article. */
export function PressForm({ action, row }: { action: Action; row?: Row }) {
  const date = row?.published_on ? String(row.published_on instanceof Date ? row.published_on.toISOString() : row.published_on).slice(0, 10) : "";
  const precision = v(row, "date_precision") || "year";
  const [y, m, d] = date ? date.split("-").map((x) => String(Number(x))) : ["", "", ""];
  const logo = v(row, "logo_path"), thumb = v(row, "thumbnail_path");
  return (
    <ActionForm action={action} submitLabel={row ? "Save changes" : "Add feature"}
      confirm={row ? { title: "Save changes to this feature?", description: row.is_published ? "It is on the website, so the change shows straight away." : undefined, confirmLabel: "Save" } : undefined}>
      {row && <input type="hidden" name="id" value={v(row, "id")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Publication" name="publication" required maxLength={120} defaultValue={v(row, "publication")} placeholder="e.g. Tidbits" />
        <Field label="Article link" name="url" type="url" required maxLength={500} defaultValue={v(row, "url")} placeholder="https://…" />
        <Field label="Article title (exactly as published)" name="title" required maxLength={200} defaultValue={v(row, "title")} className="sm:col-span-2" />
        <TextArea label="Short description, in your own words" name="summary" maxLength={600} rows={2} defaultValue={v(row, "summary")} className="sm:col-span-2"
          hint="Don't copy text from the article." />
      </div>
      <fieldset className="mt-5 rounded-xl border border-line p-4">
        <Legend>Publication date</Legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Year" name="year" type="number" min={1990} max={2200} defaultValue={y} />
          <Select label="Month (if known)" name="month" placeholder="—" options={MONTH_OPTIONS} defaultValue={precision === "year" ? "" : m} />
          <Field label="Day (if known)" name="day" type="number" min={1} max={31} defaultValue={precision === "day" ? d : ""} />
          <Checkbox label="I checked this date on the article itself" name="date_verified" defaultChecked={Boolean(row?.date_verified)} className="sm:col-span-3"
            hint="Unverified dates are never shown on the website. Leave the month and day empty if you only know the year." />
        </div>
      </fieldset>
      <fieldset className="mt-5 rounded-xl border border-line p-4">
        <Legend>Publication logo (optional)</Legend>
        {logo && (
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <Image src={mediaSrc(logo)} alt={v(row, "logo_alt")} width={160} height={60} className="h-12 w-auto rounded bg-white object-contain p-1 ring-1 ring-line" unoptimized />
            {logo.startsWith("public/") ? <Checkbox label="Remove logo" name="remove_logo" /> : <Checkbox label="Stop showing this logo" name="remove_logo" />}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={logo ? "Replace logo" : "Upload logo"} name="logo" type="file" accept={IMAGE_ACCEPT} hint="Only the publication's real logo. Without one, its name is shown in type." />
          <Field label="Logo alt text" name="logo_alt" maxLength={120} defaultValue={v(row, "logo_alt")} hint="Usually just the publication's name" />
        </div>
      </fieldset>
      <fieldset className="mt-5 rounded-xl border border-line p-4">
        <Legend>Thumbnail (optional, only with permission)</Legend>
        {thumb && (
          <div className="mb-4 flex flex-wrap items-start gap-4">
            <Image src={mediaSrc(thumb)} alt={v(row, "thumbnail_alt")} width={200} height={130} className="h-24 w-auto rounded-lg object-cover ring-1 ring-line" unoptimized />
            <Checkbox label="Remove thumbnail" name="remove_thumbnail" />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={thumb ? "Replace thumbnail" : "Upload thumbnail"} name="thumbnail" type="file" accept={IMAGE_ACCEPT} className="sm:col-span-2"
            hint="Use your own photo, or an image from the article only if the publisher has said you may." />
          <Field label="Thumbnail alt text" name="thumbnail_alt" maxLength={200} defaultValue={v(row, "thumbnail_alt")} />
          <Field label="Why it may be shown" name="thumbnail_permission" maxLength={300} defaultValue={v(row, "thumbnail_permission")} placeholder="e.g. Our own photo of the stall" />
        </div>
      </fieldset>
      <div className="mt-5 flex flex-wrap items-end gap-6">
        <Field label="Display order" name="display_order" type="number" min={0} max={999} defaultValue={String(row?.display_order ?? 0)} hint="Lower numbers appear first" className="w-40" />
        <Checkbox label="Show on website" name="is_published" defaultChecked={row ? Boolean(row.is_published) : true} />
      </div>
    </ActionForm>
  );
}
