import { useEffect, useState } from "react";

type Relay = { note: string; enabled: boolean };

export function ScriptsIsland() {
  const [state, setState] = useState<Relay>({ note: "Режим ещё не включён", enabled: false });
  useEffect(() => {
    const read = () => {
      const snapshot = (window as Window & { workSpaceRelaySnapshot?: () => Relay }).workSpaceRelaySnapshot;
      if (snapshot) setState(snapshot());
    };
    read();
    window.addEventListener("work-space-screen", read);
    return () => window.removeEventListener("work-space-screen", read);
  }, []);
  return (
    <section className="script-relay-settings">
      <h3>Скрипты и файлы на Mac</h3>
      <p className="mu">Текст и фото хранятся локально. Firebase сравнивает версии и временно передаёт недостающее. Пакет удаляется после подтверждённого сохранения обоими клиентами.</p>
      <p role="status">{state.note}</p>
      {state.enabled ? null : <button className="g" type="button" onClick={() => void (window as Window & { workSpaceRelayEnable?: () => Promise<void> }).workSpaceRelayEnable?.()}>Включить локальное хранение и обмен</button>}
    </section>
  );
}
