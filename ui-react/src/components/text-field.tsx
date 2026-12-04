export function TextField({ label }: { label: string }) {
  return (
    <label className="ws-field">
      {label}
      <input type="search" placeholder="Ничего не ищет в базе" />
    </label>
  );
}
