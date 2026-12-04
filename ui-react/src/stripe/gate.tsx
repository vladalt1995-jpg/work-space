import type { ReactNode } from "react";
import { DesignSystemSwitcher } from "./components/DesignSystemSwitcher";
import { Tabs } from "./components/Tabs";
import { DesignGate, DesignSystemProvider, useDesignSystem } from "./theme/DesignSystemProvider";
import type { ColorScheme } from "./theme/types";

export function Island({ classic, stripe }: { classic: ReactNode; stripe: ReactNode }) {
  return (
    <DesignSystemProvider>
      <div className="ws-ds">
        <DesignGate classic={classic} stripe={stripe} />
      </div>
    </DesignSystemProvider>
  );
}

function SchemeSwitch() {
  const { scheme, setScheme } = useDesignSystem();
  return (
    <div className="ws-scheme">
      <Tabs<ColorScheme>
        label="Тема"
        value={scheme}
        onChange={setScheme}
        tabs={[
          { id: "light", label: "Светлая" },
          { id: "dark", label: "Тёмная" },
        ]}
      />
    </div>
  );
}

export function DesignSettings() {
  return (
    <DesignSystemProvider>
      <div className="ws-ds">
        <DesignSystemSwitcher />
        <SchemeSwitch />
      </div>
    </DesignSystemProvider>
  );
}
