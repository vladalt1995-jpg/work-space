import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Pressable } from "../motion/primitives";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  children: ReactNode;
};

export function Button({ variant = "secondary", className, type = "button", children, ...props }: ButtonProps) {
  const classes = ["ws-btn", `ws-btn-${variant}`, className].filter(Boolean).join(" ");
  return (
    <Pressable type={type} className={classes} {...props}>
      {children}
    </Pressable>
  );
}
