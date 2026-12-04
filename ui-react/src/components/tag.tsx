export type TagTone = "work" | "miss" | "docs" | "house" | "hired" | "lost" | "ref";

export function Tag({ tone, children }: { tone: TagTone; children: string }) {
  return <span className="ws-tag" data-tone={tone}>{children}</span>;
}
