"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";

type FieldProps = {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
  children?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>;

export const inputStyles =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none aria-[invalid=true]:border-danger";

export function TextField({ label, name, errors, hint, ...props }: FieldProps) {
  const id = props.id ?? name;
  const describedBy = errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy}
        className={inputStyles}
        {...props}
      />
      <FieldMessage id={id} errors={errors} hint={hint} />
    </div>
  );
}

export function PasswordField({ label, name, errors, hint, ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const id = props.id ?? name;
  const describedBy = errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputStyles} pr-16`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
          aria-controls={id}
          aria-pressed={visible}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      <FieldMessage id={id} errors={errors} hint={hint} />
    </div>
  );
}

export function FieldMessage({ id, errors, hint }: { id: string; errors?: string[]; hint?: string }) {
  if (errors?.length) {
    return (
      <p id={`${id}-error`} className="text-xs text-danger">
        {errors.join(" ")}
      </p>
    );
  }
  if (hint) {
    return (
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    );
  }
  return null;
}

export function FormAlert({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  const styles =
    tone === "error" ? "border-danger/30 bg-danger-soft text-danger" : "border-success/30 bg-success-soft text-success";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${styles}`}>
      {children}
    </div>
  );
}

type SelectFieldProps = {
  label: string;
  name: string;
  /** Defaults to `name`. Set it when two forms on one page share field names. */
  id?: string;
  defaultValue: string;
  options: ReadonlyArray<readonly [string, string]>;
  errors?: string[];
  hint?: string;
  onValueChange?: (value: string) => void;
};

export function SelectField({ label, name, id = name, defaultValue, options, errors, hint, onValueChange }: SelectFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        onChange={onValueChange ? (e) => onValueChange(e.target.value) : undefined}
        className={inputStyles}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </select>
      <FieldMessage id={id} errors={errors} hint={hint} />
    </div>
  );
}

type TextAreaFieldProps = {
  label: string;
  name: string;
  id?: string;
  defaultValue: string;
  rows?: number;
  maxLength?: number;
  errors?: string[];
  hint?: string;
};

export function TextAreaField({ label, name, id = name, defaultValue, rows = 3, maxLength, errors, hint }: TextAreaFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        maxLength={maxLength}
        defaultValue={defaultValue}
        className={inputStyles}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
      <FieldMessage id={id} errors={errors} hint={hint} />
    </div>
  );
}
