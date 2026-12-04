import { useEffect, useState } from "react";
import { platform, type PlatformAction } from "../bridge/platform";

export const INSTALL_CONFIRM = "Установить проверенную версию и перезапустить Work Space? Локальные изменения будут сохранены; копия базы создастся перед установкой.";

export type UpdateState = {
  current?: string;
  busy?: boolean;
  message?: string;
  percent?: number;
  ready?: boolean;
  available?: string;
  notes?: string;
};

const actions = {
  check: "updateCheck",
  download: "updateDownload",
  install: "updateInstall",
  cancel: "updateCancel",
  file: "updateFile",
} as const satisfies Record<string, PlatformAction>;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function UpdatePanel() {
  const [state, setState] = useState<UpdateState | null>(null);

  async function refresh(): Promise<void> {
    try {
      setState(await platform<UpdateState>("updateStatus"));
    } catch (error) {
      setState((prev) => ({ ...prev, message: errorText(error) }));
    }
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1200);
    const onAbort = () => void refresh();
    window.addEventListener("work-space-update", onAbort);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("work-space-update", onAbort);
    };
  }, []);

  async function run(name: keyof typeof actions): Promise<void> {
    if (name === "install" && !window.confirm(INSTALL_CONFIRM)) return;
    if (name === "check" || name === "file") setState((prev) => ({ ...prev, message: "Проверяем…" }));
    if (name === "download") setState((prev) => ({ ...prev, message: "Загружаем обновление…" }));
    try {
      const next = await platform<UpdateState>(actions[name]);
      if (next) setState(next);
    } catch (error) {
      const message = errorText(error);
      setState((prev) => ({ ...prev, message }));
      window.alert(message);
      await refresh();
    }
  }

  const busy = !!state?.busy;
  return (
    <section className="card settings-card settings-wide">
      <div className="settings-section-head">
        <span className="settings-symbol">↓</span>
        <div>
          <h2>Обновления приложения</h2>
          <p className="mu" id="update-current">{state?.current ? `Установлена версия ${state.current}` : "Work Space"}</p>
        </div>
      </div>
      <p id="update-status" role="status">{state?.message ?? "Проверяем состояние…"}</p>
      <progress id="update-progress" max={100} value={state?.percent || 0} hidden={!busy} />
      <p id="update-notes" className="mu" hidden={!state?.notes}>{state?.notes}</p>
      <div className="row">
        <button className={state?.ready ? "g" : "b"} type="button" data-update="check" disabled={busy} onClick={() => void run("check")}>Проверить обновления</button>
        <button className="g" type="button" hidden={!state?.available} disabled={busy} onClick={() => void run("download")}>Загрузить обновление</button>
        <button className={state?.ready ? "b" : "g"} type="button" hidden={!state?.ready} disabled={busy} onClick={() => void run("install")}>Установить и перезапустить</button>
        <button className="g" type="button" hidden={!busy} disabled={!busy} onClick={() => void run("cancel")}>Отменить загрузку</button>
        <button className="g" type="button" disabled={busy} onClick={() => void run("file")}>Установить из ZIP</button>
      </div>
      <p className="mu">Обновляется только приложение. База, входы и настройки сохраняются. Перед установкой проверяются подпись и совместимость и создаётся копия базы. Если обновление нельзя установить, прежняя версия остаётся на месте.</p>
    </section>
  );
}
