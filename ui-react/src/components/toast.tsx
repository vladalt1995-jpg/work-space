export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="ws-toast" role="status">{text}</p>;
}
