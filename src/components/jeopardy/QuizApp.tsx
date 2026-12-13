import { privateQuizExtrasEnabled } from "@/lib/quiz-features";
import { readUpdateSelection } from "@/lib/app-version-update";
import { readQuizSavedGames, writeSavedGame, deleteSavedGame, gameStorageKey, type GameBoard, type SavedGame } from "@/lib/saved-game";
import { FullscreenButton } from "./FullscreenButton";
import { ConfirmResetDialog } from "./ConfirmResetDialog";
import { BonusHostRound } from "./BonusHostRound";
import { BenniClipPlayer } from "./BenniClipControls";
import { supabase } from "@/lib/supabase";
import { unlockBenniAudio } from "@/lib/benni-audio";
import { drawBenniClip, loadGlobalBenniClips, mergeBenniClipLists, readBenniClips, recordBenniClip, type BenniClip } from "@/lib/benni-clips";
import {
  acknowledgeTvCommand, configureTvRemote, heartbeatTvHost, prepareBonusSession,
  readBonusHost, readTvHost, type BonusSession,
} from "@/lib/bonus-pass-api";
import { readBonusSettings, bonusMilestone, bonusQuestionError } from "@/lib/bonus-rounds";
import { ensureCategoryCount, ensureQuestionRows, MAX_CATEGORIES } from "@/lib/quiz-repository";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import { Link } from "@tanstack/react-router";
import { CreateQuiz } from "./CreateQuiz";
import { StartScreen } from "@/components/jeopardy/StartScreen";
import { Board } from "@/components/jeopardy/Board";
import { useGameStartAnimation, type CandidateOrigin } from "./GameStartSequence";
import { readPlayerPreferences, normalizeColors } from "@/lib/player-preferences";
import { QuestionModal } from "@/components/jeopardy/QuestionModal";
import {
  ScoreBoard,
  type ScorePopup,
} from "@/components/jeopardy/ScoreBoard";
import {
  GameStats,
  type PlayerStats,
} from "@/components/jeopardy/GameStats";
import { Editor } from "@/components/jeopardy/Editor";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { SOUNDTRACKS, getSoundtrack, QuizLoopAudio, type SoundtrackId } from "@/lib/quiz-loop-audio";
import {
  Music,
  VolumeX,
  Check,
  Pencil,
  SlidersHorizontal,
  Dices,
  BarChart3,
} from "lucide-react";
import { nextRound, type FormatRound, type RoundAction, type FormatAttempt } from "@/lib/question-formats";
import { DEFAULT_QUESTION_ROWS, defaultQuestionValue, type QuestionResult } from "@/lib/jeopardy-data";
import { useCategories } from "@/lib/use-categories";
interface Player {
  color: string;
  name: string;
  score: number;
}
interface Active {
  category: number;
  question: number;
}
type Screen = "start" | "game" | "editor";
function makeAnswered(
  categoryCount: number,
  questionCount: number
) {
  return Array.from({ length: categoryCount }, () =>
    Array.from({ length: questionCount }, () => false)
  );
}
function makePlayerStats(count: number): PlayerStats[] {
  return Array.from({ length: count }, () => ({
    mainCorrect: 0,
    mainWrong: 0,
    pointsWon: 0,
    pointsLost: 0,
    highestScore: 0,
    biggestGain: 0,
    biggestLoss: 0,
    leadershipChanges: 0,
  }));
}
function getSoleLeaderIndex(
  players: Player[]
): number | null {
  if (players.length === 0) return null;
  const highestScore = Math.max(
    ...players.map((player) => player.score)
  );
  const leaders = players
    .map((player, index) => ({
      index,
      score: player.score,
    }))
    .filter(
      (player) => player.score === highestScore
    );
  if (leaders.length !== 1) {
    return null;
  }
  return leaders[0].index;
}
export function QuizApp({ customId, editInitially = false }: { customId?: string; editInitially?: boolean }) {
  const [gameEntering, setGameEntering] = useState(false);
  // Browsers require a local gesture before amplified Web Audio can play.
  // The host's first interaction (e.g. starting a quiz) unlocks it for phone triggers.
  useEffect(() => {
    if (!privateQuizExtrasEnabled) return;
    window.addEventListener("pointerdown", unlockBenniAudio, { once: true });
    window.addEventListener("keydown", unlockBenniAudio, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockBenniAudio);
      window.removeEventListener("keydown", unlockBenniAudio);
    };
  }, []);
  const candidateOrigins = useRef<CandidateOrigin[]>([]);
  const gameStageRef = useGameStartAnimation(gameEntering, setGameEntering, candidateOrigins);
  const ambientEventRef = useRef<HTMLDivElement>(null);

  const pulseBackground = (color: string, x = 50, y = 50) => {
    const glow = ambientEventRef.current;
    if (!glow || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    glow.style.setProperty("--quiz-pulse-x", `${x}%`);
    glow.style.setProperty("--quiz-pulse-y", `${y}%`);
    glow.style.setProperty("--quiz-pulse-color", color);
    gsap.killTweensOf(glow);
    gsap.timeline()
      .fromTo(glow, { opacity: 0 }, { opacity: 0.7, duration: 0.22, ease: "power2.out" })
      .to(glow, { opacity: 0, duration: 0.75, ease: "power2.inOut" });
  };

  const {
    categories: allCategories,
    editorTarget, editorSource, applySaved,
    meta,
    loading,
    loadError,
    quizSlot,
    loadedSlot,
    loadQuiz,
  } = useCategories(customId);
  // Normale Hintergrundmusik
  const audioRef = useRef<QuizLoopAudio | null>(null);
  // Einmaliger 10-Sekunden-Final-Sound
  const finalAudioRef =
    useRef<HTMLAudioElement | null>(null);
  // Spannungsmusik während der letzten Frage
  const tenseAudioRef =
    useRef<HTMLAudioElement | null>(null);
  const leaderRef =
    useRef<number | null>(null);
  const randomTimerRef = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);
  const popupTimerRef = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);
  const sealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popupIdRef = useRef(0);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [selectedSoundtrack, setSelectedSoundtrack] = useState<SoundtrackId>("calm");
  const [musicError, setMusicError] = useState<string | null>(null);
  useEffect(() => {
    try { setSelectedSoundtrack(getSoundtrack(localStorage.getItem("quiz-soundtrack")).id); } catch { /* storage unavailable */ }
  }, []);
  const [musicVolume, setMusicVolume] =
    useState(0.3);
  const [showVolume, setShowVolume] =
    useState(false);
  const [
    isRandomizing,
    setIsRandomizing,
  ] = useState(false);
  const [
    highlightedQuestion,
    setHighlightedQuestion,
  ] = useState<Active | null>(null);
  const [gameStats, setGameStats] =
    useState<PlayerStats[]>([]);
  const [showStats, setShowStats] =
    useState(false);
  const [scorePopups, setScorePopups] =
    useState<ScorePopup[]>([]);
  const [sealingQuestion, setSealingQuestion] = useState<Active | null>(null);
  const playBackground = (audio: QuizLoopAudio) => {
    void audio.play().catch(error => {
      if (audioRef.current !== audio) return;
      console.error("Hintergrundmusik konnte nicht abgespielt werden:", error);
      setMusicPlaying(false);
      setMusicError("Musik konnte nicht geladen werden. Bitte erneut versuchen.");
    });
  };
  const turnMusicOff = () => {
    audioRef.current?.dispose();
    audioRef.current = null;
    tenseAudioRef.current?.pause();
    setMusicPlaying(false);
    setMusicError(null);
  };
  const selectSoundtrack = (id: SoundtrackId) => {
    if (musicPlaying && selectedSoundtrack === id && audioRef.current) return;
    audioRef.current?.dispose();
    const audio = new QuizLoopAudio(getSoundtrack(id));
    audio.volume = musicVolume;
    audioRef.current = audio;
    setSelectedSoundtrack(id);
    setMusicError(null);
    setMusicPlaying(true);
    try { localStorage.setItem("quiz-soundtrack", id); } catch { /* storage unavailable */ }
    // A final-question override keeps priority; the chosen soundtrack resumes afterwards.
    if (tenseAudioRef.current) {
      tenseAudioRef.current.volume = musicVolume;
      void tenseAudioRef.current.play().catch(error => {
        if (audioRef.current !== audio) return;
        console.error("Spannungsmusik konnte nicht abgespielt werden:", error);
        setMusicPlaying(false);
        setMusicError("Musik konnte nicht gestartet werden. Bitte erneut versuchen.");
      });
    } else {
      playBackground(audio);
    }
  };
  const changeMusicVolume = (
    volume: number
  ) => {
    setMusicVolume(volume);
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
    if (tenseAudioRef.current) {
      tenseAudioRef.current.volume =
        volume;
    }
  };
  const stopFinalQuestionAudio = (
    resumeBackground = true
  ) => {
    if (finalAudioRef.current) {
      finalAudioRef.current.pause();
      finalAudioRef.current.currentTime = 0;
      finalAudioRef.current = null;
    }
    if (tenseAudioRef.current) {
      tenseAudioRef.current.pause();
      tenseAudioRef.current.currentTime = 0;
      tenseAudioRef.current = null;
    }
    if (
      resumeBackground &&
      musicPlaying &&
      audioRef.current
    ) {
      audioRef.current.volume =
        musicVolume;
      playBackground(audioRef.current);
    }
  };
  const playFinalQuestionAudio = () => {
    // Falls aus irgendeinem Grund noch Boss-Audio läuft:
    stopFinalQuestionAudio(false);
    // Normale Musik bleibt an ihrer aktuellen Stelle stehen.
    if (audioRef.current) {
      audioRef.current.pause();
    }
    // 10-Sekunden-Final-Sound
    const finalSound = new Audio(
      "/sounds/Sound_Effects/Final.mp3"
    );
    finalSound.volume = 0.4;
    finalAudioRef.current = finalSound;
    finalSound.onended = () => {
      if (
        finalAudioRef.current ===
        finalSound
      ) {
        finalAudioRef.current = null;
      }
    };
    finalSound
      .play()
      .catch((error) => {
        console.error(
          "Final-Sound konnte nicht abgespielt werden:",
          error
        );
        if (
          finalAudioRef.current ===
          finalSound
        ) {
          finalAudioRef.current = null;
        }
      });
    // Tense ersetzt nur dann die Hintergrundmusik,
    // wenn der Nutzer die Musik überhaupt eingeschaltet hat.
    if (musicPlaying) {
      const tenseMusic = new Audio(
        "/music/Tense.mp3"
      );
      tenseMusic.loop = true;
      tenseMusic.volume = musicVolume;
      tenseAudioRef.current =
        tenseMusic;
      tenseMusic
        .play()
        .catch((error) => {
          console.error(
            "Tense-Musik konnte nicht abgespielt werden:",
            error
          );
          if (
            tenseAudioRef.current ===
            tenseMusic
          ) {
            tenseAudioRef.current = null;
          }
        });
    }
  };
  const [screen, setScreen] =
    useState<Screen>(editInitially ? "editor" : "start");
  const [testSession, setTestSession] = useState(false);
  const [gameBoard, setGameBoard] = useState<GameBoard | null>(null);
  const [savedGames, setSavedGames] = useState<Record<string, SavedGame> | null>(null);
  const [saveListFailed, setSaveListFailed] = useState(false);
  const [saveListRetry, setSaveListRetry] = useState(0);
  const pendingGameSave = useRef<Promise<boolean>>(Promise.resolve(true));
  const [saveGameError, setSaveGameError] = useState("");
  const [endingGame, setEndingGame] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [lobbyResetTarget, setLobbyResetTarget] = useState<SavedGame | null>(null);
  const endingGameRef = useRef(false);
  const storageKey = gameStorageKey(customId, gameBoard?.slot ?? quizSlot);
  const selectedSave = savedGames?.[gameStorageKey(customId, quizSlot)];
  const [lastEditorCategory, setLastEditorCategory] = useState(0);
  const [players, setPlayers] =
    useState<Player[]>([]);
  const [turnPlayerIndex, setTurnPlayerIndex] = useState(0);
  const [
    activeCategoryCount,
    setActiveCategoryCount,
  ] = useState(
    6
  );
  useEffect(() => {
    const selection = readUpdateSelection();
    if (selection) {
      setActiveCategoryCount(selection.categoryCount);
    }
  }, []);
  const questionRows: 5 | 6 = screen === "game" && gameBoard ? gameBoard.rows : editorSource?.data.questionRows === 6 ? 6 : 5;
  const bonusConfig = readBonusSettings(privateQuizExtrasEnabled ? (screen === "game" && gameBoard ? gameBoard.bonus : editorSource?.data.bonus) : undefined);
  // Benni-TV is a shared library: videos uploaded in Quiz 1 also work in Quiz 4.
  // Refetch after editor saves and quiz switches; a late response cannot overwrite a newer quiz.
  const libraryKey = editorSource ? `${editorSource.id}:${editorSource.updated_at ?? ""}` : "";
  const [sharedBenniLibrary, setSharedBenniLibrary] = useState<{key:string;clips:BenniClip[]} | null>(null);
  useEffect(() => {
    if (!privateQuizExtrasEnabled || !libraryKey) return;
    let alive = true;
    void loadGlobalBenniClips()
      .then(clips => { if (alive) setSharedBenniLibrary({key:libraryKey,clips}); })
      .catch(error => console.error("Globale Benni-TV-Mediathek:", error));
    return () => { alive = false; };
  }, [libraryKey]);
  const globalLibraryReady = sharedBenniLibrary?.key === libraryKey;
  const benniClips = mergeBenniClipLists(
    readBenniClips(editorSource?.data.benniClips),
    globalLibraryReady ? sharedBenniLibrary.clips : [],
  );
  const tvClipSignature = JSON.stringify(benniClips.map(clip => ({id:clip.id,title:clip.title})));
  const categories = useMemo(
    () => screen === "game" && gameBoard ? gameBoard.categories : ensureQuestionRows(ensureCategoryCount(allCategories,activeCategoryCount),questionRows).slice(0, activeCategoryCount),
    [allCategories, activeCategoryCount, questionRows, screen, gameBoard]
  );
  const [answered, setAnswered] =
    useState<boolean[][]>(() =>
      makeAnswered(
        activeCategoryCount,
        DEFAULT_QUESTION_ROWS
      )
    );
  const [formatRounds,setFormatRounds]=useState<Record<string,FormatRound>>({});
  const [results, setResults] = useState<Record<string, QuestionResult>>({});
  const [finishedBonuses, setFinishedBonuses] = useState<number[]>([]);
  const [preparedBonus, setPreparedBonus] = useState<{session: BonusSession; roster: string; quizId: string} | null>(() => {
    if (!privateQuizExtrasEnabled || typeof window === "undefined") return null;
    try {
      const raw = window.sessionStorage.getItem("quiz-bonus-phone");
      if (!raw) return null;
      const saved = JSON.parse(raw);
      return saved?.session?.id && saved?.session?.hostToken && saved?.session?.code &&
        typeof saved.roster === "string" && typeof saved.quizId === "string" ? saved : null;
    } catch { return null; }
  });
  const [phoneOnline, setPhoneOnline] = useState(false);
  // Keep the phone's buttons in sync with the editor's clip titles; no media URLs are exposed.
  useEffect(() => {
    if (!privateQuizExtrasEnabled || !preparedBonus || !globalLibraryReady) return;
    void configureTvRemote(preparedBonus.session, JSON.parse(tvClipSignature))
      .catch(error => console.error("Benni-TV konnte nicht mit dem Handy synchronisiert werden:", error));
  }, [preparedBonus?.session.id, editorSource?.id, tvClipSignature, globalLibraryReady]);
  useEffect(() => {
    if (!privateQuizExtrasEnabled) return;
    try {
      if (preparedBonus) window.sessionStorage.setItem("quiz-bonus-phone", JSON.stringify(preparedBonus));
      else window.sessionStorage.removeItem("quiz-bonus-phone");
    } catch { /* Private browsing may restrict session storage. */ }
  }, [preparedBonus]);
  useEffect(() => {
    if (!privateQuizExtrasEnabled || !preparedBonus) { setPhoneOnline(false); return; }
    let active = true;
    const poll = async () => {
      try {
        const result = await readBonusHost(preparedBonus.session);
        if (active) setPhoneOnline(result.phoneOnline === true);
      } catch (e) {
        if (!active) return;
        setPhoneOnline(false);
        // A truly expired pairing can be recreated before the quiz starts.
        if (e instanceof Error && /abgelaufen|nicht gefunden/i.test(e.message)) {
          setPreparedBonus(existing => existing?.session.id === preparedBonus.session.id ? null : existing);
        }
      }
    };
    void poll();
    const timer = window.setInterval(poll, 3000);
    return () => { active = false; window.clearInterval(timer); };
  }, [preparedBonus]);
  const [activeBonus, setActiveBonus] = useState<number | null>(null);
  const [active, setActive] =
    useState<Active | null>(null);
  const activeKey = active ? `${active.category}:${active.question}` : null;
  const dispatchRound = useCallback((action: RoundAction) => {
    if (activeKey === null) return;
    setFormatRounds(previous => {
      const before = previous[activeKey] ?? {};
      const after = nextRound(before, action);
      return before === after ? previous : { ...previous, [activeKey]: after };
    });
  }, [activeKey]);
  const answeredCount = answered.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  const totalQuestions = categories.length * questionRows;
  const nextBonus = bonusConfig.enabled ? bonusConfig.rounds.findIndex((round, index) =>
    !finishedBonuses.includes(index) && !bonusQuestionError(round) &&
    answeredCount >= bonusMilestone(index, totalQuestions, bonusConfig)) : -1;
  const allAnswered = useMemo(
    () =>
      answered.every((row) =>
        row.every(Boolean)
      ),
    [answered]
  );
  const revealOrigin = useRef({ x: 0, y: 8 });
  const ceremonyPlayed = useRef(false);
  const [ceremonyOpen, setCeremonyOpen] = useState(false);
  const [activeBenniClip, setActiveBenniClip] = useState<BenniClip | null>(null);

  // Opening the site always shows the quiz selector, not a forced resume.
  useEffect(() => {
    if (screen !== "start") return;
    let alive = true;
    setSaveListFailed(false);
    void readQuizSavedGames(customId).then(games => {
      if (!alive) return;
      setSavedGames(games);
      setSaveGameError("");
    }).catch(() => {
      if (!alive) return;
      setSaveListFailed(true);
      setSaveGameError("Spielstände konnten nicht geladen werden. Bitte erneut versuchen.");
    });
    return () => { alive = false; };
  }, [screen, customId, saveListRetry]);

  const resumeSavedGame = (saved: SavedGame) => {
    setTestSession(false);
    setGameBoard(saved.board);
    setActiveCategoryCount(saved.board.categories.length);
    setPlayers(saved.players);
    // Older saves did not track turns. Reconstruct the default rotation.
    setTurnPlayerIndex(saved.turnPlayerIndex ?? (saved.answered.flat().filter(Boolean).length % saved.players.length));
    setAnswered(saved.answered);
    setResults(saved.results);
    setFormatRounds(saved.formatRounds);
    setGameStats(saved.stats);
    setFinishedBonuses(saved.finishedBonuses);
    setActive(saved.active);
    setActiveBonus(null);
    setShowStats(saved.showStats);
    setHighlightedQuestion(null);
    setIsRandomizing(false);
    setScorePopups([]);
    setSealingQuestion(null);
    setGameEntering(false);
    setCeremonyOpen(false);
    leaderRef.current = getSoleLeaderIndex(saved.players);
    ceremonyPlayed.current = saved.ceremonyPlayed;
    setScreen("game");
  };

  const makeGameSnapshot = (): SavedGame => ({
    version: 1, board: gameBoard!, players, answered, results, formatRounds, turnPlayerIndex,
    stats: gameStats, finishedBonuses, active, showStats, ceremonyPlayed: ceremonyPlayed.current,
  });

  // Save the whole committed round under the board's own immutable quiz slot.
  useLayoutEffect(() => {
    if (screen !== "game" || testSession || !gameBoard || endingGameRef.current) return;
    let alive = true;
    const snapshot = makeGameSnapshot();
    pendingGameSave.current = writeSavedGame(storageKey, snapshot).then(() => {
      if (alive) setSaveGameError("");
      return true;
    }).catch(() => {
      if (alive) setSaveGameError("Spielstand konnte nicht gespeichert werden. Bitte lasse das Fenster geöffnet.");
      return false;
    });
    return () => { alive = false; };
  }, [screen, testSession, gameBoard, storageKey, players, answered, results, formatRounds, gameStats, finishedBonuses, active, showStats, ceremonyOpen, turnPlayerIndex]);
  // Always reattach the host after a quiz question or video overlay closes.
  const [tvHostRecoveryTick, setTvHostRecoveryTick] = useState(0);
  const benniHistory = useRef<string[]>([]);
  const pausedForBenni = useRef<(HTMLAudioElement | QuizLoopAudio)[]>([]);
  const remoteTvCommand = useRef<{session:BonusSession;seq:number}|null>(null);
  const closeBenniClip = useCallback(() => {
    const remote = remoteTvCommand.current;
    remoteTvCommand.current = null;
    if (remote) void acknowledgeTvCommand(remote.session, remote.seq, "done")
      .catch(error => console.error("Benni-TV Abschluss konnte nicht bestätigt werden:", error));
    setActiveBenniClip(null);
    setTvHostRecoveryTick(tick => tick + 1);
    // Return to the exact quiz music state that was playing before the clip.
    const toResume = pausedForBenni.current;
    pausedForBenni.current = [];
    for (const audio of toResume) {
      if ([audioRef.current, tenseAudioRef.current, finalAudioRef.current].includes(audio)) {
        void audio.play().catch(() => {});
      }
    }
  }, []);
  const playBenniClip = (clip: BenniClip) => {
    if (!privateQuizExtrasEnabled || activeBenniClip) return;
    pausedForBenni.current = [audioRef.current, tenseAudioRef.current, finalAudioRef.current]
      .filter((audio): audio is HTMLAudioElement | QuizLoopAudio => !!audio && !audio.paused);
    pausedForBenni.current.forEach(audio => audio.pause());
    benniHistory.current = recordBenniClip(benniHistory.current, clip.id);
    setActiveBenniClip(clip);
  };
  const screenStateRef = useRef(screen);
  const questionOpenRef = useRef(false);
  const activeBonusRef = useRef(false);
  const playbackBusyRef = useRef(false);
  screenStateRef.current = screen;
  questionOpenRef.current = active !== null;
  activeBonusRef.current = activeBonus !== null;
  playbackBusyRef.current = !!activeBenniClip || isRandomizing || showStats || ceremonyOpen || gameEntering;
  const playRemoteRef = useRef<(id:string)=>boolean>(()=>false);
  playRemoteRef.current = (clipId: string) => {
    if (!privateQuizExtrasEnabled || screen === "editor" || active !== null || activeBonus !== null || activeBenniClip ||
        isRandomizing || showStats || ceremonyOpen || gameEntering) return false;
    if (clipId === "__random__") {
      const drawn = drawBenniClip(benniClips, benniHistory.current);
      if (!drawn) return false;
      benniHistory.current = drawn.playedIds;
      playBenniClip(drawn.clip);
      return true;
    }
    const clip = benniClips.find(c => c.id === clipId);
    if (!clip) return false;
    playBenniClip(clip);
    return true;
  };

  // The paired laptop polls lightweight commands; the phone never loads the video itself.
  useEffect(() => {
    if (!privateQuizExtrasEnabled || !preparedBonus) return;
    const session = preparedBonus.session;
    let alive = true;
    let checking = false;

    // The phone may be paired to an older session. Only this live host
    // refreshes the current session's heartbeat, making stale QR codes visible.
    const heartbeat = async () => {
      if (!alive) return;
      try {
        const valid = await heartbeatTvHost(session);
        if (alive && !valid) console.warn("Benni-TV: Verbindung abgelaufen. Bitte Handy neu koppeln.");
      } catch (error) {
        if (alive) console.error("Benni-TV Host-Heartbeat:", error);
      }
    };

    const poll = async () => {
      if (!alive || checking) return;
      checking = true;
      try {
        const command = await readTvHost(session);
        if (!alive || command.status !== "pending" || !command.clipId) return;
        // Discard stale clicks rather than playing them unexpectedly on reconnect.
        if (command.requestedAt && Date.now() - Date.parse(command.requestedAt) > 45_000) {
          if (await acknowledgeTvCommand(session, command.seq, "start")) {
            await acknowledgeTvCommand(session, command.seq, "done");
          }
          return;
        }
        // Keep fresh requests queued until the quiz can safely show the video.
        const playbackAllowed = playRemoteRef.current;
        // Attempt to play only after the host successfully claims this command.
        if (screenStateRef.current === "editor" || questionOpenRef.current ||
            activeBonusRef.current || playbackBusyRef.current) return;
        if (!(await acknowledgeTvCommand(session, command.seq, "start"))) return;
        if (!alive) {
          await acknowledgeTvCommand(session, command.seq, "done");
          return;
        }
        remoteTvCommand.current = {session, seq:command.seq};
        const played = playbackAllowed(command.clipId);
        if (!played) {
          remoteTvCommand.current = null;
          await acknowledgeTvCommand(session, command.seq, "done");
        }
      } catch (error) {
        if (alive) console.error("Benni-TV Fernsteuerung:", error);
      } finally {
        checking = false;
      }
    };
    // Realtime delivers a wake-up signal immediately after the phone's
    // authenticated RPC. Polling remains the durable fallback on reconnect.
    const channel = supabase.channel(`benni-tv:${session.code}`)
      .on("broadcast", { event: "request" }, () => { void poll(); })
      .subscribe();

    void heartbeat();
    void poll();
    const heartbeatTimer = window.setInterval(() => void heartbeat(), 4500);
    const pollTimer = window.setInterval(() => void poll(), 1250);
    const onWake = () => { void heartbeat(); void poll(); };
    // Browser timer throttling must not make a live quiz look offline.
    // Every local host interaction gives the TV connection an immediate kick.
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("pointerdown", onWake);
    window.addEventListener("keydown", onWake);
    return () => {
      alive = false;
      window.clearInterval(heartbeatTimer);
      window.clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("pointerdown", onWake);
      window.removeEventListener("keydown", onWake);
      void supabase.removeChannel(channel);
    };
  }, [preparedBonus?.session.id, tvHostRecoveryTick]);

  useEffect(() => {
    if (screen !== "game" || !allAnswered || players.length === 0 || active || activeBonus !== null || showStats || ceremonyPlayed.current || endingGame || gameEntering) return;
    // Let the final score settle and do not interrupt a pending bonus round.
    if (privateQuizExtrasEnabled && nextBonus >= 0) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => {
      ceremonyPlayed.current = true;
      setCeremonyOpen(!reducedMotion);
      setShowStats(true);
    }, reducedMotion ? 0 : 850);
    return () => window.clearTimeout(timer);
  }, [screen, allAnswered, players.length, active, activeBonus, nextBonus, showStats, endingGame, gameEntering]);
  const renderMusicControls = () => (
    <div className="relative flex items-center gap-2">
      <Popover onOpenChange={open => { if (open) setShowVolume(false); }}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            aria-label="Hintergrundmusik auswählen"
            title={musicPlaying ? "Musik: " + getSoundtrack(selectedSoundtrack).name : "Hintergrundmusik auswählen"}
            className={`h-11 w-11 rounded-full border-primary/50 backdrop-blur-md transition-all duration-300 ${
              musicPlaying
                ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:bg-primary/90"
                : "bg-background/70 text-primary hover:bg-primary hover:text-primary-foreground"
            }`}
          >
            <Music className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={10}
          className="z-[80] w-[280px] max-w-[calc(100vw-24px)] rounded-2xl border-white/15 bg-[#1d1935] p-2 text-[#f4efff] shadow-xl shadow-black/30"
          aria-label="Hintergrundmusik"
        >
          <div className="px-3 pb-2 pt-2">
            <h2 className="text-sm font-semibold">Soundtrack</h2>
            <p className="mt-1 text-xs text-[#b8b0d0]">Hintergrundmusik auswählen</p>
          </div>
          <div className="space-y-1">
            {SOUNDTRACKS.map(track => {
              const active = musicPlaying && selectedSoundtrack === track.id;
              return (
                <button key={track.id} type="button" onClick={() => selectSoundtrack(track.id)}
                  aria-pressed={active}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                    active ? "border-primary/50 bg-primary/20" : "border-transparent hover:bg-white/10"
                  }`}>
                  <Music className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{track.name}</span>
                    <span className="block text-xs text-[#b8b0d0]">{track.description}{!musicPlaying && selectedSoundtrack === track.id ? " · zuletzt gewählt" : ""}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          <div className="mx-2 my-1.5 border-t border-white/10" />
          <button type="button" onClick={turnMusicOff} aria-pressed={!musicPlaying}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <VolumeX className="h-4 w-4 shrink-0 text-[#b8b0d0]" aria-hidden="true" />
            <span className="flex-1">Musik aus</span>
            {!musicPlaying && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
          </button>
          {musicError && <p role="alert" className="px-3 pb-2 text-xs text-red-300">{musicError}</p>}
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon"
        onClick={() =>
          setShowVolume(
            (prev) => !prev
          )
        }
        className={`h-11 w-11 rounded-full border-primary/50 backdrop-blur-md transition-all duration-300 ${
          showVolume
            ? "bg-primary text-primary-foreground"
            : "bg-background/70 text-primary hover:bg-primary hover:text-primary-foreground"
        }`}
        aria-label="Lautstärke"
        aria-expanded={showVolume}
        title="Lautstärke"
      >
        <SlidersHorizontal className="h-5 w-5" />
      </Button>
      {showVolume && (
        <div className="absolute right-0 top-full z-[60] mt-2 flex items-center gap-2 glass px-3 py-2 rounded-2xl border border-white/10 backdrop-blur-md">
          <input
            type="range"
            aria-label="Musiklautstärke"
            min="0"
            max="1"
            step="0.05"
            value={musicVolume}
            onChange={(e) =>
              changeMusicVolume(
                Number(e.target.value)
              )
            }
            className="w-24 md:w-32 cursor-pointer"
          />
          <span className="text-xs text-muted-foreground w-9 text-right">
            {Math.round(
              musicVolume * 100
            )}
            %
          </span>
        </div>
      )}
    </div>
  );
  useEffect(() => () => {
    audioRef.current?.dispose();
    audioRef.current = null;
    for (const ref of [finalAudioRef, tenseAudioRef]) {
      ref.current?.pause();
      if (ref.current) ref.current.src = '';
    }
    for (const ref of [randomTimerRef, popupTimerRef, sealTimerRef]) {
      if (ref.current) clearTimeout(ref.current);
    }
  }, []);
  const launchGame = (
    names: string[],
    catCount: number,
    colors: string[],
    rows: 5 | 6 = questionRows,
    fromEditor = false,
  ) => {
    if (!fromEditor && (!savedGames || saveListFailed || selectedSave)) return;
    setTestSession(fromEditor);
    setTurnPlayerIndex(0);
    setGameBoard({
      quizId: editorSource!.id, slot: quizSlot, title: meta.title, rows,
      categories: ensureQuestionRows(ensureCategoryCount(allCategories, catCount), rows).slice(0, catCount),
      bonus: editorSource?.data.bonus,
    });
    setActive(null);
    // Benni-TV belongs to the host screen, not to a particular quiz.
    // Keep the same phone session through quiz switches and new games.
    // Bonus rounds separately verify that the paired player roster matches.
            stopFinalQuestionAudio(false);
            setPlayers(
              names.map((name, index) => ({
                name,
                color: colors[index],
                score: 0,
              }))
            );
            setGameStats(
              makePlayerStats(
                names.length
              )
            );
            setActiveCategoryCount(
              catCount
            );
            setResults({});
            setFormatRounds({});
            setFinishedBonuses([]);
            setActiveBonus(null);
            setActiveBenniClip(null);
            benniHistory.current = [];
            setAnswered(
              makeAnswered(
                catCount,
                rows
              )
            );
            leaderRef.current = null;
            ceremonyPlayed.current = false;
            setCeremonyOpen(false);
            setHighlightedQuestion(null);
            setIsRandomizing(false);
            setShowStats(false);
            setScorePopups([]);
            setSealingQuestion(null);
            if (sealTimerRef.current) {
              clearTimeout(sealTimerRef.current);
              sealTimerRef.current = null;
            }
            if (
              randomTimerRef.current
            ) {
              clearTimeout(
                randomTimerRef.current
              );
              randomTimerRef.current =
                null;
            }
            if (
              popupTimerRef.current
            ) {
              clearTimeout(
                popupTimerRef.current
              );
              popupTimerRef.current =
                null;
            }
            setGameEntering(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
            setScreen("game");
  };
  const returnToQuizSelection = async () => {
    if (endingGameRef.current || !gameBoard || testSession) return;
    endingGameRef.current = true;
    setEndingGame(true);
    try {
      await pendingGameSave.current;
      await writeSavedGame(storageKey, makeGameSnapshot());
      stopFinalQuestionAudio(false);
      setActive(null);
      setActiveBonus(null);
      setShowStats(false);
      setCeremonyOpen(false);
      setGameEntering(false);
      setGameBoard(null);
      setSavedGames(null);
      setSaveGameError("");
      setScreen("start");
    } catch {
      setSaveGameError("Spielstand konnte nicht gespeichert werden. Bitte versuche es erneut.");
    } finally {
      endingGameRef.current = false;
      setEndingGame(false);
    }
  };
  const requestNewGame = () => {
    if (endingGameRef.current) return;
    setConfirmResetOpen(true);
  };
  // Reset the selected saved quiz directly from the lobby. Capture the target
  // before confirmation so switching quiz slots cannot redirect the deletion.
  const resetLobbySave = async () => {
    if (!lobbyResetTarget || endingGameRef.current || screen !== "start") return;
    const key = gameStorageKey(customId, lobbyResetTarget.board.slot);
    setLobbyResetTarget(null);
    endingGameRef.current = true;
    setEndingGame(true);
    try {
      await pendingGameSave.current;
      await deleteSavedGame(key);
      setSavedGames(current => {
        if (!current) return current;
        const next = { ...current };
        delete next[key];
        return next;
      });
      setSaveGameError("");
    } catch {
      setSaveGameError("Spielstand konnte nicht gelöscht werden. Bitte versuche es erneut.");
    } finally {
      endingGameRef.current = false;
      setEndingGame(false);
    }
  };
  const startNewGame = async () => {
    if (endingGameRef.current) return;
    setConfirmResetOpen(false);
    endingGameRef.current = true;
    setEndingGame(true);
    try {
      if (!testSession) {
        await pendingGameSave.current;
        await deleteSavedGame(storageKey);
      }
      stopFinalQuestionAudio(false);
      setActive(null);
      setActiveBonus(null);
      setShowStats(false);
      setCeremonyOpen(false);
      setGameBoard(null);
      setSavedGames(null);
      setSaveGameError("");
      setScreen("start");
    } catch {
      setSaveGameError("Spielstand konnte nicht gelöscht werden. Bitte versuche es erneut.");
    } finally {
      endingGameRef.current = false;
      setEndingGame(false);
    }
  };
  if (screen === "start" && ((!savedGames && !saveListFailed) || (loadedSlot === null && loading))) return <main className="quiz-stage-prelude min-h-screen flex flex-col items-center justify-center gap-5 p-6 text-center" role="status"><div className="quiz-studio-atmosphere" aria-hidden="true"><span /></div><div className="relative"><p className="quiz-title font-display text-2xl sm:text-3xl tracking-tight">Quiz wird geladen</p><div className="quiz-prelude-line mx-auto mt-5" aria-hidden="true" /></div></main>;
  if (screen === "start" && saveListFailed) return <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center"><p role="alert">{saveGameError}</p><Button onClick={() => { setSaveListFailed(false); setSaveListRetry(n => n + 1); }}>Erneut versuchen</Button></main>;
  if ((loading || loadError) && screen !== "game" && !(screen === "start" && loadedSlot !== null)) return <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
    <h1 className="font-display text-2xl">{loading ? 'Quiz wird geladen …' : 'Quiz konnte nicht geladen werden'}</h1>
    {loadError && <><p role="alert" className="max-w-xl text-muted-foreground">{loadError}</p><Button onClick={() => void loadQuiz(quizSlot)}>Erneut versuchen</Button>
    {!customId && <div className="flex flex-wrap gap-2">{([1,2,3,4] as const).map(slot => <Button key={slot} variant="outline" onClick={() => void loadQuiz(slot)}>Quiz {slot}</Button>)}</div>}
    <Link to="/">Zur Startseite</Link></>}
  </main>;
  if (screen === "editor") {
    return (
      <Editor
        key={editorSource!.id}
        source={editorSource!}
        target={editorTarget}
        categoryCount={activeCategoryCount}
        onCategoryCountChange={setActiveCategoryCount}
        initialCategory={Math.min(lastEditorCategory, Math.max(0, activeCategoryCount-1))}
        onSaved={applySaved}
        onBack={() =>
          { setSavedGames(null); setScreen("start"); }
        }
        onTest={(rows, categoryIndex) => {
          setLastEditorCategory(categoryIndex);
          const prefs = readPlayerPreferences();
          const count = Math.max(1, Math.min(6, prefs.count));
          const names = prefs.names.slice(0,count).map((name,index) =>
            name.trim() || `Spieler ${index+1}`
          );
          const colors = normalizeColors(prefs.colors).slice(0,count);
          launchGame(names, activeCategoryCount, colors, rows, true);
        }}
      />
    );
  }
  if (screen === "start") {
    return (
      <div className="relative">
        {lobbyResetTarget && <ConfirmResetDialog
          open
          quizTitle={lobbyResetTarget.board.title}
          answered={lobbyResetTarget.answered.flat().filter(Boolean).length}
          total={lobbyResetTarget.answered.flat().length}
          testSession={false}
          cancelLabel="Abbrechen"
          onCancel={() => setLobbyResetTarget(null)}
          onConfirm={() => void resetLobbySave()}
        />}
        {endingGame && <div role="status" className="fixed inset-0 z-[1000] flex items-center justify-center bg-background/70 backdrop-blur-sm">Spielstand wird verarbeitet …</div>}
        {saveGameError && <p role="alert" className="fixed bottom-4 left-4 right-4 z-[250] mx-auto max-w-lg rounded-xl border border-amber-400/40 bg-background p-3 text-center text-sm text-amber-200">{saveGameError}</p>}
        <div inert={endingGame || undefined}>
        <StartScreen
          title={meta.title}
          subtitle={meta.subtitle}
          questionRows={questionRows}
          maxCategories={
            customId ? MAX_CATEGORIES : allCategories.length
          }
          selectedCategoryCount={activeCategoryCount}
          onCategoryCountChange={setActiveCategoryCount}
          key={customId ?? "fixed-quizzes"}
          activeQuiz={customId ? undefined : quizSlot}
          displayedQuiz={loadedSlot ?? undefined}
          switchingQuiz={loading}
          switchError={loadError}
          onRetryQuiz={() => void loadQuiz(quizSlot)}
          autoUpdateAllowed={!activeBenniClip && !gameEntering && !loading && !loadError && !lobbyResetTarget && !endingGame}
          footer={<nav aria-label="Quiz verwalten" className="lobby-footer-actions">{!customId && <CreateQuiz />}{customId && <Link to="/">Zur Startseite</Link>}<Link to="/verwaltung">Quiz-Verwaltung</Link></nav>}
          onQuizChange={slot => { if (!endingGameRef.current && (slot !== quizSlot || loadError)) void loadQuiz(slot); }}
          preparedBonus={preparedBonus}
          phoneOnline={phoneOnline}
          onPrepareBonus={privateQuizExtrasEnabled && ((bonusConfig.enabled && bonusConfig.rounds.length > 0) || benniClips.length > 0) && editorSource
            ? async phonePlayers => {
                const session = await prepareBonusSession(editorSource.id, phonePlayers);
                setPreparedBonus({session, roster: JSON.stringify(phonePlayers), quizId: editorSource.id});
              }
            : undefined}
          savedQuizProgress={customId ? {} : Object.fromEntries(([1, 2, 3, 4] as const).flatMap(slot => {
            const save = savedGames?.[gameStorageKey(undefined, slot)];
            return save ? [[slot, { answered: save.answered.flat().filter(Boolean).length, total: save.answered.flat().length }] as const] : [];
          }))}
          savedGame={savedGames?.[gameStorageKey(customId, loadedSlot ?? quizSlot)]}
          onResume={() => { if (!endingGameRef.current && !loading && !loadError && selectedSave) resumeSavedGame(selectedSave); }}
          onResetSavedGame={() => { if (!endingGameRef.current && !loading && !loadError && selectedSave) setLobbyResetTarget(selectedSave); }}
          onStart={(names, count, colors, origins) => { if (!endingGameRef.current && !loading && !loadError && editorSource) { candidateOrigins.current = origins ?? []; launchGame(names, count, colors); } }}
        />
        {privateQuizExtrasEnabled && activeBenniClip && <BenniClipPlayer clip={activeBenniClip} onClose={closeBenniClip} />}
        <div className="quiz-lobby-toolbar fixed top-4 right-4 left-4 flex flex-wrap items-center justify-end gap-2 z-50 pointer-events-none [&>*]:pointer-events-auto">
          <div className="lobby-toolbar-group" role="group" aria-label="Anzeige und Ton">
            <FullscreenButton compact />
            {renderMusicControls()}
          </div>
          <Button
            variant="outline"
            disabled={loading || !!loadError || !editorSource}
            onClick={() =>
              setScreen("editor")
            }
            className="lobby-edit-button border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground"
          >
            <Pencil className="mr-2 h-4 w-4" />
            Fragen bearbeiten
          </Button>
        </div>
        </div>
      </div>
    );
  }
  const activeResult = active ? results[`${active.category}:${active.question}`] : undefined;
  const activeQuestion =
    activeResult?.question ?? (active !== null
      ? categories[
          active.category
        ].questions[
          active.question
        ]
      : null);
  const activeValue =
    active !== null
      ? categories[
          active.category
        ].questions[
          active.question
        ].value ??
        defaultQuestionValue(
          active.question
        )
      : 0;
  const activeCategory =
    active !== null
      ? categories[
          active.category
        ].name
      : "";
  const highStakes = active !== null && !activeResult &&
    activeValue >= Math.max(1, ...categories[active.category].questions.slice(0,questionRows).map(
      (q, index) => q.value ?? defaultQuestionValue(index)
    ));
  const openQuestion = (
    questionToOpen: Active
  ) => {
    const category =
      categories[
        questionToOpen.category
      ];
    const lastQuestionIndex = questionRows - 1;
    const isFinalQuestion =
      questionToOpen.question ===
      lastQuestionIndex;
    if (isFinalQuestion && !answered[questionToOpen.category]?.[questionToOpen.question]) {
      playFinalQuestionAudio();
    } else {
      stopFinalQuestionAudio();
    }
    const cell = document.querySelector<HTMLButtonElement>(`[data-quiz-cell="${questionToOpen.category}-${questionToOpen.question}"]`);
    const rect = cell?.getBoundingClientRect();
    if (rect) {
      pulseBackground("rgba(143,111,245,.35)",
        Math.min(100, Math.max(0, 100 * (rect.left + rect.width / 2) / innerWidth)),
        Math.min(100, Math.max(0, 100 * (rect.top + rect.height / 2) / innerHeight))
      );
      revealOrigin.current = {
        x: Math.min(innerWidth, Math.max(0, rect.left + rect.width / 2)) - innerWidth / 2,
        y: Math.min(innerHeight, Math.max(0, rect.top + rect.height / 2)) - innerHeight / 2,
      };
    } else {
      revealOrigin.current = { x: 0, y: 8 };
    }
    // An unfinished estimate belongs to the player selecting it now.
    // Preserve previously locked attempts and their owners on resume.
    if (category?.questions[questionToOpen.question]?.type === "estimate" &&
        !answered[questionToOpen.category]?.[questionToOpen.question] &&
        players[turnPlayerIndex]) {
      const key = `${questionToOpen.category}:${questionToOpen.question}`;
      setFormatRounds(previous => {
        const before = previous[key] ?? {};
        if (before.locked || before.owner === turnPlayerIndex) return previous;
        return { ...previous, [key]: { ...before, owner: turnPlayerIndex } };
      });
    }
    setActive(questionToOpen);
  };
  const closeQuestion = () => {
    stopFinalQuestionAudio();
    setActive(null);
    setTvHostRecoveryTick(tick => tick + 1);
  };
  const selectRandomQuestion = () => {
    if (isRandomizing) return;
    const availableQuestions: Active[] =
      [];
    answered.forEach(
      (
        row,
        categoryIndex
      ) => {
        row.forEach(
          (
            isAnswered,
            questionIndex
          ) => {
            if (!isAnswered) {
              availableQuestions.push({
                category:
                  categoryIndex,
                question:
                  questionIndex,
              });
            }
          }
        );
      }
    );
    if (
      availableQuestions.length === 0
    ) {
      return;
    }
    setIsRandomizing(true);
    const finalQuestion =
      availableQuestions[
        Math.floor(
          Math.random() *
            availableQuestions.length
        )
      ];
    const delays = [
      70,
      80,
      90,
      100,
      110,
      120,
      140,
      160,
      190,
      230,
      280,
    ];
    let step = 0;
    let previousQuestion:
      | Active
      | null = null;
    const runRoulette = () => {
      const isFinalStep =
        step >= delays.length;
      if (isFinalStep) {
        setHighlightedQuestion(
          finalQuestion
        );
        randomTimerRef.current =
          setTimeout(() => {
            setIsRandomizing(
              false
            );
            setHighlightedQuestion(
              null
            );
            openQuestion(
              finalQuestion
            );
            randomTimerRef.current =
              null;
          }, 600);
        return;
      }
      let randomQuestion =
        availableQuestions[
          Math.floor(
            Math.random() *
              availableQuestions.length
          )
        ];
      if (
        availableQuestions.length >
          1 &&
        previousQuestion
      ) {
        while (
          randomQuestion.category ===
            previousQuestion.category &&
          randomQuestion.question ===
            previousQuestion.question
        ) {
          randomQuestion =
            availableQuestions[
              Math.floor(
                Math.random() *
                  availableQuestions.length
              )
            ];
        }
      }
      previousQuestion =
        randomQuestion;
      setHighlightedQuestion(
        randomQuestion
      );
      randomTimerRef.current =
        setTimeout(() => {
          step++;
          runRoulette();
        }, delays[step]);
    };
    runRoulette();
  };
  const handleResolve = (
    playerIndex: number | null,
    correct: boolean,
    resolvedValue: number = activeValue,
    selectedChoice: number | null = null,
    attempt?: FormatAttempt
  ) => {
    if (!active || answered[active.category]?.[active.question]) return;
    if (playerIndex !== null && activeQuestion?.type === "estimate" && playerIndex !== (players.length === 1 ? 0 : formatRounds[`${active.category}:${active.question}`]?.owner)) return;
    // Bossmusik beenden und normale Hintergrundmusik fortsetzen.
    stopFinalQuestionAudio();
    if (playerIndex !== null) {
      pulseBackground(correct ? (players[playerIndex]?.color || "rgba(134,109,241,.35)") : "rgba(235,111,144,.26)", 50, 26);
    }
    const wrongSounds = [
      {
        path: "/sounds/Wrong/Dummkopf.WAV",
        volume: 1.0,
      },
      {
        path: "/sounds/Wrong/HAHA.WAV",
        volume: 0.5,
      },
      {
        path: "/sounds/Wrong/Homer Simpson Langweilig.mp3",
        volume: 0.4,
      },
      {
        path: "/sounds/Wrong/Homer Simpson Nein!.mp3",
        volume: 1.0,
      },
      {
        path: "/sounds/Wrong/Nein, Nein, Nein, Nein! (Hitler Meme) - Sound Effect for editing.mp3",
        volume: 0.8,
      },
      {
        path: "/sounds/Wrong/zonk.mp3",
        volume: 0.3,
      },
      {
        path: "/sounds/Wrong/Mario Fail.mp3",
        volume: 0.6,
      },
        {
        path: "/sounds/Wrong/son looser.mp3",
        volume: 0.6,
      },
       {
        path: "/sounds/Wrong/Scheisse.mp3",
        volume: 0.6,
      },
       {
        path: "/sounds/Wrong/NeinDochOh.mp3",
        volume: 0.6,
      },
    ];
    const correctSounds = [
      {
        path: "/sounds/Correct/Ja sound effect Hitler.mp3",
        volume: 0.9,
      },
      {
        path: "/sounds/Correct/Who Wants to Be a Millionaire - £100 – £500 Correct Answer [SOUND EFFECT].mp3",
        volume: 0.7,
      },
      {
        path: "/sounds/Correct/Zelda Receive Item - Sound Effect for editing.mp3",
        volume: 0.4,
      },
      {
        path: "/sounds/Correct/Zeldariddle.mp3",
        volume: 0.2,
      },
      {
        path: "/sounds/Correct/Yeah Baby Yea.WAV",
        volume: 1.0,
      },
      {
        path: "/sounds/Correct/Al.WAV",
        volume: 1.0,
      },
    ];
    const soundData = correct
      ? correctSounds[
          Math.floor(
            Math.random() *
              correctSounds.length
          )
        ]
      : wrongSounds[
          Math.floor(
            Math.random() *
              wrongSounds.length
          )
        ];
    const sound =
      new Audio(
        soundData.path
      );
    sound.volume =
      soundData.volume;
    sound
      .play()
      .catch((error) => {
        console.error(
          "Sound konnte nicht abgespielt werden:",
          soundData.path,
          error
        );
      });
    const previousLeader =
      leaderRef.current;
    const scoreChanges =
      players.map(
        (_, index) => {
          let scoreChange = 0;
          if (
            index ===
            playerIndex
          ) {
            scoreChange += correct
              ? resolvedValue
              : -Math.round(
                  resolvedValue / 2
                );
          }
          return scoreChange;
        }
      );
    const nextPlayers =
      players.map(
        (
          player,
          index
        ) => ({
          ...player,
          score:
            player.score +
            scoreChanges[
              index
            ],
        })
      );
    const newPopups: ScorePopup[] =
      scoreChanges
        .map(
          (
            amount,
            index
          ) => ({
            id:
              ++popupIdRef.current,
            playerIndex:
              index,
            amount,
          })
        )
        .filter(
          (popup) =>
            popup.amount !== 0
        );
    setScorePopups(
      newPopups
    );
    if (
      popupTimerRef.current
    ) {
      clearTimeout(
        popupTimerRef.current
      );
    }
    popupTimerRef.current =
      setTimeout(() => {
        setScorePopups([]);
        popupTimerRef.current =
          null;
      }, 1600);
    const newLeader =
      getSoleLeaderIndex(
        nextPlayers
      );
    setGameStats(
      (previousStats) =>
        previousStats.map(
          (
            stat,
            index
          ) => {
            const scoreChange =
              scoreChanges[
                index
              ];
            const isMainPlayer =
              index ===
              playerIndex;
            const becameLeader =
              newLeader ===
                index &&
              newLeader !==
                previousLeader;
            return {
              ...stat,
              mainCorrect:
                stat.mainCorrect +
                (isMainPlayer &&
                correct
                  ? 1
                  : 0),
              mainWrong:
                stat.mainWrong +
                (isMainPlayer &&
                !correct
                  ? 1
                  : 0),
              pointsWon:
                stat.pointsWon +
                (scoreChange > 0
                  ? scoreChange
                  : 0),
              pointsLost:
                stat.pointsLost +
                (scoreChange < 0
                  ? Math.abs(
                      scoreChange
                    )
                  : 0),
              highestScore:
                Math.max(
                  stat.highestScore,
                  nextPlayers[
                    index
                  ].score
                ),
              biggestGain:
                Math.max(
                  stat.biggestGain,
                  scoreChange > 0
                    ? scoreChange
                    : 0
                ),
              biggestLoss:
                Math.max(
                  stat.biggestLoss,
                  scoreChange < 0
                    ? Math.abs(
                        scoreChange
                      )
                    : 0
                ),
              leadershipChanges:
                stat.leadershipChanges +
                (becameLeader
                  ? 1
                  : 0),
            };
          }
        )
    );
    leaderRef.current =
      newLeader;
    setPlayers(nextPlayers);
    // The chooser rotates independently of the player receiving points.
    if (players.length > 0) setTurnPlayerIndex((turnPlayerIndex + 1) % players.length);
    setResults(prev => ({ ...prev, [`${active.category}:${active.question}`]: {
      question: structuredClone(activeQuestion!), category: activeCategory,
      value: resolvedValue, playerIndex, chooserIndex: turnPlayerIndex, correct, selectedChoice, attempt,
    } }));
    setAnswered((prev) => {
      const next =
        prev.map((row) => [
          ...row,
        ]);
      next[
        active.category
      ][
        active.question
      ] = true;
      return next;
    });
    setSealingQuestion(active);
    if (sealTimerRef.current) clearTimeout(sealTimerRef.current);
    sealTimerRef.current = setTimeout(() => {
      setSealingQuestion(null);
      sealTimerRef.current = null;
    }, 850);
    setActive(null);
    setTvHostRecoveryTick(tick => tick + 1);
  };
  const handleManualScoreChange = (
  playerIndex: number,
  newScore: number
) => {
  setPlayers((prev) => {
    const nextPlayers =
      prev.map(
        (
          player,
          index
        ) =>
          index ===
          playerIndex
            ? {
                ...player,
                score:
                  newScore,
              }
            : player
      );
    leaderRef.current =
      getSoleLeaderIndex(
        nextPlayers
      );
    return nextPlayers;
  });
};
  const winner =
    allAnswered
      ? [...players].sort(
          (a, b) =>
            b.score -
            a.score
        )[0]
      : null;
  return (
    <div ref={gameStageRef} className={`quiz-game-layout relative isolate mx-auto ${gameEntering ? "quiz-game-launching" : ""}`}>
      <div ref={ambientEventRef} aria-hidden="true" className="quiz-ambient-event" />
      <ConfirmResetDialog
        open={confirmResetOpen}
        quizTitle={gameBoard?.title ?? meta.title}
        answered={answeredCount}
        total={totalQuestions}
        testSession={testSession}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => void startNewGame()}
      />
      {endingGame && <div role="status" className="fixed inset-0 z-[1000] flex items-center justify-center bg-background/70 backdrop-blur-sm">Spielstand wird verarbeitet …</div>}
      {saveGameError && <p role="alert" className="fixed bottom-4 left-4 right-4 z-[250] mx-auto max-w-lg rounded-xl border border-amber-400/40 bg-background p-3 text-center text-sm text-amber-200">{saveGameError}</p>}
      {showStats && (
        <GameStats
          onBackToSelection={testSession ? undefined : () => void returnToQuizSelection()}
          players={players}
          stats={gameStats}
          results={results}
          animateCeremony={ceremonyOpen}
          onClose={() => {
            setCeremonyOpen(false);
            setShowStats(false);
          }}
          onNewGame={requestNewGame}
        />
      )}
      <header className="quiz-game-header">
        <h1
          className="quiz-title quiz-game-title font-display text-foreground tracking-tight uppercase"
          style={{
            textShadow:
              "0 0 30px oklch(0.55 0.24 278 / 0.6)",
          }}
        >
          {gameBoard?.title ?? meta.title}
        </h1>
        <div className="quiz-game-navigation flex flex-wrap items-center gap-2">
          {!testSession && <Button type="button" variant="outline" onClick={() => void returnToQuizSelection()} disabled={isRandomizing || endingGame} className="glass text-foreground hover:bg-white/15 border-white/15 rounded-xl">Zur Quiz-Auswahl</Button>}
          {testSession && (
            <Button
              type="button"
              onClick={() => {
                stopFinalQuestionAudio(false);
                setActive(null);
                setShowStats(false);
                setCeremonyOpen(false);
                setTestSession(false);
                setScreen("editor");
              }}
              className="rounded-xl border border-primary/35 bg-primary/[0.10] text-primary hover:bg-primary/[0.18] hover:text-foreground transition-colors duration-300"
            >
              <Pencil className="mr-2 h-4 w-4" />
              Zurück zum Editor
            </Button>
          )}
          <Button
            onClick={requestNewGame}
            disabled={isRandomizing || endingGame}
            className="glass text-foreground hover:bg-white/15 border-white/15 rounded-xl"
          >
            Neues Spiel
          </Button>
        </div>
        <div className="quiz-game-tools relative z-50 flex items-center justify-end gap-2">
          <FullscreenButton compact />
          {renderMusicControls()}
        </div>
      </header>
      <div className="quiz-game-scores">
        <ScoreBoard
  players={players}
  scorePopups={scorePopups}
  onScoreChange={handleManualScoreChange}
  turnPlayerIndex={allAnswered ? undefined : turnPlayerIndex}
  turnSelectionDisabled={active !== null || activeBonus !== null || isRandomizing || gameEntering || endingGame || allAnswered}
  onTurnChange={index => {
    if (active !== null || activeBonus !== null || isRandomizing || gameEntering || endingGame || allAnswered) return;
    if (Number.isInteger(index) && index >= 0 && index < players.length) setTurnPlayerIndex(index);
  }}
/>
      </div>
      {winner && (
        <div className="mb-4 md:mb-6 glass-strong rounded-3xl p-5 md:p-6 text-center glow-primary animate-in fade-in zoom-in">
          <p className="font-display text-2xl md:text-4xl uppercase text-foreground tracking-wide mb-4">
            {players.filter(p => p.score === winner.score).length === 1
              ? `🏆 ${winner.name} gewinnt mit ${winner.score} Punkten!`
              : `Gemeinsamer Sieg mit ${winner.score} Punkten!`}
          </p>
          <Button
            onClick={() => {
              const firstPresentation = !ceremonyPlayed.current;
              ceremonyPlayed.current = true;
              setCeremonyOpen(firstPresentation && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
              setShowStats(true);
            }}
            size="lg"
            className="rounded-2xl font-display uppercase tracking-wider"
          >
            <BarChart3 className="mr-2 h-5 w-5" />
            Auswertung anzeigen
          </Button>
        </div>
      )}

      {bonusConfig.enabled && bonusConfig.rounds.length > 0 && nextBonus >= 0 && activeBonus === null && active === null && !gameEntering && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#b89b66]/35 bg-[#b89b66]/[0.07] p-3 sm:p-4">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="text-xl">✨</span>
            <div>
              <p className="font-semibold text-[#e9d6a8]">Eine gemeinsame Schätzrunde ist bereit!</p>
              <p className="text-xs text-muted-foreground">Runde {nextBonus + 1} von {bonusConfig.rounds.length} · Alle dürfen mitmachen.</p>
            </div>
          </div>
          <Button type="button" className="rounded-xl" onClick={() => setActiveBonus(nextBonus)}>Alle schätzen!</Button>
        </div>
      )}
      {testSession && bonusConfig.enabled && activeBonus === null && nextBonus < 0 && (
        <div className="mb-3 flex justify-end">
          <Button type="button" variant="outline" className="rounded-xl text-xs" onClick={() => {
            const index = bonusConfig.rounds.findIndex((round, i) => !finishedBonuses.includes(i) && !bonusQuestionError(round));
            if (index >= 0) setActiveBonus(index);
          }}>Schätzrunde testweise starten</Button>
        </div>
      )}
      <Board
        questionRows={questionRows}
        launching={gameEntering}
        categories={categories}
        answered={answered}
        selected={active}
        sealing={sealingQuestion}
        results={results}
        players={players}
        highlightedQuestion={
          highlightedQuestion
        }
        isRandomizing={
          isRandomizing
        }
        onSelect={(
          category,
          question
        ) =>
          openQuestion({
            category,
            question,
          })
        }
      />
      <div className="quiz-game-footer flex justify-center">
        <Button
          type="button"
          variant="outline"
          onClick={selectRandomQuestion}
          disabled={allAnswered || isRandomizing || endingGame || gameEntering}
          className={`quiz-random-button glass rounded-xl border-white/15 px-5 text-foreground hover:border-primary/60 hover:bg-primary/15 hover:text-foreground ${isRandomizing ? "animate-pulse" : ""}`}
        >
          <Dices className={`h-4 w-4 ${isRandomizing ? "animate-spin" : ""}`} aria-hidden="true" />
          {isRandomizing ? "Würfelt..." : "Zufallsfrage"}
        </Button>
      </div>
      {privateQuizExtrasEnabled && activeBonus !== null && bonusConfig.rounds[activeBonus] && (
        <BonusHostRound
          key={activeBonus}
          quizId={gameBoard?.quizId ?? editorSource!.id}
          roundNumber={activeBonus + 1}
          totalRounds={bonusConfig.rounds.length}
          question={bonusConfig.rounds[activeBonus]}
          players={players}
          preparedSession={preparedBonus &&
            preparedBonus.roster === JSON.stringify(players.map(p => ({name: p.name, color: p.color})))
              ? preparedBonus.session : null}
          onClose={() => setActiveBonus(null)}
          onAward={(winnerIndices, points) => {
            setPlayers(previous => {
              const updated = previous.map((p, i) => winnerIndices.includes(i) ? { ...p, score: p.score + points } : p);
              leaderRef.current = getSoleLeaderIndex(updated);
              return updated;
            });
            setGameStats(previous => previous.map((stat, i) => winnerIndices.includes(i)
              ? { ...stat, pointsWon: stat.pointsWon + points, biggestGain: Math.max(stat.biggestGain, points), highestScore: Math.max(stat.highestScore, (players[i]?.score ?? 0) + points) }
              : stat));
            setScorePopups(winnerIndices.map(i => ({ id: ++popupIdRef.current, playerIndex: i, amount: points })));
            if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
            popupTimerRef.current = setTimeout(() => { setScorePopups([]); popupTimerRef.current = null; }, 1600);
            setFinishedBonuses(previous => activeBonus !== null && !previous.includes(activeBonus) ? [...previous, activeBonus] : previous);
            setActiveBonus(null);
          }}
        />
      )}
      {privateQuizExtrasEnabled && activeBenniClip && <BenniClipPlayer clip={activeBenniClip} onClose={closeBenniClip} />}
      <QuestionModal
        round={activeKey ? formatRounds[activeKey] : undefined}
        dispatchRound={dispatchRound}
        origin={revealOrigin.current}
        open={active !== null}
        highStakes={highStakes}
        question={
          activeQuestion
        }
        value={activeResult?.value ?? activeValue}
        review={activeResult}
        category={activeResult?.category ?? activeCategory}
        players={players}
        activePlayerIndex={turnPlayerIndex}
        onResolve={
          handleResolve
        }
        onClose={
          closeQuestion
        }
      />
    </div>
  );
}
