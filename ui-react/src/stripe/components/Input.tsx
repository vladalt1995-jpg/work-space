import type { InputHTMLAttributes } from "react";

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export function Input({ label, id, ...props }: InputProps) {
  const inputId = id ?? props.name;
  return (
    <label className="ws-field" htmlFor={inputId}>
      <span className="ws-label">{label}</span>
      <input id={inputId} className="ws-input" {...props} />
    </label>
  );
}
