import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  SETTINGS_EVENT,
  isDesignId,
  isScheme,
  type ColorScheme,
  type DesignSystemId,
  type SettingsDetail,
} from "./types";
import {
  readDesignFromBridge,
  readDesignSync,
  readSchemeFromBridge,
  readSchemeSync,
  writeDesign,
  writeScheme,
} from "./storage";

type DesignSystemContextValue = {
  design: DesignSystemId;
  setDesign: (id: DesignSystemId) => void;
  scheme: ColorScheme;
  setScheme: (scheme: ColorScheme) => void;
};

const DesignSystemContext = createContext<DesignSystemContextValue | null>(null);

function applyAttributes(design: DesignSystemId, scheme: ColorScheme) {
  const root = document.documentElement;
  root.dataset.design = design;
  root.dataset.scheme = scheme;
}

function publish(detail: SettingsDetail) {
  window.dispatchEvent(new CustomEvent<SettingsDetail>(SETTINGS_EVENT, { detail }));
}

export function DesignSystemProvider({ children }: { children: ReactNode }) {
  const [design, setDesignState] = useState<DesignSystemId>(readDesignSync);
  const [scheme, setSchemeState] = useState<ColorScheme>(readSchemeSync);

  useEffect(() => {
    applyAttributes(design, scheme);
  }, [design, scheme]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [bridgedDesign, bridgedScheme] = await Promise.all([
        readDesignFromBridge(),
        readSchemeFromBridge(),
      ]);
      if (cancelled) return;
      if (bridgedDesign) setDesignState(bridgedDesign);
      if (bridgedScheme) setSchemeState(bridgedScheme);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onSettings = (event: Event) => {
      const detail = (event as CustomEvent<SettingsDetail>).detail;
      if (!detail) return;
      if (isDesignId(detail.design)) setDesignState(detail.design);
      if (isScheme(detail.scheme)) setSchemeState(detail.scheme);
    };
    window.addEventListener(SETTINGS_EVENT, onSettings);
    return () => window.removeEventListener(SETTINGS_EVENT, onSettings);
  }, []);

  const setDesign = useCallback((id: DesignSystemId) => {
    writeDesign(id);
    setDesignState(id);
    publish({ design: id });
  }, []);

  const setScheme = useCallback((next: ColorScheme) => {
    writeScheme(next);
    setSchemeState(next);
    publish({ scheme: next });
  }, []);

  const value = useMemo(
    () => ({ design, setDesign, scheme, setScheme }),
    [design, scheme, setDesign, setScheme],
  );

  return <DesignSystemContext.Provider value={value}>{children}</DesignSystemContext.Provider>;
}

export function useDesignSystem(): DesignSystemContextValue {
  const value = useContext(DesignSystemContext);
  if (!value) {
    throw new Error("useDesignSystem должен вызываться внутри DesignSystemProvider");
  }
  return value;
}

export function DesignGate({
  stripe,
  classic,
}: {
  stripe: ReactNode;
  classic: ReactNode;
}) {
  const { design } = useDesignSystem();
  return design === "stripe" ? stripe : classic;
}
