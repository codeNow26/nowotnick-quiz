import { useRef } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { ArrowLeft, RotateCcw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ConfirmResetDialogProps {
  open: boolean;
  quizTitle: string;
  answered: number;
  total: number;
  testSession: boolean;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmResetDialog({ open, quizTitle, answered, total, testSession, cancelLabel = "Weiterspielen", onCancel, onConfirm }: ConfirmResetDialogProps) {
  const previousFocus = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={next => { if (!next) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[1100] bg-[#080817]/75 backdrop-blur-md motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 duration-200" />
        <AlertDialog.Content
          onOpenAutoFocus={() => { previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
          onCloseAutoFocus={event => {
            if (previousFocus.current?.isConnected) {
              event.preventDefault();
              previousFocus.current.focus();
            }
          }}
          className="fixed left-1/2 top-1/2 z-[1101] w-[calc(100%-32px)] max-w-[480px] max-h-[calc(100dvh-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[28px] border border-violet-300/20 bg-[#14132c] text-foreground shadow-[0_24px_100px_rgba(0,0,0,.65),0_0_48px_rgba(99,76,220,.15)] outline-none motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0 motion-safe:data-[state=open]:zoom-in-95 motion-safe:data-[state=closed]:animate-out motion-safe:data-[state=closed]:fade-out-0 duration-200"
        >
          <div className="h-1 w-full bg-gradient-to-r from-transparent via-violet-400/80 to-transparent" aria-hidden="true" />
          <div className="space-y-5 p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-violet-300/25 bg-violet-400/10 text-violet-200 shadow-[0_0_24px_rgba(139,92,246,.13)]">
                <RotateCcw className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold uppercase tracking-[.18em] text-violet-300/80">{quizTitle}</p>
                <AlertDialog.Title className="mt-1 font-display text-xl leading-tight sm:text-2xl">Neues Spiel starten?</AlertDialog.Title>
              </div>
            </div>
            <AlertDialog.Description className="text-sm leading-relaxed text-muted-foreground">
              {testSession ? "Möchtest du diese Testrunde beenden?" : "Möchtest du dieses Quiz wirklich zurücksetzen? Dein bisheriger Fortschritt geht dabei verloren."}
            </AlertDialog.Description>
            <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Beantwortete Fragen</span>
                <span className="font-semibold tabular-nums text-violet-100">{answered} / {total}</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-300" style={{ width: total > 0 ? (answered / total * 100) + "%" : "0%" }} />
              </div>
              {!testSession && <div className="mt-4 flex items-start gap-2 border-t border-white/10 pt-3 text-xs leading-relaxed text-rose-200/90">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Nur der Spielstand dieses Quiz wird gelöscht. Deine Fragen und alle anderen Quiz-Spielstände bleiben erhalten.</span>
              </div>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <AlertDialog.Cancel asChild>
                <Button type="button" variant="outline" className="h-12 rounded-xl border-white/15 bg-white/[.04] text-foreground hover:bg-white/10 hover:text-foreground">
                  <ArrowLeft aria-hidden="true" /> {cancelLabel}
                </Button>
              </AlertDialog.Cancel>
              <Button type="button" onClick={onConfirm} className="h-12 rounded-xl border border-rose-400/25 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30 hover:text-white">
                <RotateCcw aria-hidden="true" /> Neues Spiel
              </Button>
            </div>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
