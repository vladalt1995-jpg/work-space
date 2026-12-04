import type { ButtonHTMLAttributes, ReactNode } from "react";

export type SidebarItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  count?: number;
  children: ReactNode;
};

export function SidebarItem({ active = false, count, children, ...props }: SidebarItemProps) {
  return (
    <button type="button" className="ws-nav" aria-current={active ? "page" : undefined} {...props}>
      <span>{children}</span>
      {count !== undefined ? <small>{count}</small> : null}
    </button>
  );
}
