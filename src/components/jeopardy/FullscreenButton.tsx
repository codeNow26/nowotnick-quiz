import { useEffect, useRef, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";

type LegacyFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void | Promise<void>;
};
type LegacyFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => void | Promise<void>;
};

function getFullscreenElement(doc: LegacyFullscreenDocument) {
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function canEnterFullscreen(doc: LegacyFullscreenDocument) {
  const root = doc.documentElement as LegacyFullscreenElement;
  return (typeof root.requestFullscreen === "function" && doc.fullscreenEnabled !== false) ||
    (typeof root.webkitRequestFullscreen === "function" && doc.webkitFullscreenEnabled !== false);
}

export function FullscreenButton({ compact = false }: { compact?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const transition = useRef(false);

  useEffect(() => {
    const doc = document as LegacyFullscreenDocument;
    const sync = () => {
      setSupported(canEnterFullscreen(doc));
      setFullscreen(getFullscreenElement(doc) !== null);
      setError("");
    };
    const failed = () => {
      setError("Vollbild konnte nicht aktiviert werden. Bitte erneut versuchen.");
    };
    sync();
    doc.addEventListener("fullscreenchange", sync);
    doc.addEventListener("webkitfullscreenchange", sync);
    doc.addEventListener("fullscreenerror", failed);
    doc.addEventListener("webkitfullscreenerror", failed);
    return () => {
      doc.removeEventListener("fullscreenchange", sync);
      doc.removeEventListener("webkitfullscreenchange", sync);
      doc.removeEventListener("fullscreenerror", failed);
      doc.removeEventListener("webkitfullscreenerror", failed);
    };
  }, []);

  const toggle = async () => {
    if (transition.current) return;
    const doc = document as LegacyFullscreenDocument;
    const root = doc.documentElement as LegacyFullscreenElement;
    transition.current = true;
    setBusy(true);
    setError("");
    try {
      if (getFullscreenElement(doc)) {
        if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === "function") {
          await doc.webkitExitFullscreen();
        } else {
          throw new Error("Fullscreen exit unavailable");
        }
      } else {
        // Use the entire document, so question dialogs, video and other
        // portal-based overlays remain visible across quiz screen changes.
        // Called directly from a click: browsers require a user gesture.
        if (typeof root.requestFullscreen === "function" && doc.fullscreenEnabled !== false) {
          await root.requestFullscreen();
        } else if (typeof root.webkitRequestFullscreen === "function" && doc.webkitFullscreenEnabled !== false) {
          await root.webkitRequestFullscreen();
        } else {
          throw new Error("Fullscreen unavailable");
        }
      }
      setFullscreen(getFullscreenElement(doc) !== null);
    } catch {
      setError("Vollbild konnte nicht gewechselt werden. Bitte erneut versuchen.");
    } finally {
      transition.current = false;
      setBusy(false);
    }
  };

  const label = fullscreen ? "Vollbild beenden" : "Vollbild";
  return (
    <div className="relative inline-flex">
      <Button
        type="button"
        variant="outline"
        size={compact ? "icon" : "default"}
        aria-label={label}
        aria-pressed={fullscreen}
        disabled={!supported || busy}
        onClick={() => void toggle()}
        title={!supported ? "Dieser Browser unterstützt kein Webseiten-Vollbild." : fullscreen ? "Vollbild beenden (Esc)" : "Vollbild starten"}
        className={compact
          ? `h-11 w-11 rounded-full border-primary/50 backdrop-blur-md transition-all duration-300 [&_svg]:size-5 ${fullscreen ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:bg-primary/90" : "bg-background/70 text-primary hover:bg-primary hover:text-primary-foreground"}`
          : fullscreen
            ? "rounded-xl border-primary/50 bg-primary/20 text-primary hover:bg-primary/30"
            : "glass rounded-xl border-white/15 text-foreground hover:bg-primary hover:text-primary-foreground"}
      >
        {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
        {!compact && label}
      </Button>
      {error && (
        <p role="alert" className="absolute right-0 top-full z-[60] mt-2 w-56 rounded-xl border border-rose-400/30 bg-background p-3 text-xs text-rose-300 shadow-lg">
          {error}
        </p>
      )}
    </div>
  );
}
