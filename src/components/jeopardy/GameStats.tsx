import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Crown, RotateCcw, Trophy } from "lucide-react";
import type { CSSProperties } from "react";
import { defaultQuestionValue, type QuestionResult } from "@/lib/jeopardy-data";

export interface PlayerStats {
  mainCorrect: number;
  mainWrong: number;
  pointsWon: number;
  pointsLost: number;
  highestScore: number;
  biggestGain: number;
  biggestLoss: number;
  leadershipChanges: number;
}
interface Player {
  name: string;
  score: number;
  color?: string;
}
interface GameStatsProps {
  players: Player[];
  stats: PlayerStats[];
  onClose: () => void;
  onNewGame: () => void;
  onBackToSelection?: () => void;
  animateCeremony?: boolean;
  results?: Record<string, QuestionResult>;
}
const emptyStats: PlayerStats = {
  mainCorrect: 0, mainWrong: 0, pointsWon: 0, pointsLost: 0,
  highestScore: 0, biggestGain: 0, biggestLoss: 0, leadershipChanges: 0,
};
const number = (value: number) => value.toLocaleString("de-DE");
const answered = (stat: PlayerStats) => stat.mainCorrect + stat.mainWrong;
const accuracy = (stat: PlayerStats) => answered(stat) ? stat.mainCorrect / answered(stat) : 0;

