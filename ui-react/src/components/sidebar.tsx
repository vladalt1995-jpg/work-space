export function Sidebar({ items, current, onSelect }: { items: readonly string[]; current: string; onSelect: (item: string) => void }) {
  return (
    <nav className="ws-side" aria-label="Пример разделов">
      {items.map((item) => (
        <button key={item} type="button" className={item === current ? "on" : ""} aria-current={item === current ? "page" : undefined} onClick={() => onSelect(item)}>
          {item}
        </button>
      ))}
    </nav>
  );
}
