"use client";

import type { ReactNode } from "react";

type ConfirmSubmitProps = {
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string>;
  confirmMessage: string;
  className?: string;
  children: ReactNode;
};

// A one-button form for destructive actions. It asks for confirmation with
// the browser's own dialog, which is keyboard and screen-reader accessible.
// Without JavaScript the form still posts (no confirmation), which is acceptable
// because the server still checks ownership.
export function ConfirmSubmit({ action, fields, confirmMessage, className, children }: ConfirmSubmitProps) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
