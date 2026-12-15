import { cx, input, label as labelCls } from "./styles";

type Common = { label: string; name: string; hint?: string; required?: boolean; className?: string };

export function Field({ label, name, hint, required, className, ...rest }: Common & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label} {required && <span className="text-danger" aria-hidden>*</span>}
      </label>
      <input id={id} name={name} required={required} aria-describedby={hint ? `${id}-hint` : undefined} className={input} {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, name, hint, required, className, ...rest }: Common & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label} {required && <span className="text-danger" aria-hidden>*</span>}
      </label>
      <textarea id={id} name={name} required={required} rows={rest.rows ?? 4} aria-describedby={hint ? `${id}-hint` : undefined} className={cx(input, "min-h-24")} {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Select({
  label, name, hint, required, className, options, placeholder, ...rest
}: Common & React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label} {required && <span className="text-danger" aria-hidden>*</span>}
      </label>
      <select id={id} name={name} required={required} className={input} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Checkbox({ label, name, hint, className, ...rest }: Omit<Common, "required"> & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={cx("flex items-start gap-3", className)}>
      <input id={id} name={name} type="checkbox" className="mt-1 size-4 shrink-0 accent-leaf" {...rest} />
      <label htmlFor={id} className="text-sm">
        <span className="font-semibold text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
    </div>
  );
}
