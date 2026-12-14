import React from "react";

type InputProps = {
  label?: string;
  name: string;
  type?: "text" | "email" | "tel" | "number" | "date" | "file" | "password";
  value?: string;
  placeholder?: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  autoFocus?: boolean;
  maxLength?: number;
  inputMode?: "text" | "numeric" | "tel" | "decimal" | "email" | "search" | "url" | "none";
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /** Shown below the field in red, and switches the border to red. Pass only after the field has been touched/submitted. */
  error?: string;
  hint?: string;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "name" | "type" | "value" | "onChange" | "className" | "inputMode"
>;

export default function Input({
  label,
  name,
  type = "text",
  value,
  placeholder = "",
  onChange,
  className = "",
  autoFocus = false,
  maxLength,
  inputMode,
  onKeyDown,
  error,
  hint,
  ...rest
}: InputProps) {
  const errorId = error ? `${name}-error` : undefined;
  const hintId = !error && hint ? `${name}-hint` : undefined;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={name}
          className="block text-xs font-semibold text-slate-700 pl-1 mb-1.5"
        >
          {label}
        </label>
      )}
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={onChange}
        onKeyDown={onKeyDown}
        maxLength={maxLength}
        inputMode={inputMode}
        aria-invalid={!!error}
        aria-describedby={errorId || hintId}
        className={`w-full border rounded-2xl px-4 py-3.5 text-slate-900 bg-white shadow-sm focus:outline-none focus:ring-2 transition-all placeholder-slate-400 font-medium ${
          error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 hover:border-slate-400 focus:border-emerald-600 focus:ring-emerald-100"
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-red-600 mt-1.5 pl-1">{error}</p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-500 mt-1.5 pl-1">{hint}</p>
      ) : null}
    </div>
  );
}
