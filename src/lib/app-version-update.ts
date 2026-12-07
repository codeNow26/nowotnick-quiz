import { useEffect, useRef } from "react";

const BUILD_ID = import.meta.env.VITE_APP_BUILD_ID as string | undefined;
const CHECK_INTERVAL_MS = 15_000;
const ATTEMPT_KEY = "nowotnick:app-update-attempt:v1";
const SELECTION_KEY = "nowotnick:app-update-selection:v1";
const VERSION_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UpdateSelection {
  slot?: 1 | 2 | 3 | 4;
  categoryCount: number;
}

// Restore the selected quiz and category count only after an automatic update.
// Player names and colors already use their own persistent preferences.
export function readUpdateSelection(): UpdateSelection | null {
  if (typeof window === "undefined" || !BUILD_ID) return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(SELECTION_KEY) ?? "null");
    if (saved?.version !== BUILD_ID || saved?.path !== location.pathname + location.search ||
        !Number.isInteger(saved.categoryCount) || saved.categoryCount < 1 || saved.categoryCount > 10) return null;
    const slot = [1, 2, 3, 4].includes(saved.slot) ? saved.slot as UpdateSelection["slot"] : undefined;
    return { slot, categoryCount: saved.categoryCount };
  } catch { return null; }
}

export function clearUpdateSelection() {
  try { sessionStorage.removeItem(SELECTION_KEY); } catch { /* optional storage */ }
}

/** Only mounted on the start screen: never refresh an active game or editor. */
export function useAppVersionUpdate(enabled: boolean, selection: UpdateSelection) {
  // The initial quiz load has finished before StartScreen mounts. Consume the
  // resume record here, not during the initial effects (React Strict Mode can rerun those).
  useEffect(() => { if (readUpdateSelection()) clearUpdateSelection(); }, []);
  const selectionRef = useRef(selection);
  useEffect(() => { selectionRef.current = selection; }, [selection]);

  useEffect(() => {
    if (!enabled || !BUILD_ID) return;
    let active = true;
    let pending = false;
    let controller: AbortController | undefined;

    const safeToRefresh = () => document.visibilityState === "visible" &&
      !document.querySelector('[role="dialog"][data-state="open"]') &&
      !document.activeElement?.matches("input, textarea, select, [contenteditable=true]");

    const check = async () => {
      if (!active || pending || !safeToRefresh()) return;
      pending = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 8000);
      try {
        const response = await fetch("/app-version.json", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("version" in data) ||
            typeof data.version !== "string" || !VERSION_PATTERN.test(data.version) ||
            data.version === BUILD_ID || !active || !safeToRefresh()) return;

        // A stale HTML response or deployment rollback must never cause a reload loop.
        // If session storage is disabled, leave the page alone instead of risking a loop.
        const attempt = BUILD_ID + ":" + data.version;
        if (sessionStorage.getItem(ATTEMPT_KEY) === attempt) return;
        sessionStorage.setItem(ATTEMPT_KEY, attempt);
        sessionStorage.setItem(SELECTION_KEY, JSON.stringify({
          ...selectionRef.current,
          version: data.version,
          path: location.pathname + location.search,
        }));
        window.location.reload();
      } catch {
        // Offline, temporarily unavailable or malformed version responses are harmless.
        // The next check retries without disrupting the quiz or touching stored content.
      } finally {
        window.clearTimeout(timeout);
        pending = false;
        controller = undefined;
      }
    };

    const wake = () => { void check(); };
    void check();
    const interval = window.setInterval(wake, CHECK_INTERVAL_MS);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [enabled]);
}
