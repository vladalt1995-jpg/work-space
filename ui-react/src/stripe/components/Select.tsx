import type { SelectHTMLAttributes } from "react";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: SelectOption[];
};

export function Select({ label, id, options, ...props }: SelectProps) {
  const selectId = id ?? props.name;
  return (
    <label className="ws-field" htmlFor={selectId}>
      <span className="ws-label">{label}</span>
      <select id={selectId} className="ws-select" {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
