export function Table({ rows }: { rows: { name: string; state: string }[] }) {
  return (
    <div className="ws-table-wrap">
      <table className="ws-table">
        <thead>
          <tr><th>Пример</th><th>Состояние</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}><td>{row.name}</td><td>{row.state}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
