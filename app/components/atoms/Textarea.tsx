import React from "react";

interface TextareaProps {
    label?: string;
    name: string;
    value: string;
    onChange: React.ChangeEventHandler<HTMLTextAreaElement>;
    onBlur?: React.FocusEventHandler<HTMLTextAreaElement>;
    placeholder?: string;
    className?: string;
    rows?: number;
    error?: string;
    hint?: string;
}

const Textarea: React.FC<TextareaProps> = ({ label, name, value, onChange, onBlur, placeholder, className, rows = 4, error, hint }) => {
    const errorId = error ? `${name}-error` : undefined;
    const hintId = !error && hint ? `${name}-hint` : undefined;

    return (
        <div className="w-full">
            {label && (
                <label htmlFor={name} className="block text-xs font-semibold text-slate-700 pl-1 mb-1.5">
                    {label}
                </label>
            )}
            <textarea
                id={name}
                name={name}
                value={value}
                onChange={onChange}
                onBlur={onBlur}
                placeholder={placeholder}
                rows={rows}
                aria-invalid={!!error}
                aria-describedby={errorId || hintId}
                className={`w-full border rounded-2xl px-4 py-3.5 text-slate-900 bg-white shadow-sm focus:outline-none focus:ring-2 transition-all placeholder-slate-400 font-medium resize-none ${
                    error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 hover:border-slate-400 focus:border-emerald-600 focus:ring-emerald-100"
                } ${className || ""}`}
            />
            {error ? (
                <p id={errorId} role="alert" className="text-xs text-red-600 mt-1.5 pl-1">{error}</p>
            ) : hint ? (
                <p id={hintId} className="text-xs text-slate-500 mt-1.5 pl-1">{hint}</p>
            ) : null}
        </div>
    );
};

export default Textarea;
