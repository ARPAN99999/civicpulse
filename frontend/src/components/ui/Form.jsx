import { forwardRef, useId } from 'react';

export function Field({ label, htmlFor, error, hint, required, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label-text">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

export const Input = forwardRef(function Input(
  { label, error, hint, required, className = '', wrapperClassName = '', id, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  const input = (
    <input
      ref={ref}
      id={inputId}
      required={required}
      aria-invalid={error ? 'true' : undefined}
      className={`input-base ${error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/30' : ''} ${className}`}
      {...props}
    />
  );
  if (!label && !error && !hint) return input;
  return (
    <Field
      label={label}
      htmlFor={inputId}
      error={error}
      hint={hint}
      required={required}
      className={wrapperClassName}
    >
      {input}
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, error, hint, required, className = '', wrapperClassName = '', id, rows = 4, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <Field
      label={label}
      htmlFor={inputId}
      error={error}
      hint={hint}
      required={required}
      className={wrapperClassName}
    >
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        className={`input-base resize-y ${error ? 'border-rose-400' : ''} ${className}`}
        {...props}
      />
    </Field>
  );
});

export const Select = forwardRef(function Select(
  { label, error, hint, required, className = '', wrapperClassName = '', id, children, ...props },
  ref,
) {
  const autoId = useId();
  const inputId = id || autoId;
  const select = (
    <select
      ref={ref}
      id={inputId}
      required={required}
      aria-invalid={error ? 'true' : undefined}
      className={`input-base appearance-none bg-[length:16px_16px] bg-[right_0.65rem_center] bg-no-repeat pr-9 ${error ? 'border-rose-400' : ''} ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2364748b' stroke-width='2'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...props}
    >
      {children}
    </select>
  );
  if (!label && !error && !hint) return select;
  return (
    <Field
      label={label}
      htmlFor={inputId}
      error={error}
      hint={hint}
      required={required}
      className={wrapperClassName}
    >
      {select}
    </Field>
  );
});

export function Checkbox({ label, description, className = '', id, ...props }) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <label htmlFor={inputId} className={`flex cursor-pointer items-start gap-2.5 ${className}`}>
      <input
        id={inputId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500"
        {...props}
      />
      <span className="text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}
