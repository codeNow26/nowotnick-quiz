import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { gsap } from "gsap";
import { useAppVersionUpdate } from "@/lib/app-version-update";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClassicLaunchMaterial } from "@/components/classic-home/ClassicLaunchMaterial";
import "@/components/classic-home/classic-title.css";
import "@/components/classic-home/classic-number-tracks.css";
import "@/components/classic-home/classic-panel.css";
import { Spacecraft, spaceDepartureMs } from "@/components/experimental-home/Spacecraft";
import { ShipStarfield } from "@/components/experimental-home/ShipParticles";
import { SelectionTrack } from "./SelectionTrack";
import { PlayerColorArt } from "./PlayerColorArt";
import type { CandidateOrigin } from "./GameStartSequence";
import { CheckCircle2, Smartphone, Play, Save, ChevronDown, Pencil } from "lucide-react";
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
  questionRows?: 5 | 6;
  selectedCategoryCount?: number;
  onCategoryCountChange?: (count:number)=>void;
  activeQuiz?: 1 | 2 | 3 | 4;
  displayedQuiz?: 1 | 2 | 3 | 4;
  switchingQuiz?: boolean;
  switchError?: string;
  onRetryQuiz?: () => void;
  footer?: ReactNode;
  experimental?: boolean;
  onQuizChange: (quiz: 1 | 2 | 3 | 4) => void;
  onStart: (playerNames: string[], categoryCount: number, colors:string[], origins?: CandidateOrigin[]) => void;
  savedQuizProgress?: Partial<Record<1 | 2 | 3 | 4, { answered: number; total: number }>>;
  savedGame?: SavedGame;
  onResume?: () => void;
  onResetSavedGame?: () => void;
  onPrepareBonus?: (players: BonusPlayer[]) => Promise<void>;
  phoneOnline?: boolean;
  autoUpdateAllowed?: boolean;
  preparedBonus?: { session: BonusSession; roster: string } | null;
}

