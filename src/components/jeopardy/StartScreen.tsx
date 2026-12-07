import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { useAppVersionUpdate } from "@/lib/app-version-update";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectionTrack } from "./SelectionTrack";
import { CheckCircle2, Smartphone, Play, Save } from "lucide-react";
import type { SavedGame } from "@/lib/saved-game";
import { PairingQrCode } from "./PairingQrCode";
import type { BonusPlayer, BonusSession } from "@/lib/bonus-pass-api";

import { PLAYER_PALETTE, normalizeColors, readPlayerPreferences, rememberPlayers, selectPlayerColor } from "@/lib/player-preferences";

const departureMs = 180;
// One opening per document, not on every quiz switch or return from a game.
let openingPlayed = false;

interface StartScreenProps {
  title: string;
  subtitle: string;
  maxCategories: number;
  selectedCategoryCount?: number;
  onCategoryCountChange?: (count:number)=>void;
  activeQuiz?: 1 | 2 | 3 | 4;
  displayedQuiz?: 1 | 2 | 3 | 4;
  switchingQuiz?: boolean;
  switchError?: string;
  onRetryQuiz?: () => void;
  footer?: ReactNode;
  onQuizChange: (quiz: 1 | 2 | 3 | 4) => void;
  onStart: (playerNames: string[], categoryCount: number, colors:string[]) => void;
  savedSlots?: readonly (1 | 2 | 3 | 4)[];
  savedGame?: SavedGame;
  onResume?: () => void;
  onPrepareBonus?: (players: BonusPlayer[]) => Promise<void>;
  phoneOnline?: boolean;
  autoUpdateAllowed?: boolean;
  preparedBonus?: { session: BonusSession; roster: string } | null;
}

