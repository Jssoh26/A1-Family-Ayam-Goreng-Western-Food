"use client";
import { useEffect, useId, useRef, useState } from "react";
import { cx, input, label as labelCls } from "@/components/ui/styles";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 4 * 1048576;
const SMALL = 600; // px wide: below this a photo looks soft on large screens

/**
 * File input for photos with an instant preview and the same checks the server
 * makes (type and size), so mistakes show before anything is uploaded. The
 * server still validates every upload; this only saves a wasted round trip.
 */
export function PhotoFileInput({ name = "image", label = "Photo", id: idProp }: { name?: string; label?: string; id?: string }) {
  const auto = useId();
  const id = idProp ?? `photo-${auto}`;
  const ref = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; w: number; h: number; size: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const onChange = () => {
    const el = ref.current!;
    const file = el.files?.[0];
    setPreview(null);
    setError(null);
    el.setCustomValidity("");
    if (!file) return;
    const problem = !TYPES.includes(file.type) ? "Choose a JPG, PNG or WebP image." : file.size > MAX ? `That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 4 MB.` : null;
    if (problem) { setError(problem); el.setCustomValidity(problem); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setPreview({ url, w: img.naturalWidth, h: img.naturalHeight, size: file.size });
    img.onerror = () => { URL.revokeObjectURL(url); const m = "This file couldn't be read as an image."; setError(m); el.setCustomValidity(m); };
    img.src = url;
  };

  const clear = () => { const el = ref.current!; el.value = ""; onChange(); el.focus(); };

  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label} <span className="text-danger" aria-hidden>*</span></label>
      <input ref={ref} id={id} name={name} type="file" accept={TYPES.join(",")} required onChange={onChange}
        aria-describedby={`${id}-hint`} aria-invalid={error ? true : undefined} className={cx(input, "file:mr-3 file:rounded-full file:border-0 file:bg-cream-deep file:px-3 file:py-1 file:font-semibold")} />
      <p id={`${id}-hint`} className="mt-1 text-xs text-muted">JPG, PNG or WebP, up to 4 MB. Landscape photos at least 1200 px wide look best.</p>
      {error && <p role="alert" className="mt-2 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{error}</p>}
      {preview && (
        <div className="mt-3 flex items-start gap-3 rounded-xl border border-line bg-cream/50 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimise */}
          <img src={preview.url} alt="Preview of the chosen photo" className="h-24 w-32 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 text-xs">
            <p className="font-semibold text-ink">Preview</p>
            <p className="text-muted">{preview.w} × {preview.h} px · {(preview.size / 1024).toFixed(0)} KB</p>
            {preview.w < SMALL && <p className="mt-1 text-warning">This photo is small and may look blurry on large screens.</p>}
            <button type="button" onClick={clear} className="mt-1 font-semibold text-danger hover:underline">Choose a different file</button>
          </div>
        </div>
      )}
    </div>
  );
}
