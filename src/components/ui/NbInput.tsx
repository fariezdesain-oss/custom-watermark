import React from "react";

export interface NbFieldProps {
  id: string;
  label: string;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function NbField({
  id,
  label,
  error,
  hint,
  children,
  className = "",
}: NbFieldProps) {
  return (
    <div className={["nb-field", className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className="nb-label">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="m-0 text-xs text-[var(--vk-color-muted)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="m-0 text-xs font-semibold text-[var(--vk-color-danger)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export type NbInputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const NbInput = React.forwardRef<HTMLInputElement, NbInputProps>(
  function NbInput({ className = "", ...props }, ref) {
    return (
      <input
        ref={ref}
        className={["nb-input", className].filter(Boolean).join(" ")}
        {...props}
      />
    );
  }
);

export type NbSelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const NbSelect = React.forwardRef<HTMLSelectElement, NbSelectProps>(
  function NbSelect({ className = "", children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={["nb-select", className].filter(Boolean).join(" ")}
        {...props}
      >
        {children}
      </select>
    );
  }
);

export type NbTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const NbTextarea = React.forwardRef<HTMLTextAreaElement, NbTextareaProps>(
  function NbTextarea({ className = "", ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={["nb-textarea", className].filter(Boolean).join(" ")}
        {...props}
      />
    );
  }
);