export function GameStats({
  players, stats, onClose, onNewGame, onBackToSelection, animateCeremony = false, results = {},
}: GameStatsProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, []);
  const ranked = players.map((player, index) => ({
    ...player, index, stat: stats[index] ?? emptyStats,
  })).sort((a, b) => b.score - a.score);
  const standings = ranked.map(player => ({
    ...player, rank: ranked.findIndex(other => other.score === player.score) + 1,
  }));
  const winners = standings.filter(player => player.rank === 1);
  const podium = standings.filter(player => player.rank <= 3).sort((a,b) => {
    const order = (rank: number) => rank === 2 ? 0 : rank === 1 ? 1 : 2;
    return order(a.rank) - order(b.rank);
  });
  const remaining = standings.filter(player => player.rank > 3);
  const chosenValues = players.map(() => ({ sum: 0, count: 0 }));
  for (const [key, result] of Object.entries(results)) {
    // Older games stored only the player receiving points. Skip unattributed results.
    const chooser = result.chooserIndex ?? result.playerIndex;
    if (chooser === null || !Number.isInteger(chooser) || !chosenValues[chooser]) continue;
    const row = Number(key.split(":")[1]);
    const value = result.question.value ?? (Number.isInteger(row) && row >= 0 ? defaultQuestionValue(row) : result.value);
    if (!Number.isFinite(value)) continue;
    chosenValues[chooser].sum += value;
    chosenValues[chooser].count += 1;
  }
  const riskAverage = (index: number) => {
    const entry = chosenValues[index];
    return entry.count > 0 ? entry.sum / entry.count : 0;
  };
  const awards = [
    { emoji: "🧠", title: "Megamind", value: (s: PlayerStats) => s.mainCorrect, detail: (v: number) => number(v) + " richtige Antworten" },
    { emoji: "🎲", title: "Risikospieler", value: (_s: PlayerStats, index: number) => riskAverage(index), detail: (v: number) => "Ø " + v.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " Punkte pro gewählter Frage" },
    { emoji: "👑", title: "Thronräuber", value: (s: PlayerStats) => s.leadershipChanges, detail: (v: number) => number(v) + " Führungsübernahmen" },
    { emoji: "💰", title: "Großverdiener", value: (s: PlayerStats) => s.pointsWon, detail: (v: number) => "+" + number(v) + " erspielte Punkte" },
    { emoji: "💀", title: "Loser", value: (s: PlayerStats) => s.pointsLost, detail: (v: number) => "−" + number(v) + " verlorene Punkte" },
    { emoji: "🤡", title: "Narr", value: (s: PlayerStats) => s.mainWrong, detail: (v: number) => number(v) + " falsche Antworten" },
  ].flatMap(award => {
    const best = Math.max(0, ...standings.map(p => award.value(p.stat, p.index)));
    if (best <= 0) return [];
    return [{ ...award, best, recipients: standings.filter(p => award.value(p.stat, p.index) === best) }];
  });
  const motion = animateCeremony ? "result-animated" : "";
  return (
    <div className={"quiz-results-scroll fixed inset-0 z-[200] overflow-y-auto bg-background/95 backdrop-blur-xl " + motion}>
      <style>{`
        .quiz-results-scroll { scrollbar-width: thin; scrollbar-color: #4a4168 transparent; }
        .quiz-results-scroll::-webkit-scrollbar { width: 7px; height: 7px; }
        .quiz-results-scroll::-webkit-scrollbar-track { background: transparent; }
        .quiz-results-scroll::-webkit-scrollbar-thumb { background: #4a4168; border: 2px solid transparent; background-clip: padding-box; border-radius: 999px; }
        .quiz-results-scroll::-webkit-scrollbar-thumb:hover { background-color: #7866a5; }
        @media (forced-colors: active) { .quiz-results-scroll { scrollbar-color: auto; } }
        @keyframes result-rise { from { opacity:0; transform:translateY(22px); } to { opacity:1; transform:translateY(0); } }
        @keyframes result-podium { from { opacity:0; transform:scaleY(.08); } to { opacity:1; transform:scaleY(1); } }
        @keyframes result-reveal { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        .result-animated .result-intro { animation:result-rise .5s ease both; }
        .result-animated .result-podium-label { animation:result-rise .55s cubic-bezier(.16,1,.3,1) var(--result-delay) both; }
        .result-animated .result-podium-block { transform-origin:bottom; animation:result-podium .65s cubic-bezier(.16,1,.3,1) var(--result-delay) both; }
        .result-animated .result-details { animation:result-reveal .6s ease 2.45s both; }
        @media (prefers-reduced-motion: reduce) { .result-animated .result-intro,.result-animated .result-podium-label,.result-animated .result-podium-block,.result-animated .result-details { animation:none; } }
      `}</style>
      <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
        <header className="result-intro text-center">
          <Trophy aria-hidden="true" className="mx-auto mb-2 size-8 text-amber-300" />
          <p className="text-xs uppercase tracking-[.24em] text-muted-foreground">Quiz abgeschlossen</p>
          <h1 ref={titleRef} tabIndex={-1} className="mt-2 font-display text-3xl uppercase outline-none md:text-5xl">
            {winners.length === 1 ? winners[0].name + " gewinnt!" : "Gemeinsamer Sieg!"}
          </h1>
          <p className="mt-2 font-display text-xl tabular-nums text-amber-200">{number(winners[0]?.score ?? 0)} Punkte</p>
          {winners.length > 1 && <p className="mt-1 text-sm text-muted-foreground">{winners.map(p => p.name).join(" & ")}</p>}
        </header>
        <section aria-label="Siegerehrung" className="mx-auto mt-5 max-w-3xl">
          <div className="flex flex-wrap items-end justify-center gap-2 sm:gap-3">
            {podium.map(player => {
              const color = player.color || "#a99ae0";
              const delay = player.rank === 1 ? 1500 : player.rank === 2 ? 900 : 350;
              return <div key={player.index} className="min-w-[90px] max-w-[190px] flex-1 text-center" style={{ "--result-delay": delay + "ms" } as CSSProperties}>
                <div className="result-podium-label mb-2 min-w-0 px-1">
                  {player.rank === 1 && <Crown aria-hidden="true" className="mx-auto mb-1 size-5 text-amber-300" />}
                  <p className="break-words font-display text-base font-bold sm:text-xl" style={{color}}>{player.name}</p>
                  <p className="text-sm tabular-nums">{number(player.score)} Pkt.</p>
                </div>
                <div className="result-podium-block relative flex items-center justify-center overflow-hidden rounded-t-xl border border-b-0" style={{
                  height: player.rank === 1 ? 112 : player.rank === 2 ? 78 : 56,
                  borderColor: color + "66",
                  background: "linear-gradient(180deg, " + color + "30, " + color + "0a)",
                }}>
                  <span className="font-display text-4xl font-bold" style={{color}}>{player.rank}</span>
                </div>
              </div>;
            })}
          </div>
          <div className="h-px bg-white/15" />
          {remaining.length > 0 && <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1">
            {remaining.map(p => <div key={p.index} className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">{p.rank}.</span><span className="font-medium" style={{color:p.color}}>{p.name}</span><span className="tabular-nums">{number(p.score)} Pkt.</span></div>)}
          </div>}
        </section>
        <div className="result-details mt-6 space-y-6">
          <section aria-labelledby="results-stats-title" className="glass-strong overflow-hidden rounded-2xl border border-white/10">
            <h2 id="results-stats-title" className="px-4 pb-2 pt-4 font-display text-lg uppercase md:px-5">Spielerauswertung</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm tabular-nums">
                <thead className="border-b border-white/10 text-xs text-muted-foreground">
                  <tr>{["Platz", "Spieler", "Richtig", "Falsch", "Quote", "Punkte"].map((label,i) => <th scope="col" key={label} className={"px-3 py-2 font-medium " + (i < 2 ? "text-left" : "text-right")}>{label}</th>)}</tr>
                </thead>
                <tbody>
                  {standings.map(p => <tr key={p.index} className="border-b border-white/5 last:border-0" style={{background:p.rank === 1 ? "rgba(251,191,36,.045)" : undefined}}>
                    <td className="px-3 py-3 text-muted-foreground">{p.rank}.</td>
                    <th scope="row" className="px-3 py-3 text-left font-semibold" style={{color:p.color}}>{p.name}</th>
                    <td className="px-3 py-3 text-right text-emerald-300">{p.stat.mainCorrect}</td>
                    <td className="px-3 py-3 text-right text-rose-300">{p.stat.mainWrong}</td>
                    <td className="px-3 py-3 text-right">{answered(p.stat) ? Math.round(accuracy(p.stat) * 100) + " %" : "–"}</td>
                    <td className="px-3 py-3 text-right font-bold">{number(p.score)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <details className="border-t border-white/10">
              <summary className="cursor-pointer px-4 py-3 text-sm text-muted-foreground hover:text-foreground md:px-5">Detaillierte Punktestatistiken</summary>
              <div className="overflow-x-auto pb-2">
                <table className="w-full min-w-[650px] text-sm tabular-nums">
                  <thead className="text-xs text-muted-foreground"><tr>{["Spieler","Gewonnen","Verloren","Höchststand","Bester Treffer","Größter Verlust"].map((label,i) => <th scope="col" key={label} className={"px-3 py-2 font-medium " + (i === 0 ? "text-left" : "text-right")}>{label}</th>)}</tr></thead>
                  <tbody>{standings.map(p => <tr key={p.index} className="border-t border-white/5">
                    <th scope="row" className="px-3 py-2 text-left font-medium" style={{color:p.color}}>{p.name}</th>
                    <td className="px-3 py-2 text-right text-emerald-300">+{number(p.stat.pointsWon)}</td>
                    <td className="px-3 py-2 text-right text-rose-300">−{number(p.stat.pointsLost)}</td>
                    <td className="px-3 py-2 text-right">{number(p.stat.highestScore)}</td>
                    <td className="px-3 py-2 text-right text-emerald-300">+{number(p.stat.biggestGain)}</td>
                    <td className="px-3 py-2 text-right text-rose-300">−{number(p.stat.biggestLoss)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            </details>
          </section>
          {awards.length > 0 && <section aria-labelledby="results-awards-title">
            <h2 id="results-awards-title" className="mb-3 text-center font-display text-xl uppercase">Awards</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {awards.map(award => <article key={award.title} className="glass-strong flex items-center gap-3 rounded-xl border border-white/10 p-3">
                <span aria-hidden="true" className="shrink-0 text-2xl">{award.emoji}</span>
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{award.title}</h3>
                  <p className="break-words font-display text-lg font-bold">{award.recipients.map((p,i) => <span key={p.index}>{i > 0 && <span className="text-muted-foreground"> &amp; </span>}<span style={{color:p.color}}>{p.name}</span></span>)}</p>
                  <p className="text-xs text-muted-foreground">{award.detail(award.best)}</p>
                </div>
              </article>)}
            </div>
          </section>}
          <div className="flex flex-wrap justify-center gap-3 pb-3">
            <Button variant="outline" onClick={onClose} className="rounded-xl">Zurück zum Board</Button>
            {onBackToSelection && <Button variant="outline" onClick={onBackToSelection} className="rounded-xl">Zur Quiz-Auswahl</Button>}
            <Button onClick={onNewGame} className="rounded-xl"><RotateCcw className="mr-2 h-4 w-4" />Neues Spiel</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
