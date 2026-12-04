import { useEffect, useState } from "react";

const actions = [
  ["sync", "Синхронизировать"],
  ["conflicts", "Разобрать изменения"],
  ["diagnose", "Проверить доступ"],
  ["login", "Войти"],
  ["logout", "Выйти"],
] as const;

export function CloudActions() {
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    const read = (window as Window & { workSpaceCloudSnapshot?: () => { conflict?: boolean } }).workSpaceCloudSnapshot;
    setConflict(!!read?.().conflict);
  }, []);
  const run = (action: string) => {
    (window as Window & { workSpaceCloudAction?: (action: string) => void }).workSpaceCloudAction?.(action);
  };
  return (
    <div className="row">
      {actions.map(([action, label]) => (
        <button key={action} className={action === "sync" ? "b" : "g"} type="button" hidden={action === "conflicts" && !conflict} onClick={() => run(action)}>{label}</button>
      ))}
    </div>
  );
}
