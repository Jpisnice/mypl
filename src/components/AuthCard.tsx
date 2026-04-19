import * as React from "react";

export function AuthCard({
  eyebrow,
  title,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md">
      <div className="match-grain hero-field relative overflow-hidden rounded-3xl border border-slate-800/80 px-6 py-8 sm:px-8 sm:py-10">
        <div className="text-center">
          {eyebrow && (
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
              {eyebrow}
            </p>
          )}
          <h1 className="mt-1 font-display text-3xl uppercase tracking-[0.04em] text-white sm:text-4xl">
            {title}
          </h1>
        </div>
        <div className="mt-8">{children}</div>
        {footer && (
          <p className="mt-6 text-center text-sm text-slate-400">{footer}</p>
        )}
      </div>
    </div>
  );
}

export function AuthField({
  label,
  type,
  value,
  onChange,
  required = false,
  minLength,
  autoComplete,
  hint,
}: {
  label: string;
  type: React.HTMLInputTypeAttribute;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-300">
        {label}
      </span>
      <input
        type={type}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}
