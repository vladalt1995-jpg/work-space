import type { ReactNode } from "react";

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="ws-card">
      <h4>{title}</h4>
      {children}
    </section>
  );
}
