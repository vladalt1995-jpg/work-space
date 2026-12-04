export function Tabs({ items, current, onSelect, label }: { items: readonly string[]; current: string; onSelect: (item: string) => void; label: string }) {
  return (
    <div className="ws-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button key={item} type="button" role="tab" aria-selected={item === current} className={item === current ? "on" : ""} onClick={() => onSelect(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}