export function StartScreen({
  title,
  subtitle,
  maxCategories, questionRows = 5, selectedCategoryCount, onCategoryCountChange,
  activeQuiz,
  displayedQuiz,
  switchingQuiz = false,
  switchError = "",
  onRetryQuiz,
  footer,
  experimental = false,
  onQuizChange,
  onStart,
  savedQuizProgress = {},
  savedGame,
  onResume,
  onResetSavedGame,
  onPrepareBonus,
  phoneOnline = false,
  autoUpdateAllowed = true,
  preparedBonus,
}: StartScreenProps) {
  const [launching, setLaunching] = useState<"classic" | "space" | null>(null);
  const [opening, setOpening] = useState(false);
  const openingDecision = useRef<boolean | null>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const priorDisplayedQuiz = useRef(displayedQuiz);
  const previousSettingsHeight = useRef<number | null>(null);
  const switchBusy = switchingQuiz || Boolean(switchError);
  const launchInProgress = launching !== null;
  const classicHome = !experimental && activeQuiz !== undefined;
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
    const animation = gsap.fromTo(
      targets,
      {
        opacity: 0.25,
        y: (_: number, element: HTMLDivElement) => (classicHome && element === titleRef.current ? 0 : 7),
      },
      { opacity: 1, y: 0, duration: 0.48, stagger: 0.045, ease: "power3.out", clearProps: "opacity,transform", overwrite: "auto" },
    );
    const settings = settingsRef.current;
    const toHeight = settings?.getBoundingClientRect().height ?? 0;
    const resize = settings && fromHeight !== null && Math.abs(fromHeight - toHeight) > 2
      ? gsap.fromTo(settings, { height: fromHeight, overflow: "hidden" }, { height: toHeight, duration: 0.42, ease: "power3.inOut", clearProps: "height,overflow" })
      : null;
    return () => {
      animation.kill(); resize?.kill();
      gsap.set(targets, { clearProps: "opacity,transform,height,overflow" });
    };
  }, [displayedQuiz, switchBusy, classicHome]);
  const [preparingPhone, setPreparingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const launchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(() => () => {
    if (launchTimer.current !== null) clearTimeout(launchTimer.current);
  }, []);
  useLayoutEffect(() => {
    if (experimental || launching !== "space") return;
    if (launchTimer.current !== null) clearTimeout(launchTimer.current);
    launchTimer.current = null;
    setLaunching(null);
  }, [experimental, launching]);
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
  const [animatePlayerArt, setAnimatePlayerArt] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const syncMotion = () => setAnimatePlayerArt(motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    return () => motion.removeEventListener("change", syncMotion);
  }, []);
  useEffect(()=>{const prefs=readPlayerPreferences();setNames(prefs.names);setColors(prefs.colors);setCount(prefs.count);},[]);
  const chooseColor=(index:number,color:string)=>{const next=selectPlayerColor(normalizeColors(colors.slice(0,count)).map((c,i)=>i<count?c:colors[i]),index,color,count);setColors(next);rememberPlayers({names,colors:next,count});setColorPicker(null);};
  const defaultCats = Math.min(6, maxCategories);
  const [localCatCount, setLocalCatCount] = useState(defaultCats);
  const catCount = Math.min(selectedCategoryCount ?? localCatCount,maxCategories);
  const setCatCount=(count:number)=>{setLocalCatCount(count);onCategoryCountChange?.(count);};
  useAppVersionUpdate(autoUpdateAllowed && !switchBusy && !launchInProgress && !preparingPhone && colorPicker === null, {
    slot: activeQuiz,
    categoryCount: catCount,
  });

  const updateName = (i: number, v: string) => {
    const next = [...names];
    next[i] = v;
    setNames(next);
    rememberPlayers({names:next,colors,count});
  };

  const playerColors = normalizeColors(colors.slice(0, count));
  const activePlayers: BonusPlayer[] = names.slice(0, count).map((name, i) => ({
    name: name.trim() || `Spieler ${i + 1}`,
    color: playerColors[i],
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
    if (launchTimer.current !== null || launchInProgress || switchBusy) return;
    const final = names
      .slice(0, count)
      .map((n, i) => n.trim() || `Spieler ${i + 1}`);

    rememberPlayers({names,colors,count});
    const gameColors = normalizeColors(colors.slice(0,count)).slice(0,count);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onStart(final, Math.min(catCount, maxCategories), gameColors);
      return;
    }
    const origins = experimental ? undefined : Array.from(playerFieldsRef.current?.querySelectorAll<HTMLElement>(".candidate-card") ?? []).map(card => {
      const { left, top, width, height } = card.getBoundingClientRect();
      return { left, top, width, height };
    });
    setLaunching(experimental ? "space" : "classic");
    launchTimer.current = setTimeout(() => {
      launchTimer.current = null;
      setLaunching(null);
      onStart(final, Math.min(catCount, maxCategories), gameColors, origins);
    }, experimental ? spaceDepartureMs : departureMs);
  };

  const catOptions = Array.from(
    { length: maxCategories },
    (_, i) => i + 1
  );

  const pillBase =
    "quiz-selection lobby-option relative z-10 font-display transition-colors duration-200 border";

  const pillIdle =
    "glass text-foreground/80 hover:text-foreground hover:bg-white/10";

  const pillActive =
    "quiz-selection-active text-primary-foreground border-white/25";

  const spaceStyle = experimental
    ? ({ "--space-departure-duration": `${spaceDepartureMs}ms` } as CSSProperties)
    : undefined;
  const classicTrackClass = classicHome ? " classic-number-track" : "";
  const launchClass = experimental ? " space-home-launch-trigger" : classicHome ? " classic-launch-button" : "";

  return (
    <div
      className={`quiz-studio-start quiz-lobby-shell ${opening ? "quiz-opening" : ""} ${switchingQuiz ? "quiz-studio-switching" : ""} ${experimental ? "space-home" : ""}`}
      data-launching={experimental && launching === "space" ? "" : undefined}
      style={spaceStyle}
    >
      <div className="quiz-studio-atmosphere" aria-hidden="true">
        <span />
        {experimental && <ShipStarfield />}
      </div>
      <div
        className={`quiz-lobby-content relative w-full text-center ${launching === "classic" ? "quiz-start-depart" : ""} ${experimental ? "space-home-flight" : ""}`}
        style={launching === "classic" ? { animationDuration: `${departureMs}ms` } : undefined}
        inert={launchInProgress || undefined}
      >
        <div ref={titleRef} className={`quiz-entry-heading ${switchBusy ? "quiz-switch-dim" : ""} ${classicHome ? "classic-lobby-heading" : ""}`}>
        <div className="quiz-entry-title lobby-title-hover">
        <h1
          className={`quiz-title quiz-lobby-title font-display text-foreground tracking-tight uppercase${classicHome ? " classic-lobby-title" : ""}`}
        >
          {title}
        </h1>
        </div>

        {subtitle && (
          <p className="quiz-entry-subtitle quiz-lobby-subtitle text-muted-foreground">
            {subtitle}
          </p>
        )}

        </div>
        <div className={`quiz-entry-panel quiz-lobby-panel glass-strong${classicHome ? " classic-lobby-panel" : ""}`}>
          {/* QUIZ AUSWAHL */}

          {activeQuiz !== undefined && <section className="quiz-entry-step lobby-section lobby-quiz-section" aria-label="Quiz auswählen">
            <h2 className="lobby-section-label">Quiz auswählen</h2>

            <SelectionTrack value={activeQuiz} className="lobby-quiz-options">
              {([1, 2, 3, 4] as const).map((quiz) => {
                const progress = savedQuizProgress[quiz];
                const percent = progress && progress.total > 0 ? Math.min(100, Math.max(0, progress.answered / progress.total * 100)) : 0;
                return (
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
                  className={`${pillBase} lobby-quiz-option ${
                    activeQuiz === quiz
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  <span className="lobby-quiz-option-content" data-saved={!!progress || undefined}>
                    <span className="lobby-quiz-option-title">Quiz {quiz}</span>
                    {progress && <span className="lobby-quiz-progress">
                      <span className="lobby-quiz-progress-label"><span>Spielstand</span><span className="tabular-nums">{progress.answered}/{progress.total}</span></span>
                      <span className="lobby-quiz-progress-track" aria-hidden="true"><span style={{ width: percent + "%" }} /></span>
                    </span>}
                  </span>
                </button>
              );})}
            </SelectionTrack>
          </section>}

          <div className="quiz-switch-area relative" aria-busy={switchingQuiz}>
          <div ref={settingsRef} inert={switchBusy || undefined} className={switchBusy ? "quiz-switch-dim" : undefined}>
          {savedGame ? (
            <div className="quiz-entry-step space-y-4 text-left">
              <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 space-y-3">
                <div className="flex items-center gap-2 text-primary font-semibold"><Save className="h-4 w-4" aria-hidden="true" /> Gespeichertes Spiel</div>
                <p className="text-sm text-muted-foreground">{savedGame.answered.flat().filter(Boolean).length} von {savedGame.answered.flat().length} Fragen beantwortet</p>
                <div className="space-y-2">{savedGame.players.map((player, index) => <div key={index} className="flex items-center justify-between gap-3 text-sm"><span className="flex items-center gap-2 min-w-0"><span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: player.color }} /><span className="truncate">{player.name}</span></span><span className="font-semibold tabular-nums shrink-0">{player.score.toLocaleString("de-DE")} Punkte</span></div>)}</div>
              </div>
              <Button type="button" onClick={onResume} size="lg" className="quiz-entry-cta quiz-action lobby-start-button w-full font-display uppercase"><Play className="h-5 w-5" aria-hidden="true" /> Spiel fortsetzen</Button>
              {onResetSavedGame && (
                <Button type="button" variant="outline" onClick={onResetSavedGame} className="mx-auto flex h-10 w-full sm:w-auto sm:min-w-48 rounded-xl border-white/15 bg-white/[.025] text-foreground/80 hover:bg-white/[.08] hover:text-foreground transition-colors duration-300">
                  Neues Spiel
                </Button>
              )}
              <p className="text-xs text-center text-muted-foreground">Du kannst jederzeit ein anderes Quiz auswählen. Dein Spielstand bleibt erhalten.</p>
            </div>
          ) : <>
          <div className="lobby-round-config">
          {/* SPIELERANZAHL */}

          <section className="quiz-entry-step lobby-section lobby-config-row" aria-label="Anzahl der Spieler">
            <h2 className="lobby-section-label">Spieleranzahl</h2>
            <SelectionTrack value={count} className={`lobby-number-options lobby-player-options${classicTrackClass}`}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  data-selection-value={n}
                  key={n}
                  aria-pressed={count === n}
                  onClick={() => changePlayerCount(n)}
                  className={`${pillBase} lobby-number-option ${
                    count === n
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  {n}
                </button>
              ))}
            </SelectionTrack>
          </section>

          {/* KATEGORIEN */}

          <section className="quiz-entry-step lobby-section lobby-config-row" aria-label="Anzahl der Kategorien">
            <h2 className="lobby-section-label">Kategorien</h2>
            <SelectionTrack value={catCount} className={`lobby-number-options lobby-category-options${classicTrackClass}`}>
              {catOptions.map((n) => (
                <button
                  data-selection-value={n}
                  key={n}
                  aria-pressed={catCount === n}
                  onClick={() => setCatCount(n)}
                  className={`${pillBase} lobby-number-option ${
                    catCount === n
                      ? pillActive
                      : pillIdle
                  }`}
                >
                  {n}
                </button>
              ))}
            </SelectionTrack>
          </section>

          </div>

          {/* SPIELERNAMEN */}

          <section className="lobby-section lobby-roster" aria-label="Spielernamen">
          <h2 className="lobby-section-label">Spielernamen <span className="lobby-optional">optional</span></h2>
          <div ref={playerFieldsRef} className="quiz-entry-step lobby-player-list">
            {Array.from({ length: count }).map(
              (_, i) => (
                <div key={i} className="quiz-player-entry text-left" style={{ "--lobby-player-color": playerColors[i] } as CSSProperties}>
                  <div className="lobby-player-row candidate-card">
                    <button type="button" className="candidate-color-control" aria-label={`Farbe für Spieler ${i+1}: ${PLAYER_PALETTE.find(p=>p.color===playerColors[i])?.name ?? 'Nicht ausgewählt'}`} title="Spielerfarbe ändern" aria-expanded={colorPicker===i} onClick={()=>setColorPicker(colorPicker===i?null:i)}>
                      <PlayerColorArt index={i} animated={animatePlayerArt} />
                      <span className="candidate-number" aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
                      <ChevronDown className="candidate-color-chevron" aria-hidden="true" />
                    </button>
                    <div className="lobby-player-name candidate-name">
                      <Label htmlFor={`p${i}`} className="lobby-player-label candidate-label">Spieler {i+1}</Label>
                      <div className="candidate-input-wrap">
                        <Input
                          id={`p${i}`}
                          value={names[i]}
                          onChange={(e) => updateName(i, e.target.value)}
                          placeholder="Name eingeben"
                          className="lobby-player-input candidate-input" data-filled={!!names[i]?.trim() || undefined}
                        />
                        <Pencil className="candidate-edit-icon" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                  {colorPicker===i && <fieldset className="lobby-color-palette mt-3 rounded-xl border border-white/10 bg-background/70 p-3"><legend className="px-1 text-xs text-muted-foreground">Farbe auswählen · belegte Farben sind gesperrt</legend>
                    <div className="grid grid-cols-4 gap-2">{PLAYER_PALETTE.map(p=>{const used=playerColors.slice(0,count).some((c,j)=>j!==i&&c===p.color);return <button key={p.color} type="button" disabled={used} aria-label={`${p.name}${used?' (bereits vergeben)':''}`} aria-pressed={playerColors[i]===p.color} title={p.name} onClick={()=>chooseColor(i,p.color)} className="flex flex-col items-center gap-1 rounded-lg p-1.5 border border-transparent aria-pressed:border-white/70 disabled:opacity-25 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-primary">
                      <span className="quiz-color-gem h-7 w-7 rounded-full border border-white/30 flex items-center justify-center text-slate-950 text-sm font-bold" style={{backgroundColor:p.color}}>{used?'×':playerColors[i]===p.color?'✓':''}</span><span className="text-[10px]">{p.name}</span>
                    </button>;})}</div>
                  </fieldset>}
                </div>
              )
            )}
          </div>
          </section>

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
                  <Button type="button" variant="outline" disabled={preparingPhone || launchInProgress}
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

          <div className="lobby-launch-area">
            <div className="lobby-round-summary" aria-label="Spielübersicht">
              <span><strong>{count}</strong><span>Spieler</span></span>
              <span><strong>{catCount}</strong><span>{catCount === 1 ? "Kategorie" : "Kategorien"}</span></span>
              <span><strong>{catCount * questionRows}</strong><span>Fragen</span></span>
            </div>
          <Button
            onClick={handleStart}
            disabled={launchInProgress}
            size="lg"
            className={`quiz-entry-cta quiz-action lobby-start-button w-full font-display uppercase${launchClass}`}
          >
            {classicHome && <ClassicLaunchMaterial />}
            <Play className="h-5 w-5" aria-hidden="true" /> Spiel starten
          </Button>
          </div>
          </>}
          </div>
          {switchBusy && <div className="quiz-switch-curtain" role={switchError ? "alert" : "status"}>
            <div className="quiz-switch-message">
              {switchError ? <><p className="font-display text-lg">Quiz nicht verfügbar</p><p className="mt-2 text-sm text-muted-foreground">{switchError}</p><Button type="button" variant="outline" className="mt-4 rounded-xl" onClick={onRetryQuiz}>Erneut versuchen</Button></> : <><p className="font-display text-xl sm:text-2xl text-foreground">Quiz wird geladen</p><div className="quiz-prelude-line mx-auto mt-4" aria-hidden="true" /></>}
            </div>
          </div>}
          </div>
          {experimental && <Spacecraft quiz={displayedQuiz} />}
        </div>
        <div className="quiz-entry-footer">{footer}</div>
      </div>
    </div>
  );
}
