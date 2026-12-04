import type { HTMLAttributes, ReactNode } from "react";

export type CardProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  action?: ReactNode;
  padded?: boolean;
  children: ReactNode;
};

export function Card({ title, action, padded = true, children, className, ...props }: CardProps) {
  const classes = ["ws-card", padded ? "ws-card-pad" : "", className].filter(Boolean).join(" ");
  return (
    <section className={classes} {...props}>
      {title ? (
        <div className="ws-card-header">
          <h2 className="ws-card-title">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