export function StartScreen({
  title,
  subtitle,
  maxCategories, selectedCategoryCount, onCategoryCountChange,
  activeQuiz,
  displayedQuiz,
  switchingQuiz = false,
  switchError = "",
  onRetryQuiz,
  footer,
  onQuizChange,
  onStart,
  savedSlots = [],
  savedGame,
  onResume,
  onPrepareBonus,
  phoneOnline = false,
  autoUpdateAllowed = true,
  preparedBonus,
}: StartScreenProps) {
  const [launching, setLaunching] = useState(false);
  const [opening, setOpening] = useState(false);
  const openingDecision = useRef<boolean | null>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const priorDisplayedQuiz = useRef(displayedQuiz);
  const previousSettingsHeight = useRef<number | null>(null);
  const switchBusy = switchingQuiz || Boolean(switchError);
  useLayoutEffect(() => {
    if (openingDecision.current === null) {
      openingDecision.current = !openingPlayed;
      openingPlayed = true;
    }
    if (!openingDecision.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setOpening(true);
    const timer = window.setTimeout(() => setOpening(false), 1750);
    return () => window.clearTimeout(timer);
  }, []);
  useLayoutEffect(() => {
    const previous = priorDisplayedQuiz.current;
    priorDisplayedQuiz.current = displayedQuiz;
    if (switchBusy) return;
    const fromHeight = previousSettingsHeight.current;
    previousSettingsHeight.current = null;
    if (previous === displayedQuiz || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setOpening(false);
    const targets = [titleRef.current, settingsRef.current].filter((node): node is HTMLDivElement => node !== null);
    const animation = gsap.fromTo(targets, { opacity: 0.25, y: 7 }, { opacity: 1, y: 0, duration: 0.48, stagger: 0.045, ease: "power3.out", clearProps: "opacity,transform", overwrite: "auto" });
    const settings = settingsRef.current;
    const toHeight = settings?.getBoundingClientRect().height ?? 0;
    const resize = settings && fromHeight !== null && Math.abs(fromHeight - toHeight) > 2
      ? gsap.fromTo(settings, { height: fromHeight, overflow: "hidden" }, { height: toHeight, duration: 0.42, ease: "power3.inOut", clearProps: "height,overflow" })
      : null;
    return () => {
      animation.kill(); resize?.kill();
      gsap.set(targets, { clearProps: "opacity,transform,height,overflow" });
    };
  }, [displayedQuiz, switchBusy]);
  const [preparingPhone, setPreparingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const launchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (launchTimer.current) clearTimeout(launchTimer.current); }, []);
  const [count, setCount] = useState(2);
  const playerFieldsRef = useRef<HTMLDivElement>(null);
  const priorCount = useRef(count);
  const pendingPlayerHeight = useRef<number | null>(null);

  const changePlayerCount = (nextCount: number) => {
    if (nextCount === count) return;
    const fields = playerFieldsRef.current;
    pendingPlayerHeight.current = fields?.getBoundingClientRect().height ?? null;
    // The gliding selection can update immediately while fields follow
    // in a coordinated, height-based transition.
    setColorPicker(null);
    setCount(nextCount);
    rememberPlayers({ names, colors, count: nextCount });
  };

  useLayoutEffect(() => {
    const oldCount = priorCount.current;
    priorCount.current = count;
    const fields = playerFieldsRef.current;
    const fromHeight = pendingPlayerHeight.current;
    pendingPlayerHeight.current = null;
    // First mount / stored preferences should never start an animation.
    if (!fields || fromHeight === null || oldCount === count) return;

    gsap.killTweensOf(fields);
    gsap.set(fields, { height: "auto", overflow: "visible" });
    const toHeight = fields.getBoundingClientRect().height;
    const shouldAnimate = Math.abs(fromHeight - toHeight) > 1 &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!shouldAnimate) {
      gsap.set(fields, { clearProps: "height,overflow" });
      return;
    }

    gsap.fromTo(fields,
      { height: fromHeight, overflow: "hidden" },
      {
        height: toHeight, duration: 0.46, ease: "power3.inOut",
        onComplete: () => gsap.set(fields, { clearProps: "height,overflow" }),
      }
    );
    if (count > oldCount) {
      const rows = Array.from(fields.querySelectorAll<HTMLElement>(".quiz-player-entry"))
        .slice(oldCount);
      gsap.fromTo(rows, { autoAlpha: 0, y: 11 },
        { autoAlpha: 1, y: 0, duration: 0.34, delay: 0.10,
          stagger: 0.055, ease: "power3.out", overwrite: "auto" });
    }
  }, [count]);

  useEffect(() => {
    const fields = playerFieldsRef.current;
    return () => {
      if (fields) {
        gsap.killTweensOf(fields);
        gsap.killTweensOf(fields.querySelectorAll(".quiz-player-entry"));
      }
    };
  }, []);
  const [names, setNames] = useState<string[]>(["", "", "", "", "", ""]);
  const [colors,setColors]=useState<string[]>(["", "", "", "", "", ""]);
  const [colorPicker,setColorPicker]=useState<number|null>(null);
  useEffect(()=>{const prefs=readPlayerPreferences();setNames(prefs.names);setColors(prefs.colors);setCount(prefs.count);},[]);
  const chooseColor=(index:number,color:string)=>{const next=selectPlayerColor(colors,index,color,count);setColors(next);rememberPlayers({names,colors:next,count});setColorPicker(null);};
  const defaultCats = Math.min(6, maxCategories);
  const [localCatCount, setLocalCatCount] = useState(defaultCats);
  const catCount = Math.min(selectedCategoryCount ?? localCatCount,maxCategories);
  const setCatCount=(count:number)=>{setLocalCatCount(count);onCategoryCountChange?.(count);};
  useAppVersionUpdate(autoUpdateAllowed && !switchBusy && !launching && !preparingPhone && colorPicker === null, {
    slot: activeQuiz,
    categoryCount: catCount,
  });

  const updateName = (i: number, v: string) => {
    const next = [...names];
    next[i] = v;
    setNames(next);
    rememberPlayers({names:next,colors,count});
  };

  const activePlayers: BonusPlayer[] = names.slice(0, count).map((name, i) => ({
    name: name.trim() || `Spieler ${i + 1}`,
    color: normalizeColors(colors.slice(0, count))[i],
  }));
  const phoneConnected = !!preparedBonus && preparedBonus.roster === JSON.stringify(activePlayers);
  const preparePhone = async () => {
    if (!onPrepareBonus || preparingPhone) return;
    setPreparingPhone(true);
    setPhoneError("");
    try { await onPrepareBonus(activePlayers); }
    catch (e) { setPhoneError(e instanceof Error ? e.message : "Handy-Verbindung fehlgeschlagen."); }
    finally { setPreparingPhone(false); }
  };
  const phoneLink = typeof window === "undefined" || !phoneConnected
    ? "" : `${window.location.origin}/mitraten/${preparedBonus!.session.code}`;

  const handleStart = () => {
    if (launchTimer.current || launching || switchBusy) return;
    const final = names
      .slice(0, count)
      .map((n, i) => n.trim() || `Spieler ${i + 1}`);

    rememberPlayers({names,colors,count});
    const gameColors = normalizeColors(colors.slice(0,count)).slice(0,count);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onStart(final, Math.min(catCount, maxCategories), gameColors);
      return;
    }
    setLaunching(true);
    launchTimer.current = setTimeout(() => onStart(final, Math.min(catCount, maxCategories), gameColors), departureMs);
  };

  const catOptions = Array.from(
    { length: maxCategories },
    (_, i) => i + 1
  );

  const pillBase =
    "quiz-selection relative z-10 rounded-xl font-display transition-colors duration-200 border";

  const pillIdle =
    "glass text-foreground/80 hover:text-foreground hover:bg-white/10";

  const pillActive =
    "quiz-selection-active text-primary-foreground border-white/25";

  return (
    <div className={`quiz-studio-start min-h-screen flex items-center justify-center px-4 pt-28 pb-8 ${opening ? "quiz-opening" : ""} ${switchingQuiz ? "quiz-studio-switching" : ""}`}>
      <div className="quiz-studio-atmosphere" aria-hidden="true"><i /><i /><span /></div>
      <div className={`relative w-full max-w-2xl text-center ${launching ? "quiz-start-depart" : ""}`} style={launching ? { animationDuration: `${departureMs}ms` } : undefined} inert={launching || undefined}>
        <div ref={titleRef} className={`quiz-entry-heading ${switchBusy ? "quiz-switch-dim" : ""}`}>
        <div className="quiz-entry-title">
        <h1
          className="quiz-title font-display text-5xl md:text-7xl text-foreground tracking-tight mb-3 uppercase"
          style={{
            textShadow:
              "0 0 40px oklch(0.55 0.24 278 / 0.6)",
          }}
        >
          {title}
        </h1>
        </div>

        {subtitle && (
          <p className="quiz-entry-subtitle text-muted-foreground text-base md:text-lg mb-8 tracking-wide">
            {subtitle}
          </p>
        )}

        </div>
        <div className="quiz-entry-panel glass-strong rounded-3xl p-6 md:p-8 glow-primary">

          {/* QUIZ AUSWAHL */}

          {activeQuiz !== undefined && <div className="quiz-entry-step mb-7">
            <Label className="text-muted-foreground text-xs uppercase tracking-[0.2em] mb-3 block">
              Quiz auswählen
            </Label>

            <SelectionTrack value={activeQuiz} className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {([1, 2, 3, 4] as const).map((quiz) => (
                <button
                  data-selection-value={quiz}
                  key={quiz}
                  aria-pressed={activeQuiz === quiz}
                  onClick={() => {
                    if (quiz === activeQuiz && !switchError) return;
                    previousSettingsHeight.current = settingsRef.current?.getBoundingClientRect().height ?? null;
                    setOpening(false);
                    setColorPicker(null);
                    onQuizChange(quiz);
                  }}
                  className={`${pillBase} h-12 text-sm ${
                    activeQuiz === quiz
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  <span className="flex flex-col items-center leading-tight gap-0.5">Quiz {quiz}{savedSlots.includes(quiz) && <span className="text-[10px] font-sans font-medium opacity-80">Spielstand</span>}</span>
                </button>
              ))}
            </SelectionTrack>
          </div>}

          <div className="quiz-switch-area relative" aria-busy={switchingQuiz}>
          <div ref={settingsRef} inert={switchBusy || undefined} className={switchBusy ? "quiz-switch-dim" : undefined}>
          {savedGame ? (
            <div className="quiz-entry-step space-y-4 text-left">
              <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold"><Save className="h-4 w-4" aria-hidden="true" /> Gespeichertes Spiel</div>
                <p className="text-sm text-muted-foreground">{savedGame.answered.flat().filter(Boolean).length} von {savedGame.answered.flat().length} Fragen beantwortet</p>
                <div className="space-y-2">{savedGame.players.map((player, index) => <div key={index} className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2 min-w-0"><span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: player.color }} /><span className="truncate">{player.name}</span></span><span className="font-semibold tabular-nums shrink-0">{player.score.toLocaleString("de-DE")} Punkte</span></div>)}</div>
              </div>
              <Button type="button" onClick={onResume} size="lg" className="quiz-entry-cta quiz-action w-full font-display text-xl md:text-2xl py-6 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 tracking-wider uppercase glow-primary border-0"><Play className="h-5 w-5" aria-hidden="true" /> Spiel fortsetzen</Button>
              <p className="text-xs text-center text-muted-foreground">Du kannst jederzeit ein anderes Quiz auswählen. Dein Spielstand bleibt erhalten.</p>
            </div>
          ) : <>
          {/* SPIELERANZAHL */}

          <div className="quiz-entry-step mb-6">
            <Label className="text-muted-foreground text-xs uppercase tracking-[0.2em] mb-3 block">
              Anzahl der Spieler
            </Label>

            <SelectionTrack value={count} className="flex gap-2 justify-center">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  data-selection-value={n}
                  key={n}
                  aria-pressed={count === n}
                  onClick={() => changePlayerCount(n)}
                  className={`${pillBase} w-12 h-12 sm:w-14 sm:h-14 text-xl sm:text-2xl ${
                    count === n
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  {n}
                </button>
              ))}
            </SelectionTrack>
          </div>

          {/* KATEGORIEN */}

          <div className="quiz-entry-step mb-6">
            <Label className="text-muted-foreground text-xs uppercase tracking-[0.2em] mb-3 block">
              Anzahl der Kategorien
            </Label>

            <SelectionTrack value={catCount} className="flex flex-wrap gap-2 justify-center">
              {catOptions.map((n) => (
                <button
                  data-selection-value={n}
                  key={n}
                  aria-pressed={catCount === n}
                  onClick={() => setCatCount(n)}
                  className={`${pillBase} w-11 h-11 text-base ${
                    catCount === n
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  {n}
                </button>
              ))}
            </SelectionTrack>
          </div>

          {/* SPIELERNAMEN */}

          <div ref={playerFieldsRef} className="quiz-entry-step space-y-3 mb-8">
            {Array.from({ length: count }).map(
              (_, i) => (
                <div key={i} className="quiz-player-entry text-left">
                  <Label
                    htmlFor={`p${i}`}
                    className="text-xs text-muted-foreground uppercase tracking-[0.18em]"
                  >
                    Spieler {i + 1}
                  </Label>

                  <div className="flex items-center gap-3 mt-1">
                  <button type="button" className="shrink-0 h-11 w-11 rounded-xl border border-white/25 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Farbe für Spieler ${i+1}: ${PLAYER_PALETTE.find(p=>p.color===colors[i])?.name ?? 'Nicht ausgewählt'}`} aria-expanded={colorPicker===i} onClick={()=>setColorPicker(colorPicker===i?null:i)}>
                    <span className={`h-6 w-6 rounded-full border border-white/40 ${colors[i] ? "quiz-color-gem" : "border-dashed"}`} style={colors[i] ? {backgroundColor:colors[i]} : undefined} />
                  </button>
                  <Input
                    id={`p${i}`}
                    value={names[i]}
                    onChange={(e) =>
                      updateName(i, e.target.value)
                    }
                    placeholder={`Spieler ${i + 1}`}
                    className="glass border-white/10 text-foreground placeholder:text-muted-foreground/60 h-11 rounded-xl min-w-0"
                  />
                  </div>
                  {colorPicker===i && <fieldset className="mt-3 rounded-xl border border-white/10 bg-background/70 p-3"><legend className="px-1 text-xs text-muted-foreground">Farbe auswählen · belegte Farben sind gesperrt</legend>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">{PLAYER_PALETTE.map(p=>{const used=colors.some((c,j)=>j!==i&&j<count&&c===p.color);return <button key={p.color} type="button" disabled={used} aria-label={`${p.name}${used?' (bereits vergeben)':''}`} aria-pressed={colors[i]===p.color} title={p.name} onClick={()=>chooseColor(i,p.color)} className="flex flex-col items-center gap-1 rounded-lg p-1.5 border border-transparent aria-pressed:border-white/70 disabled:opacity-25 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary">
                      <span className="quiz-color-gem h-7 w-7 rounded-full border border-white/30 flex items-center justify-center text-slate-950 text-sm font-bold" style={{backgroundColor:p.color}}>{used?'×':colors[i]===p.color?'✓':''}</span><span className="text-[10px]">{p.name}</span>
                    </button>;})}</div>
                  </fieldset>}
                </div>
              )
            )}
          </div>

          {onPrepareBonus && (
            <div className="mb-6 rounded-2xl border border-white/[.10] bg-white/[.025] px-4 py-4 text-left">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-5 w-5 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold">handyschmendi</p>
                    <p className="text-xs text-muted-foreground">Mach halt</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" disabled={preparingPhone || launching}
                    onClick={() => void preparePhone()} className="rounded-xl border-primary/35">
                    {preparingPhone ? "QR-Code wird erstellt …" : phoneConnected ? "Neu koppeln" : "QR-Code anzeigen"}
                  </Button>
                </div>
              </div>
              {phoneConnected && (
                <div className={`mt-4 flex flex-col items-center gap-3 rounded-2xl border p-4 ${phoneOnline ? "border-emerald-400/25" : "border-primary/20"}`}>
                  <div className="rounded-2xl bg-white p-2 shadow-[0_10px_30px_rgba(0,0,0,.2)]">
                    <PairingQrCode value={phoneLink} />
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    Code als Notlösung:{" "}
                    <span className="font-mono font-medium tracking-[.1em] text-foreground/80">{preparedBonus!.session.code}</span>
                  </p>
                </div>
              )}
              {!phoneConnected && preparedBonus && (
                <p className="mt-2 text-xs text-amber-200">Spieler geändert. Das Handy bitte erneut vorbereiten.</p>
              )}
              {phoneError && <p role="alert" className="mt-2 text-sm text-rose-300">{phoneError}</p>}
            </div>
          )}

          <Button
            onClick={handleStart}
            disabled={launching}
            size="lg"
            className="quiz-entry-cta quiz-action w-full font-display text-xl md:text-2xl py-6 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 tracking-wider uppercase glow-primary border-0"
          >
            Spiel starten
          </Button>
          </>}
          </div>
          {switchBusy && <div className="quiz-switch-curtain" role={switchError ? "alert" : "status"}>
            <div className="quiz-switch-message">
              {switchError ? <><p className="font-display text-lg">Quiz nicht verfügbar</p><p className="mt-2 text-sm text-muted-foreground">{switchError}</p><Button type="button" variant="outline" className="mt-4 rounded-xl" onClick={onRetryQuiz}>Erneut versuchen</Button></> : <><p className="text-[11px] uppercase tracking-[.24em] text-violet-200/75">Bühnenwechsel</p><p className="mt-2 font-display text-3xl text-foreground">Quiz {activeQuiz}</p><div className="quiz-prelude-line mx-auto mt-4" aria-hidden="true" /><span className="sr-only">Quiz wird geladen</span></>}
            </div>
          </div>}
          </div>
        </div>
        <div className="quiz-entry-footer">{footer}</div>
      </div>
    </div>
  );
}