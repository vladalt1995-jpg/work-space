import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { Children, createContext, useContext, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

const ease = [0.2, 0.8, 0.2, 1] as const;
const STAGGER = 0.03;
/** A whole list finishes its cascade within this time, however long the list is. */
const CASCADE = 0.12;

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false; },
  })) as typeof window.matchMedia;
}

/**
 * Where a subtree is mounted. `settled` marks a redraw of a view the user is already
 * looking at (the legacy refresh() replaces the host), so entry motion is not replayed.
 */
export type MotionScope = { host: string; settled: boolean };

const ScopeContext = createContext<MotionScope>({ host: "", settled: false });
export const MotionScopeProvider = ScopeContext.Provider;

/** Last Swap key drawn in each host, so a redraw can tell the same view from a new one. */
const swapViews = new Map<string, string>();

function hostRequestsCalm(): boolean {
  if (typeof document === "undefined") return false;
  // The app's own «Без анимации» switch (Resources/motion.js) covers CSS only; honour it here too.
  if (document.documentElement.dataset.motion === "none") return true;
  const roots = ["ws-today-root", "ws-cands-root", "ws-fot-root", "ws-tasks-root", "ws-staff-root", "ws-sheets-root", "ws-scripts-root", "ws-stats-root", "ws-leads-root", "ws-docs-root"];
  if (roots.some((id) => document.getElementById(id)?.dataset.reduce === "1")) return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useCalmMotion(): boolean {
  const media = useReducedMotion();
  const [forced, setForced] = useState(hostRequestsCalm);
  useEffect(() => { setForced(hostRequestsCalm()); }, []);
  return media === true || forced;
}

/** False when motion is off or when this subtree only redraws what was already on screen. */
export function useEntryMotion(): boolean {
  const calm = useCalmMotion();
  const { settled } = useContext(ScopeContext);
  return !calm && !settled;
}

export function riseStagger(count: number, entry: boolean): number {
  if (!entry || count < 2) return 0;
  return Math.min(STAGGER, CASCADE / (count - 1));
}

export function Swap({ viewKey, children }: { viewKey: string; children: ReactNode }) {
  const calm = useCalmMotion();
  const scope = useContext(ScopeContext);
  const [first] = useState(() => ({ key: viewKey, seen: scope.settled && swapViews.get(scope.host) === viewKey }));
  useEffect(() => {
    if (scope.host) swapViews.set(scope.host, viewKey);
  }, [scope.host, viewKey]);
  // Once the view has changed in place, coming back to the first key is a new entry again.
  const moved = useRef(false);
  if (viewKey !== first.key) moved.current = true;
  const settled = first.seen && !moved.current;
  const inner = useMemo(() => ({ host: scope.host, settled }), [scope.host, settled]);
  return (
    <ScopeContext.Provider value={inner}>
      <motion.div
        key={viewKey}
        initial={calm || settled ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: calm ? 0 : 0.16, ease }}
      >
        {children}
      </motion.div>
    </ScopeContext.Provider>
  );
}

export function RiseList({ children, className }: { children: ReactNode; className?: string }) {
  const entry = useEntryMotion();
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: riseStagger(Children.count(children), entry) } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function RiseItem({ children, className }: { children: ReactNode; className?: string }) {
  const entry = useEntryMotion();
  return (
    <motion.div
      className={className}
      variants={{
        hidden: entry ? { opacity: 0, y: 4 } : { opacity: 1, y: 0 },
        show: { opacity: 1, y: 0, transition: { duration: entry ? 0.16 : 0, ease } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function Pressable({ disabled, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const calm = useCalmMotion();
  return (
    <motion.button
      {...(props as HTMLMotionProps<"button">)}
      disabled={disabled}
      whileTap={calm || disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: calm ? 0 : 0.12, ease }}
    >
      {children}
    </motion.button>
  );
}
