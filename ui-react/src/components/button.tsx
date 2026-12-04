import type { ButtonHTMLAttributes } from "react";

type ButtonTone = "primary" | "quiet";

export function Button({ tone = "primary", className = "", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone }) {
  return <button {...props} type={type} className={`ws-btn ws-btn-${tone}${className ? ` ${className}` : ""}`} />;
}
