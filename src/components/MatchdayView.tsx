import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Compass,
  FastForward,
  ListChecks,
  MonitorCheck,
  Pause,
  Play,
  ScanEye,
  Shield,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { soundEngine } from '../engine/audio';
import type { OpponentAnalysis } from '../engine/league';
import {
  buildMatchHighlights,
  extractLatestGoalCelebration,
  type GoalCelebration,
} from '../engine/matchEngine';
import {
  buildPostMatchTacticalAnalysis,
  buildPreMatchTacticalSummary,
} from '../engine/squadIntel';
import {
  calculateTeamChemistry,
  calculateTeamStrength,
  FORMATIONS,
  getTacticalApproachLabel,
} from '../engine/tactics';
import type {
  Club,
  Fixture,
  LiveMatchState,
  MatchPreparationFocus,
  Mentality,
  Pressing,
  TacticalApproach,
  Tactics,
} from '../engine/types';
import { ClubCrest } from './ClubCrest';

interface MatchdayViewProps {
  week: number;
  totalWeeks: number;
  userClubId: string;
  fixture: Fixture | undefined;
  homeClub: Club | undefined;
  awayClub: Club | undefined;
  opponentAnalysis?: OpponentAnalysis | null;
  matchPreparation?: MatchPreparationFocus | null;
  liveMatch: LiveMatchState | null;
  onStartMatch: () => void;
  onTickMinute: () => void;
  onResolveVar: () => void;
  onResumeSecondHalf: () => void;
  onChangeMentality: (mentality: Mentality) => void;
  onUpdateTactics?: (tactics: Tactics) => void;
  onSubstitute: (outId: string, inId: string) => void;
  onFinishMatchweek: () => void;
}

type VarStage = 'var' | 'checking' | 'infraction' | 'complete' | 'decision';

export function MatchdayView({
  week,
  totalWeeks,
  userClubId,
  fixture,
  homeClub,
  awayClub,
  opponentAnalysis,
  matchPreparation,
  liveMatch,
  onStartMatch,
  onTickMinute,
  onResolveVar,
  onResumeSecondHalf,
  onChangeMentality,
  onUpdateTactics,
  onSubstitute,
  onFinishMatchweek,
}: MatchdayViewProps) {
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [isPlaying, setIsPlaying] = useState(true);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const [postMatchTab, setPostMatchTab] = useState<'highlights' | 'commentary'>('highlights');
  const [goalCelebration, setGoalCelebration] = useState<GoalCelebration | null>(null);
  const [varStage, setVarStage] = useState<VarStage>('var');
  const [varElapsedSec, setVarElapsedSec] = useState(0);
  const seenGoalIdsRef = useRef<Set<string>>(new Set());
  const trackedFixtureIdRef = useRef<string | null>(null);
  const onResolveVarRef = useRef(onResolveVar);
  onResolveVarRef.current = onResolveVar;

  // Sync seen goal IDs when mounting mid-match or switching fixtures so stale goals never replay
  useEffect(() => {
    const currentFixtureId = liveMatch?.fixtureId ?? null;
    if (trackedFixtureIdRef.current !== currentFixtureId) {
      trackedFixtureIdRef.current = currentFixtureId;
      const initialGoals = new Set(
        (liveMatch?.events ?? []).filter((ev) => ev.type === 'goal').map((ev) => ev.id)
      );
      seenGoalIdsRef.current = initialGoals;
      setGoalCelebration(null);
      setPostMatchTab('highlights');
      setVarStage('var');
    }
  }, [liveMatch?.fixtureId, liveMatch?.events]);

  // Detect newly scored goals during live simulation and trigger the center-screen GOAL! overlay
  useEffect(() => {
    if (!liveMatch || !homeClub || !awayClub) return;
    if (trackedFixtureIdRef.current !== liveMatch.fixtureId) return;

    const latestGoal = extractLatestGoalCelebration(liveMatch, homeClub, awayClub, userClubId);
    if (!latestGoal) return;
    if (seenGoalIdsRef.current.has(latestGoal.eventId)) return;

    seenGoalIdsRef.current.add(latestGoal.eventId);
    setGoalCelebration(latestGoal);
  }, [liveMatch, homeClub, awayClub, userClubId]);

  // Auto-dismiss the GOAL! overlay after a short celebration duration (~2s)
  useEffect(() => {
    if (!goalCelebration) return;
    const timer = window.setTimeout(() => {
      setGoalCelebration(null);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [goalCelebration?.eventId]);

  // 5-stage IFAB VAR Broadcast Animation (>= 10s dramatic duration):
  // VAR (1.8s) -> VAR CHECKING (2.8s) -> (PELANGGARAN) (2.7s) -> VAR CHECKING COMPLETE (1.5s) -> DECISION (2.4s) = 11.2s total
  const pendingVar = liveMatch?.pendingVar ?? null;
  useEffect(() => {
    if (!pendingVar) {
      setVarStage('var');
      setVarElapsedSec(0);
      return;
    }
    setVarStage('var');
    setVarElapsedSec(0);
    const isFavorableForUser =
      (pendingVar.team === 'home' ? homeClub?.id : awayClub?.id) === userClubId
        ? pendingVar.decision === 'GOAL_AWARDED' ||
          pendingVar.decision === 'PENALTY_AWARDED' ||
          pendingVar.decision === 'NO_RED_CARD'
        : pendingVar.decision === 'GOAL_DISALLOWED' ||
          pendingVar.decision === 'NO_PENALTY' ||
          pendingVar.decision === 'RED_CARD';

    const secTimer = window.setInterval(() => {
      setVarElapsedSec((s) => Math.min(11, s + 1));
    }, 1000);

    const t1 = window.setTimeout(() => setVarStage('checking'), 1800);
    const t2 = window.setTimeout(() => setVarStage('infraction'), 4600);
    const t3 = window.setTimeout(() => setVarStage('complete'), 7300);
    const t4 = window.setTimeout(() => {
      setVarStage('decision');
      soundEngine.playVarDecision(isFavorableForUser);
    }, 8800);
    const t5 = window.setTimeout(() => {
      onResolveVarRef.current();
    }, 11200);

    return () => {
      window.clearInterval(secTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [pendingVar?.id, homeClub?.id, awayClub?.id, userClubId]);

  useEffect(() => {
    if (
      !liveMatch ||
      liveMatch.isHalfTime ||
      liveMatch.isFullTime ||
      liveMatch.pendingVar ||
      !isPlaying ||
      subModalOpen
    ) {
      return;
    }
    const intervalMs = speed === 1 ? 520 : speed === 2 ? 250 : 95;
    const timer = window.setInterval(() => {
      onTickMinute();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveMatch, isPlaying, speed, subModalOpen, onTickMinute]);

  const userClub = homeClub?.id === userClubId ? homeClub : awayClub;
  const isUserHome = homeClub?.id === userClubId;

  const activeLineupIds = useMemo(() => {
    if (!liveMatch) return userClub?.lineupIds ?? [];
    return isUserHome ? liveMatch.homeLineupIds : liveMatch.awayLineupIds;
  }, [liveMatch, isUserHome, userClub]);

  const subsUsed = liveMatch ? (isUserHome ? liveMatch.homeSubsUsed : liveMatch.awaySubsUsed) : 0;
  const redCardIds = liveMatch ? (isUserHome ? liveMatch.homeRedCardIds : liveMatch.awayRedCardIds) : [];

  const benchOptions = useMemo(() => {
    if (!userClub) return [];
    const activeSet = new Set(activeLineupIds);
    return userClub.players
      .filter((p) => !activeSet.has(p.id) && p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0)
      .sort((a, b) => b.ovr - a.ovr);
  }, [userClub, activeLineupIds]);

  if (!fixture || !homeClub || !awayClub || !userClub) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-8 text-center text-sm text-slate-400">
        Tidak ada jadwal pertandingan aktif saat ini.
      </div>
    );
  }

  // PRE-MATCH BRIEFING
  if (!liveMatch) {
    const homeStr = calculateTeamStrength(homeClub);
    const awayStr = calculateTeamStrength(awayClub);
    const homeChem = calculateTeamChemistry(homeClub);
    const awayChem = calculateTeamChemistry(awayClub);
    return (
      <div className="space-y-4 pb-4">
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span className="font-semibold text-emerald-400 uppercase tracking-wider">
              Pra-Pertandingan · Pekan {week} dari {totalWeeks}
            </span>
            <span>{homeClub.stadium} · Keunggulan Kandang</span>
          </div>

          <div className="grid grid-cols-3 items-center gap-4 py-2">
            <div className="flex flex-col items-center text-center gap-2">
              <ClubCrest
                shortName={homeClub.shortName}
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                shape={homeClub.emblemShape}
                size={64}
              />
              <div>
                <div className="text-base sm:text-lg font-bold text-white">{homeClub.name}</div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {homeClub.tactics.formation} · OVR {homeStr.overall} · Kim {homeChem}%
                </div>
                <div className="text-[11px] text-emerald-400/90 mt-0.5">
                  {getTacticalApproachLabel(homeClub.tactics.approach)}
                </div>
              </div>
            </div>

            <div className="text-center">
              <div
                className="text-3xl sm:text-4xl font-bold text-slate-300"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                VS
              </div>
              <div className="text-xs text-slate-400 mt-1">Kick-Off Siap</div>
            </div>

            <div className="flex flex-col items-center text-center gap-2">
              <ClubCrest
                shortName={awayClub.shortName}
                primaryColor={awayClub.primaryColor}
                secondaryColor={awayClub.secondaryColor}
                shape={awayClub.emblemShape}
                size={64}
              />
              <div>
                <div className="text-base sm:text-lg font-bold text-white">{awayClub.name}</div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {awayClub.tactics.formation} · OVR {awayStr.overall} · Kim {awayChem}%
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {getTacticalApproachLabel(awayClub.tactics.approach)}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800 tabular-nums">
              <div className="text-slate-400">Serangan</div>
              <div className="mt-1 font-bold text-white text-sm">
                {homeStr.attack} vs {awayStr.attack}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800 tabular-nums">
              <div className="text-slate-400">Lini Tengah</div>
              <div className="mt-1 font-bold text-white text-sm">
                {homeStr.midfield} vs {awayStr.midfield}
              </div>
            </div>
            <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800 tabular-nums">
              <div className="text-slate-400">Pertahanan</div>
              <div className="mt-1 font-bold text-white text-sm">
                {homeStr.defense} vs {awayStr.defense}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(true);
              onStartMatch();
            }}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer transition-colors"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Mulai Pertandingan</span>
          </button>
        </section>

        {/* Pre-Match Tactical Summary (YOUR TEAM vs OPPONENT + Insights + Warnings) */}
        {(() => {
          const oppClub = isUserHome ? awayClub : homeClub;
          const preSummary = buildPreMatchTacticalSummary(
            userClub,
            oppClub,
            opponentAnalysis ?? null,
            matchPreparation
          );
          return (
            <section
              aria-label="Ringkasan Taktik Pra-Pertandingan"
              data-testid="prematch-tactical-summary"
              className="rounded-2xl border border-slate-800 bg-[#111A24] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Ringkasan Taktik &amp; Kesiapan Skuad
                </h2>
                <span className="text-xs font-semibold text-emerald-400">
                  Persiapan: {preSummary.yourTeam.prepLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="rounded-xl border border-emerald-500/30 bg-[#0B1117] p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    TIM ANDA ({userClub.shortName})
                  </div>
                  <div className="grid grid-cols-2 gap-2 tabular-nums">
                    <div>
                      <span className="text-slate-400">Formasi: </span>
                      <strong className="text-white">{preSummary.yourTeam.formation}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Preset: </span>
                      <strong className="text-white">{preSummary.yourTeam.presetLabel}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Chemistry: </span>
                      <strong className="text-emerald-400">{preSummary.yourTeam.chemistry}%</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Stamina / Fatigue: </span>
                      <strong className="text-white">
                        {preSummary.yourTeam.avgStamina}% / {preSummary.yourTeam.avgFatigue}%
                      </strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-300">
                    <span className="text-slate-400">Kapten: </span>
                    <strong className="text-amber-300">{preSummary.yourTeam.captainName}</strong>
                    {' · '}
                    <span className="text-slate-400">Inti: </span>
                    {preSummary.yourTeam.keyPlayers.join(', ')}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    LAWAN ({oppClub.shortName})
                  </div>
                  <div className="grid grid-cols-2 gap-2 tabular-nums">
                    <div>
                      <span className="text-slate-400">Formasi: </span>
                      <strong className="text-white">{preSummary.opponent.formation}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Gaya: </span>
                      <strong className="text-white">{preSummary.opponent.presetOrStyle}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Ancaman: </span>
                      <strong className="text-rose-300">{preSummary.opponent.dangerousPlayer}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Tren: </span>
                      <strong className="text-white">{preSummary.opponent.recentForm}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {preSummary.opponent.tacticalTendency}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Analisis Duel Taktik
                </div>
                <ul className="space-y-1 text-slate-200">
                  {preSummary.matchupInsights.map((ins, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-emerald-400 mt-0.5" aria-hidden="true">•</span>
                      <span>{ins}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {preSummary.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1 text-xs text-amber-100">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Peringatan Sebelum Kick-Off</span>
                  </div>
                  {preSummary.warnings.slice(0, 3).map((w) => (
                    <div key={w.id} className="text-[11px]">
                      • <strong>{w.message}</strong> {w.detail}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {/* Pre-Match Opponent Scouting & Analysis */}
        {opponentAnalysis && (
          <section
            aria-label="Analisis Lawan"
            data-testid="opponent-analysis"
            className="rounded-2xl border border-slate-800 bg-[#111A24] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest
                  shortName={opponentAnalysis.opponentClub.shortName}
                  primaryColor={opponentAnalysis.opponentClub.primaryColor}
                  secondaryColor={opponentAnalysis.opponentClub.secondaryColor}
                  shape={opponentAnalysis.opponentClub.emblemShape}
                  size={40}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <h2 className="text-base font-bold text-white truncate">
                      Analisis Lawan · {opponentAnalysis.opponentClub.name}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                    Peringkat #{opponentAnalysis.rank} · {opponentAnalysis.points} Poin (
                    {opponentAnalysis.won}M {opponentAnalysis.drawn}S {opponentAnalysis.lost}K)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5" aria-label="Performa 5 laga terakhir lawan">
                <span className="text-[11px] text-slate-400 mr-1">Performa:</span>
                {opponentAnalysis.form.length === 0 ? (
                  <span className="text-xs text-slate-400">Belum bertanding</span>
                ) : (
                  opponentAnalysis.form.map((res, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold ${
                        res === 'W'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : res === 'D'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      {res === 'W' ? 'M' : res === 'D' ? 'S' : 'K'}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Tactical Summary & Season Metrics */}
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Ringkasan Taktik & Statistik Musim
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Formasi</div>
                    <div className="mt-0.5 font-bold text-white tabular-nums">
                      {opponentAnalysis.tactics.formation}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Mentalitas</div>
                    <div className="mt-0.5 font-bold text-amber-300">
                      {opponentAnalysis.tactics.mentalityLabel}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Pressing</div>
                    <div className="mt-0.5 font-bold text-white">
                      {opponentAnalysis.tactics.pressingLabel}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Gaya Umpan</div>
                    <div className="mt-0.5 font-bold text-white">
                      {opponentAnalysis.tactics.passingLabel}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Gol / Laga</div>
                    <div className="mt-0.5 font-bold text-emerald-400 text-sm">
                      {opponentAnalysis.goalsPerMatch.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Kebobolan / Laga</div>
                    <div className="mt-0.5 font-bold text-rose-400 text-sm">
                      {opponentAnalysis.concededPerMatch.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-2.5">
                    <div className="text-[11px] text-slate-400">Selisih Gol</div>
                    <div className="mt-0.5 font-bold text-white text-sm">
                      {opponentAnalysis.goalDifference > 0
                        ? `+${opponentAnalysis.goalDifference}`
                        : opponentAnalysis.goalDifference}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 space-y-2 text-xs">
                  <p className="text-slate-200 leading-relaxed">
                    {opponentAnalysis.tacticalSummary}
                  </p>
                  <div className="pt-2 border-t border-slate-800/80 text-emerald-300 leading-relaxed">
                    <span className="font-bold text-emerald-400">Saran Taktik: </span>
                    {opponentAnalysis.counterAdvice}
                  </div>
                </div>
              </div>

              {/* Key Opponent Players */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Pemain Kunci Lawan
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Berdasarkan Statistik Musim
                  </span>
                </div>

                <div className="space-y-2.5">
                  {opponentAnalysis.keyPlayers.map(({ player, roleTag, avgRating, statSummary }) => (
                    <div
                      key={player.id}
                      className="rounded-xl border border-slate-800 bg-[#0B1117] px-3.5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-emerald-400 w-8 shrink-0">
                            {player.position}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">
                            {player.name}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-amber-300">{roleTag}</span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-300 tabular-nums">{statSummary}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-sm font-bold text-white">OVR {player.ovr}</div>
                        <div className="text-[11px] text-slate-400">
                          {avgRating !== null ? `Rating ${avgRating.toFixed(1)}` : `Usia ${player.age}`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {(opponentAnalysis.suspendedPlayers.length > 0 || opponentAnalysis.injuredPlayers.length > 0) && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 flex items-center gap-2 text-xs text-amber-200">
                    <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>
                      {opponentAnalysis.suspendedPlayers.length > 0 &&
                        `Absen skorsing: ${opponentAnalysis.suspendedPlayers.map((p) => p.name).join(', ')}. `}
                      {opponentAnalysis.injuredPlayers.length > 0 &&
                        `Cedera: ${opponentAnalysis.injuredPlayers.map((p) => p.name).join(', ')}`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    );
  }

  // LIVE MATCH VIEW
  const homeSlots = FORMATIONS[homeClub.tactics.formation];
  const awaySlots = FORMATIONS[awayClub.tactics.formation];

  return (
    <div className="space-y-4 pb-4">
      {/* Broadcast Scorebug */}
      <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <ClubCrest
              shortName={homeClub.shortName}
              primaryColor={homeClub.primaryColor}
              secondaryColor={homeClub.secondaryColor}
              shape={homeClub.emblemShape}
              size={38}
            />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-white truncate">
                {homeClub.name}
              </div>
              <div className="text-[11px] text-slate-400">
                {homeClub.id === userClubId ? 'Tim Anda · Kandang' : 'Kandang'}
              </div>
            </div>
          </div>

          {/* Score & Minute Center */}
          <div className="flex flex-col items-center shrink-0 px-2">
            <div
              className="text-3xl sm:text-4xl font-bold text-white tabular-nums tracking-wider leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {liveMatch.homeGoals} - {liveMatch.awayGoals}
            </div>
            <div className="mt-1 text-xs font-bold text-emerald-400 tabular-nums">
              {liveMatch.pendingVar ? (
                <span className="inline-flex items-center gap-1 text-amber-300 animate-pulse">
                  <Tv className="h-3 w-3" aria-hidden="true" />
                  {liveMatch.minute}&apos; VAR
                </span>
              ) : liveMatch.isFullTime ? (
                "90' SELESAI"
              ) : liveMatch.isHalfTime ? (
                "45' JEDA BABAK"
              ) : (
                `${liveMatch.minute}'`
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1 text-right">
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-white truncate">
                {awayClub.name}
              </div>
              <div className="text-[11px] text-slate-400">
                {awayClub.id === userClubId ? 'Tim Anda · Tandang' : 'Tandang'}
              </div>
            </div>
            <ClubCrest
              shortName={awayClub.shortName}
              primaryColor={awayClub.primaryColor}
              secondaryColor={awayClub.secondaryColor}
              shape={awayClub.emblemShape}
              size={38}
            />
          </div>
        </div>

        {/* Match Context Strip: Weather, Chemistry & Live Momentum */}
        <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span data-testid="match-weather-label" className="text-slate-200 font-medium">
              {liveMatch.weatherLabel ?? 'Cerah · Lapangan Ideal'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Chemistry: {homeClub.shortName}{' '}
              <strong className="text-emerald-400">{liveMatch.homeChemistry ?? 75}%</strong> vs{' '}
              {awayClub.shortName}{' '}
              <strong className="text-sky-300">{liveMatch.awayChemistry ?? 75}%</strong>
            </span>
          </div>

          <div data-testid="match-momentum-bar" className="flex items-center gap-2 sm:w-56">
            <span className="text-slate-400 shrink-0">Momentum</span>
            <div className="relative flex-1 h-2 rounded-full bg-[#0B1117] border border-slate-800 overflow-hidden">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600 z-10" />
              <div
                className="absolute top-0 bottom-0 transition-all duration-300"
                style={{
                  left: liveMatch.momentum >= 0 ? '50%' : `${50 + liveMatch.momentum * 50}%`,
                  width: `${Math.abs(liveMatch.momentum) * 50}%`,
                  backgroundColor:
                    liveMatch.momentum >= 0 ? homeClub.primaryColor : awayClub.primaryColor,
                }}
              />
            </div>
            <span className="font-semibold text-slate-200 w-10 text-right shrink-0">
              {Math.abs(liveMatch.momentum) < 0.12
                ? 'Imbang'
                : liveMatch.momentum > 0
                ? homeClub.shortName
                : awayClub.shortName}
            </span>
          </div>
        </div>

        {/* Speed & Match Controls */}
        <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {!liveMatch.isFullTime && !liveMatch.isHalfTime && (
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0B1117] border border-slate-700 px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-500 cursor-pointer"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isPlaying ? 'Jeda' : 'Lanjut'}</span>
              </button>
            )}

            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeed(spd)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                  speed === spd
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#0B1117] text-slate-300 border border-slate-800'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['defensive', 'balanced', 'attacking'] as Mentality[]).map((m) => {
              const label = m === 'defensive' ? 'Bertahan' : m === 'balanced' ? 'Seimbang' : 'Serang';
              const active = userClub.tactics.mentality === m;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={liveMatch.isFullTime}
                  onClick={() => onChangeMentality(m)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0B1117] text-slate-300 border border-slate-800'
                  }`}
                >
                  {label}
                </button>
              );
            })}

            {onUpdateTactics && (
              <>
                <select
                  aria-label="Intensitas pressing langsung"
                  disabled={liveMatch.isFullTime}
                  value={userClub.tactics.pressing}
                  onChange={(e) =>
                    onUpdateTactics({ ...userClub.tactics, pressing: e.target.value as Pressing })
                  }
                  className="min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-50"
                >
                  <option value="low">Press: Rendah</option>
                  <option value="medium">Press: Sedang</option>
                  <option value="high">Press: Tinggi</option>
                </select>

                <select
                  aria-label="Pendekatan taktik langsung"
                  disabled={liveMatch.isFullTime}
                  value={userClub.tactics.approach ?? 'balanced'}
                  onChange={(e) =>
                    onUpdateTactics({
                      ...userClub.tactics,
                      approach: e.target.value as TacticalApproach,
                    })
                  }
                  className="min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-50"
                >
                  <option value="balanced">Gaya: Seimbang</option>
                  <option value="possession">Gaya: Penguasaan</option>
                  <option value="counter">Gaya: Serangan Balik</option>
                  <option value="wing_play">Gaya: Sayap</option>
                </select>
              </>
            )}

            <button
              type="button"
              disabled={liveMatch.isFullTime || subsUsed >= 5}
              onClick={() => setSubModalOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#182330] px-3 py-1.5 text-xs font-semibold text-white hover:border-emerald-400 disabled:opacity-45 cursor-pointer"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span className="tabular-nums">Sub ({subsUsed}/5)</span>
            </button>
          </div>
        </div>
      </section>

      {/* Half-Time or Full-Time Action Banner */}
      {liveMatch.isHalfTime && !liveMatch.isFullTime && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-sm text-amber-100">
            <strong>Turun Minum (45&apos;):</strong> Atur mentalitas atau lakukan pergantian pemain sebelum babak kedua dimulai.
          </div>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(true);
              onResumeSecondHalf();
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer shrink-0"
          >
            <FastForward className="h-4 w-4" aria-hidden="true" />
            <span>Mulai Babak Kedua</span>
          </button>
        </div>
      )}

      {liveMatch.isFullTime && (
        <div className="rounded-2xl border border-emerald-500/50 bg-emerald-500/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-100">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              <strong>Pertandingan Usai!</strong> Skor akhir {homeClub.shortName} {liveMatch.homeGoals} - {liveMatch.awayGoals} {awayClub.shortName}. Klasemen & stamina siap diperbarui.
            </span>
          </div>
          <button
            type="button"
            onClick={onFinishMatchweek}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer shrink-0"
          >
            <span>Selesaikan Pekan & Update Klasemen</span>
          </button>
        </div>
      )}

      {/* Animated 2D Pitch Radar + Stats & Commentary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Live 2D Pitch Radar + Stats */}
        <div className="lg:col-span-7 space-y-4">
          <div
            data-testid="live-pitch-radar"
            className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden border border-emerald-900/70 bg-[#0D4A2E]"
          >
            <svg viewBox="0 0 160 100" className="h-full w-full" aria-label="Radar taktik pertandingan langsung">
              {/* Vertical Turf Stripes */}
              {[0, 2, 4, 6, 8].map((i) => (
                <rect key={i} x={i * 16} y="0" width="16" height="100" fill="rgba(255,255,255,0.035)" />
              ))}
              {/* Pitch Lines */}
              <rect x="6" y="6" width="148" height="88" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />
              <line x1="80" y1="6" x2="80" y2="94" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />
              <circle cx="80" cy="50" r="12" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />
              <circle cx="80" cy="50" r="1.2" fill="rgba(255,255,255,0.6)" />
              {/* Left & Right Boxes */}
              <rect x="6" y="24" width="20" height="52" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />
              <rect x="134" y="24" width="20" height="52" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />

              {/* Home 11 dots (attacking left -> right) */}
              {homeSlots.map((slot, idx) => {
                const basePitchX = 100 - slot.y; // 10..90
                const shift = (liveMatch.ballX - 50) * 0.25;
                const px = 8 + Math.min(92, Math.max(4, basePitchX * 0.65 + shift)) * 1.44;
                const py = 8 + slot.x * 0.84;
                return (
                  <circle
                    key={`h-${idx}`}
                    cx={px}
                    cy={py}
                    r="2.6"
                    fill={homeClub.primaryColor}
                    stroke="#FFFFFF"
                    strokeWidth="0.8"
                    style={{ transition: 'cx 240ms ease-out, cy 240ms ease-out' }}
                  />
                );
              })}

              {/* Away 11 dots (attacking right -> left) */}
              {awaySlots.map((slot, idx) => {
                const basePitchX = slot.y; // 10..90
                const shift = (liveMatch.ballX - 50) * 0.25;
                const px = 8 + Math.min(96, Math.max(8, 35 + basePitchX * 0.65 + shift)) * 1.44;
                const py = 8 + (100 - slot.x) * 0.84;
                return (
                  <circle
                    key={`a-${idx}`}
                    cx={px}
                    cy={py}
                    r="2.6"
                    fill={awayClub.primaryColor}
                    stroke="#0B1117"
                    strokeWidth="0.8"
                    style={{ transition: 'cx 240ms ease-out, cy 240ms ease-out' }}
                  />
                );
              })}

              {/* Animated Match Ball */}
              <circle
                cx={8 + liveMatch.ballX * 1.44}
                cy={8 + liveMatch.ballY * 0.84}
                r="2.4"
                fill="#FFFFFF"
                stroke="#0B1117"
                strokeWidth="0.9"
                style={{ transition: 'cx 200ms ease-out, cy 200ms ease-out' }}
              />

              {/* Pitch Goal Flash Ring when GOAL! triggers */}
              {goalCelebration && (
                <circle
                  cx={goalCelebration.scoringTeam === 'home' ? 148 : 12}
                  cy={50}
                  r="8"
                  fill="none"
                  stroke={goalCelebration.isUserGoal ? '#10B981' : '#FB7185'}
                  strokeWidth="1.8"
                  className="animate-ping"
                />
              )}
            </svg>
          </div>

          {/* Match Stats Panel (100% Event-Driven) */}
          <div data-testid="match-stats-panel" className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Statistik Pertandingan
            </h3>

            {(
              [
                {
                  label: 'Penguasaan Bola',
                  home: `${liveMatch.stats.homePossession}%`,
                  away: `${liveMatch.stats.awayPossession}%`,
                  homeRatio: liveMatch.stats.homePossession,
                },
                {
                  label: 'Total Tembakan',
                  home: liveMatch.stats.homeShots,
                  away: liveMatch.stats.awayShots,
                  homeRatio:
                    (liveMatch.stats.homeShots /
                      Math.max(1, liveMatch.stats.homeShots + liveMatch.stats.awayShots)) *
                    100,
                },
                {
                  label: 'Tepat Sasaran',
                  home: liveMatch.stats.homeOnTarget,
                  away: liveMatch.stats.awayOnTarget,
                  homeRatio:
                    (liveMatch.stats.homeOnTarget /
                      Math.max(1, liveMatch.stats.homeOnTarget + liveMatch.stats.awayOnTarget)) *
                    100,
                },
                {
                  label: 'Expected Goals (xG)',
                  home: liveMatch.stats.homeXG.toFixed(2),
                  away: liveMatch.stats.awayXG.toFixed(2),
                  homeRatio:
                    (liveMatch.stats.homeXG /
                      Math.max(0.01, liveMatch.stats.homeXG + liveMatch.stats.awayXG)) *
                    100,
                },
                {
                  label: 'Penyelamatan Kiper',
                  home: liveMatch.stats.homeSaves ?? 0,
                  away: liveMatch.stats.awaySaves ?? 0,
                  homeRatio:
                    ((liveMatch.stats.homeSaves ?? 0) /
                      Math.max(1, (liveMatch.stats.homeSaves ?? 0) + (liveMatch.stats.awaySaves ?? 0))) *
                    100,
                },
                {
                  label: 'Umpan Kunci',
                  home: liveMatch.stats.homeKeyPasses ?? 0,
                  away: liveMatch.stats.awayKeyPasses ?? 0,
                  homeRatio:
                    ((liveMatch.stats.homeKeyPasses ?? 0) /
                      Math.max(
                        1,
                        (liveMatch.stats.homeKeyPasses ?? 0) + (liveMatch.stats.awayKeyPasses ?? 0)
                      )) *
                    100,
                },
                {
                  label: 'Tekel & Intersep',
                  home: (liveMatch.stats.homeTackles ?? 0) + (liveMatch.stats.homeInterceptions ?? 0),
                  away: (liveMatch.stats.awayTackles ?? 0) + (liveMatch.stats.awayInterceptions ?? 0),
                  homeRatio:
                    (((liveMatch.stats.homeTackles ?? 0) + (liveMatch.stats.homeInterceptions ?? 0)) /
                      Math.max(
                        1,
                        (liveMatch.stats.homeTackles ?? 0) +
                          (liveMatch.stats.homeInterceptions ?? 0) +
                          (liveMatch.stats.awayTackles ?? 0) +
                          (liveMatch.stats.awayInterceptions ?? 0)
                      )) *
                    100,
                },
                {
                  label: 'Dribel Sukses',
                  home: liveMatch.stats.homeDribbles ?? 0,
                  away: liveMatch.stats.awayDribbles ?? 0,
                  homeRatio:
                    ((liveMatch.stats.homeDribbles ?? 0) /
                      Math.max(
                        1,
                        (liveMatch.stats.homeDribbles ?? 0) + (liveMatch.stats.awayDribbles ?? 0)
                      )) *
                    100,
                },
                {
                  label: 'Pelanggaran (Offside)',
                  home: `${liveMatch.stats.homeFouls} (${liveMatch.stats.homeOffsides ?? 0})`,
                  away: `${liveMatch.stats.awayFouls} (${liveMatch.stats.awayOffsides ?? 0})`,
                  homeRatio:
                    (liveMatch.stats.homeFouls /
                      Math.max(1, liveMatch.stats.homeFouls + liveMatch.stats.awayFouls)) *
                    100,
                },
                {
                  label: 'Tendangan Sudut',
                  home: liveMatch.stats.homeCorners,
                  away: liveMatch.stats.awayCorners,
                  homeRatio:
                    (liveMatch.stats.homeCorners /
                      Math.max(1, liveMatch.stats.homeCorners + liveMatch.stats.awayCorners)) *
                    100,
                },
              ] as const
            ).map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-bold text-white">{row.home}</span>
                  <span className="text-slate-400">{row.label}</span>
                  <span className="font-bold text-white">{row.away}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(0, row.homeRatio))}%`,
                      backgroundColor: homeClub.primaryColor,
                    }}
                  />
                  <div
                    className="h-full flex-1"
                    style={{ backgroundColor: awayClub.primaryColor }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Minute-by-Minute Commentary + Post-Match Highlights Tab */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
          {liveMatch.isFullTime ? (
            <div className="space-y-3">
              <div
                role="tablist"
                aria-label="Ringkasan Pasca Pertandingan"
                className="inline-flex w-full rounded-xl border border-slate-800 bg-[#0B1117] p-1 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={postMatchTab === 'highlights'}
                  onClick={() => setPostMatchTab('highlights')}
                  className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    postMatchTab === 'highlights'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Match Highlights</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={postMatchTab === 'commentary'}
                  onClick={() => setPostMatchTab('commentary')}
                  className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    postMatchTab === 'commentary'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>Komentar ({liveMatch.events.length})</span>
                </button>
              </div>

              {postMatchTab === 'highlights' &&
                (() => {
                  const highlights = buildMatchHighlights(liveMatch, homeClub, awayClub);
                  const postAnalysis = buildPostMatchTacticalAnalysis(
                    liveMatch,
                    homeClub,
                    awayClub,
                    userClubId
                  );
                  const totalCards = highlights.counts.yellowCards + highlights.counts.redCards;
                  return (
                    <div
                      role="tabpanel"
                      data-testid="match-highlights"
                      className="space-y-3"
                    >
                      <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 text-xs text-slate-200 leading-relaxed space-y-2.5">
                        <p>{highlights.summaryText}</p>
                        {highlights.tacticalReasons.length > 0 && (
                          <div
                            data-testid="match-tactical-story"
                            className="pt-2 border-t border-slate-800/80 space-y-1"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                              Mengapa Laga Berjalan Seperti Ini
                            </div>
                            <ul className="space-y-1 text-slate-300">
                              {highlights.tacticalReasons.map((reason, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-emerald-400 mt-0.5" aria-hidden="true">•</span>
                                  <span>{reason}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Post-Match Tactical Analysis Report */}
                      <div
                        data-testid="postmatch-tactical-analysis"
                        className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                          <span
                            className={`font-bold ${
                              postAnalysis.verdictTone === 'success'
                                ? 'text-emerald-400'
                                : postAnalysis.verdictTone === 'warning'
                                ? 'text-amber-300'
                                : 'text-sky-300'
                            }`}
                          >
                            {postAnalysis.verdictTitle}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {postAnalysis.dominantArea}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 tabular-nums">
                          {postAnalysis.bestPlayer && (
                            <div className="rounded-lg bg-[#111A24] border border-slate-800 p-2">
                              <div className="text-[10px] text-emerald-400 font-semibold">
                                Pemain Terbaik
                              </div>
                              <div className="font-bold text-white truncate">
                                {postAnalysis.bestPlayer.name} ({postAnalysis.bestPlayer.teamShort})
                              </div>
                              <div className="text-[11px] text-emerald-300">
                                Rating {postAnalysis.bestPlayer.rating.toFixed(1)}
                              </div>
                            </div>
                          )}
                          {postAnalysis.worstPlayer && (
                            <div className="rounded-lg bg-[#111A24] border border-slate-800 p-2">
                              <div className="text-[10px] text-amber-400 font-semibold">
                                Perlu Evaluasi
                              </div>
                              <div className="font-bold text-white truncate">
                                {postAnalysis.worstPlayer.name} ({postAnalysis.worstPlayer.teamShort})
                              </div>
                              <div className="text-[11px] text-amber-300">
                                Rating {postAnalysis.worstPlayer.rating.toFixed(1)}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1 text-[11px] text-slate-300 leading-relaxed">
                          <p>{postAnalysis.formationEffectiveness}</p>
                          <p>{postAnalysis.staminaReport}</p>
                          <p>{postAnalysis.chancesAndPassingReport}</p>
                          <p>{postAnalysis.defensiveReport}</p>
                          <p className="text-slate-400">{postAnalysis.tacticalChangesReport}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center text-xs tabular-nums">
                        <div className="rounded-xl border border-slate-800 bg-[#0B1117] py-2 px-1">
                          <div className="text-[11px] text-slate-400">Gol</div>
                          <div className="font-bold text-emerald-400 text-sm">
                            {highlights.counts.goals}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0B1117] py-2 px-1">
                          <div className="text-[11px] text-slate-400">Kartu</div>
                          <div className="font-bold text-amber-400 text-sm">{totalCards}</div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0B1117] py-2 px-1">
                          <div className="text-[11px] text-slate-400">VAR</div>
                          <div className="font-bold text-violet-300 text-sm">
                            {highlights.counts.varReviews}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0B1117] py-2 px-1">
                          <div className="text-[11px] text-slate-400">Cedera</div>
                          <div className="font-bold text-orange-400 text-sm">
                            {highlights.counts.injuries}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-800 bg-[#0B1117] py-2 px-1">
                          <div className="text-[11px] text-slate-400">Sub</div>
                          <div className="font-bold text-sky-400 text-sm">
                            {highlights.counts.substitutions}
                          </div>
                        </div>
                      </div>

                      {highlights.keyEvents.length === 0 ? (
                        <div className="rounded-xl border border-slate-800/80 bg-[#0B1117]/60 p-4 text-center text-xs text-slate-400">
                          Tidak ada kejadian menonjol (kartu, VAR, cedera, gol, atau substitusi) pada laga ini.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-800/80 max-h-[300px] overflow-y-auto pr-1">
                          {highlights.keyEvents.map((item) => {
                            const labelColor =
                              item.type === 'goal'
                                ? 'text-emerald-400'
                                : item.type === 'yellow'
                                ? 'text-amber-400'
                                : item.type === 'red'
                                ? 'text-rose-400'
                                : item.type === 'injury'
                                ? 'text-orange-400'
                                : item.type === 'var'
                                ? 'text-violet-300'
                                : 'text-sky-400';

                            return (
                              <div key={item.id} className="py-2.5 flex items-start gap-3">
                                <span className="text-xs font-bold text-slate-300 tabular-nums w-8 shrink-0">
                                  {item.minute}&apos;
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide">
                                    <span className={labelColor}>{item.categoryLabel}</span>
                                    <span className="text-slate-500">·</span>
                                    <span className="text-slate-300">{item.teamShortName}</span>
                                  </div>
                                  <p className="text-xs text-slate-200 leading-relaxed mt-0.5">
                                    {item.text}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {postMatchTab === 'commentary' && (
                <div className="divide-y divide-slate-800/80 max-h-[430px] overflow-y-auto pr-1">
                  {liveMatch.events.map((ev) => {
                    const badgeLabel =
                      ev.type === 'goal'
                        ? 'GOL'
                        : ev.type === 'yellow'
                        ? 'KUNING'
                        : ev.type === 'red'
                        ? 'MERAH'
                        : ev.type === 'injury'
                        ? 'CEDERA'
                        : ev.type === 'var'
                        ? 'VAR'
                        : ev.type === 'sub'
                        ? 'SUB'
                        : ev.type === 'save'
                        ? 'TEPIS'
                        : ev.type === 'key_pass'
                        ? 'KUNCI'
                        : ev.type === 'tackle'
                        ? 'TEKEL'
                        : ev.type === 'interception'
                        ? 'INTERSEP'
                        : ev.type === 'dribble'
                        ? 'DRIBEL'
                        : ev.type === 'offside'
                        ? 'OFFSIDE'
                        : ev.type === 'free_kick'
                        ? 'BEBAS'
                        : ev.type === 'corner'
                        ? 'SUDUT'
                        : ev.type === 'halftime'
                        ? 'HT'
                        : ev.type === 'fulltime'
                        ? 'FT'
                        : 'INFO';

                    const badgeClass =
                      ev.type === 'goal'
                        ? 'text-emerald-400'
                        : ev.type === 'yellow'
                        ? 'text-amber-400'
                        : ev.type === 'red'
                        ? 'text-rose-400'
                        : ev.type === 'injury'
                        ? 'text-orange-400'
                        : ev.type === 'var'
                        ? 'text-violet-300'
                        : ev.type === 'sub'
                        ? 'text-sky-400'
                        : ev.type === 'key_pass' || ev.type === 'dribble'
                        ? 'text-emerald-300'
                        : 'text-slate-400';

                    return (
                      <div key={ev.id} className="py-2.5 flex items-start gap-3">
                        <span className="text-xs font-bold text-slate-300 tabular-nums w-8 shrink-0">
                          {ev.minute}&apos;
                        </span>
                        <div className="min-w-0">
                          <span className={`text-[11px] font-bold tracking-wide mr-2 ${badgeClass}`}>
                            {badgeLabel}
                          </span>
                          <span className="text-xs text-slate-200 leading-relaxed">{ev.text}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Komentar Langsung</h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {liveMatch.events.length} Kejadian
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 max-h-[430px] overflow-y-auto pr-1">
                {liveMatch.events.map((ev) => {
                  const badgeLabel =
                    ev.type === 'goal'
                      ? 'GOL'
                      : ev.type === 'yellow'
                      ? 'KUNING'
                      : ev.type === 'red'
                      ? 'MERAH'
                      : ev.type === 'injury'
                      ? 'CEDERA'
                      : ev.type === 'var'
                      ? 'VAR'
                      : ev.type === 'sub'
                      ? 'SUB'
                      : ev.type === 'save'
                      ? 'TEPIS'
                      : ev.type === 'key_pass'
                      ? 'KUNCI'
                      : ev.type === 'tackle'
                      ? 'TEKEL'
                      : ev.type === 'interception'
                      ? 'INTERSEP'
                      : ev.type === 'dribble'
                      ? 'DRIBEL'
                      : ev.type === 'offside'
                      ? 'OFFSIDE'
                      : ev.type === 'free_kick'
                      ? 'BEBAS'
                      : ev.type === 'corner'
                      ? 'SUDUT'
                      : ev.type === 'halftime'
                      ? 'HT'
                      : ev.type === 'fulltime'
                      ? 'FT'
                      : 'INFO';

                  const badgeClass =
                    ev.type === 'goal'
                      ? 'text-emerald-400'
                      : ev.type === 'yellow'
                      ? 'text-amber-400'
                      : ev.type === 'red'
                      ? 'text-rose-400'
                      : ev.type === 'injury'
                      ? 'text-orange-400'
                      : ev.type === 'var'
                      ? 'text-violet-300'
                      : ev.type === 'sub'
                      ? 'text-sky-400'
                      : ev.type === 'key_pass' || ev.type === 'dribble'
                      ? 'text-emerald-300'
                      : 'text-slate-400';

                  return (
                    <div key={ev.id} className="py-2.5 flex items-start gap-3">
                      <span className="text-xs font-bold text-slate-300 tabular-nums w-8 shrink-0">
                        {ev.minute}&apos;
                      </span>
                      <div className="min-w-0">
                        <span className={`text-[11px] font-bold tracking-wide mr-2 ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                        <span className="text-xs text-slate-200 leading-relaxed">{ev.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Substitution Modal */}
      {subModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#111A24] p-5 space-y-4 max-h-[88dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 id="sub-modal-title" className="text-lg font-bold text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Substitusi Pemain ({subsUsed}/5)</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedOutId
                    ? 'Pilih pemain cadangan yang akan masuk.'
                    : 'Langkah 1: Pilih pemain di lapangan yang akan diganti.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup panel substitusi"
                onClick={() => {
                  setSubModalOpen(false);
                  setSelectedOutId(null);
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!selectedOutId ? (
              <div className="divide-y divide-slate-800/80">
                {activeLineupIds.map((pid) => {
                  const p = userClub.players.find((pl) => pl.id === pid);
                  if (!p || redCardIds.includes(p.id)) return null;
                  const stam = Math.round(liveMatch.playerStamina[p.id] ?? p.stamina);
                  const injuredInMatch = (isUserHome ? liveMatch.homeInjuredIds : liveMatch.awayInjuredIds)?.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedOutId(p.id)}
                      className="w-full min-h-[54px] py-2.5 px-2 flex items-center justify-between text-left hover:bg-[#182330] rounded-lg cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-bold text-slate-300 w-9">{p.position}</span>
                        <span className="text-sm font-semibold text-white">{p.name}</span>
                        {injuredInMatch && (
                          <span className="text-[11px] font-semibold text-orange-400">Cedera</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className={stam < 55 ? 'text-rose-400 font-bold' : 'text-slate-300'}>
                          Stamina {stam}%
                        </span>
                        <span className="font-bold text-emerald-400">OVR {p.ovr}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedOutId(null)}
                  className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                >
                  &larr; Ganti pilihan pemain keluar
                </button>
                <div className="divide-y divide-slate-800/80">
                  {benchOptions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSubstitute(selectedOutId, p.id);
                        setSelectedOutId(null);
                        setSubModalOpen(false);
                      }}
                      className="w-full min-h-[54px] py-2.5 px-2 flex items-center justify-between text-left hover:bg-[#182330] rounded-lg cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-bold text-emerald-400 w-9">{p.position}</span>
                        <span className="text-sm font-semibold text-white">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="text-slate-300">Stamina {p.stamina}%</span>
                        <span className="font-bold text-emerald-400">OVR {p.ovr}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Center-screen Animated GOAL! Celebration Overlay */}
      <AnimatePresence>
        {goalCelebration && (
          <motion.div
            key={goalCelebration.eventId}
            data-testid="goal-overlay"
            role="status"
            aria-live="assertive"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none px-4 bg-black/45 backdrop-blur-[2px]"
          >
            <div className="relative flex items-center justify-center w-full max-w-md">
              {/* Expanding stadium shockwave ring */}
              <motion.div
                initial={{ scale: 0.65, opacity: 0.75 }}
                animate={{ scale: 1.45, opacity: 0 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
                className={`absolute inset-0 rounded-3xl border-2 ${
                  goalCelebration.isUserGoal ? 'border-emerald-400' : 'border-rose-400'
                }`}
              />

              {/* Main Broadcast Goal Card */}
              <motion.div
                initial={{ scale: 0.72, y: 18, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.92, y: -12, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                className={`relative w-full overflow-hidden rounded-2xl border-2 bg-[#0B1117]/95 shadow-2xl ${
                  goalCelebration.isUserGoal
                    ? 'border-emerald-400 shadow-emerald-500/25'
                    : 'border-rose-400 shadow-rose-500/25'
                }`}
              >
                {/* Top club color bar */}
                <div
                  className="h-2 w-full"
                  style={{ backgroundColor: goalCelebration.scoringClub.primaryColor }}
                />

                {/* Diagonal broadcast light sweep */}
                <motion.div
                  initial={{ x: '-120%' }}
                  animate={{ x: '220%' }}
                  transition={{ duration: 0.85, ease: 'easeInOut', delay: 0.08 }}
                  className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                />

                <div className="relative px-6 py-5 text-center space-y-3">
                  {/* Club + Minute + Live Score Header */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubCrest
                        shortName={goalCelebration.scoringClub.shortName}
                        primaryColor={goalCelebration.scoringClub.primaryColor}
                        secondaryColor={goalCelebration.scoringClub.secondaryColor}
                        shape={goalCelebration.scoringClub.emblemShape}
                        size={30}
                      />
                      <span className="font-semibold text-white truncate">
                        {goalCelebration.scoringClub.name}
                      </span>
                    </div>
                    <span
                      className={`font-bold uppercase tracking-wider shrink-0 tabular-nums ${
                        goalCelebration.isUserGoal ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {goalCelebration.minute}&apos; ·{' '}
                      {goalCelebration.isUserGoal ? 'GOL TIM ANDA' : 'GOL LAWAN'}
                    </span>
                  </div>

                  {/* Hero GOAL! Headline */}
                  <motion.div
                    initial={{ scale: 0.85 }}
                    animate={{ scale: [0.85, 1.08, 1] }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className={`text-6xl sm:text-7xl font-black italic uppercase tracking-wider leading-none ${
                      goalCelebration.isUserGoal ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    GOAL!
                  </motion.div>

                  {/* Scorer & Assist */}
                  <div>
                    <div className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      {goalCelebration.scorerName}
                    </div>
                    {goalCelebration.assistName && (
                      <div className="text-xs text-slate-400 mt-0.5">
                        Umpan: {goalCelebration.assistName}
                      </div>
                    )}
                  </div>

                  {/* Updated Scoreline */}
                  <div className="pt-1 flex items-center justify-center gap-3 text-base sm:text-lg font-bold text-white tabular-nums">
                    <span className="text-slate-300">{goalCelebration.homeShortName}</span>
                    <span className="rounded-lg bg-[#16222F] border border-slate-700 px-3.5 py-1 text-xl tracking-wider">
                      {goalCelebration.homeGoals} - {goalCelebration.awayGoals}
                    </span>
                    <span className="text-slate-300">{goalCelebration.awayShortName}</span>
                  </div>
                </div>

                {/* Short duration auto-dismiss progress bar */}
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 1.95, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className={`h-1 w-full ${
                    goalCelebration.isUserGoal ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                />
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Real-World IFAB VAR Broadcast Animation Overlay (>= 10s Dramatic Tension) */}
      <AnimatePresence>
        {pendingVar && (
          <motion.div
            key={pendingVar.id}
            data-testid="var-overlay"
            data-var-stage={varStage}
            role="status"
            aria-live="assertive"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          >
            {/* Dramatic stage-reactive stadium spotlight glow */}
            <div
              className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
                varStage === 'infraction'
                  ? 'bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.22)_0%,transparent_62%)]'
                  : varStage === 'complete'
                  ? 'bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.22)_0%,transparent_62%)]'
                  : varStage === 'decision'
                  ? pendingVar.decision === 'GOAL_AWARDED' ||
                    pendingVar.decision === 'NO_PENALTY' ||
                    pendingVar.decision === 'NO_RED_CARD'
                    ? 'bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.28)_0%,transparent_65%)]'
                    : pendingVar.decision === 'PENALTY_AWARDED' ||
                      pendingVar.decision === 'MISTAKEN_IDENTITY_FIXED'
                    ? 'bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.28)_0%,transparent_65%)]'
                    : 'bg-[radial-gradient(circle_at_center,rgba(244,63,94,0.28)_0%,transparent_65%)]'
                  : 'bg-[radial-gradient(circle_at_center,rgba(139,92,246,0.24)_0%,transparent_62%)]'
              }`}
            />

            <div className="relative w-full max-w-md">
              {/* Expanding outer tension pulse ring */}
              <motion.div
                key={`ring-${varStage}`}
                initial={{ scale: 0.94, opacity: 0.7 }}
                animate={{ scale: 1.07, opacity: 0 }}
                transition={{ duration: 1.15, ease: 'easeOut' }}
                className={`pointer-events-none absolute -inset-2 rounded-3xl border-2 ${
                  varStage === 'infraction'
                    ? 'border-amber-400/70'
                    : varStage === 'complete'
                    ? 'border-emerald-400/70'
                    : varStage === 'decision'
                    ? 'border-white/70'
                    : 'border-violet-400/70'
                }`}
              />

              <motion.div
                initial={{ scale: 0.88, y: 18, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.94, y: -12, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                className={`relative w-full overflow-hidden rounded-2xl border-2 bg-[#0B1117] shadow-2xl transition-colors duration-300 ${
                  varStage === 'infraction'
                    ? 'border-amber-400/80 shadow-amber-950/60'
                    : varStage === 'complete'
                    ? 'border-emerald-400/80 shadow-emerald-950/60'
                    : varStage === 'decision'
                    ? pendingVar.decision === 'GOAL_AWARDED' ||
                      pendingVar.decision === 'NO_PENALTY' ||
                      pendingVar.decision === 'NO_RED_CARD'
                      ? 'border-emerald-400 shadow-emerald-950/70'
                      : pendingVar.decision === 'PENALTY_AWARDED' ||
                        pendingVar.decision === 'MISTAKEN_IDENTITY_FIXED'
                      ? 'border-amber-400 shadow-amber-950/70'
                      : 'border-rose-400 shadow-rose-950/70'
                    : 'border-violet-400/80 shadow-violet-950/60'
                }`}
              >
                {/* Continuous 11.2s top broadcast tension bar */}
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 11.2, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="h-1 w-full bg-gradient-to-r from-violet-400 via-amber-400 to-emerald-400"
                />

                {/* Top IFAB Broadcast Strip */}
                <div className="flex items-center justify-between bg-[#141D2A] border-b border-slate-800 px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2 font-bold tracking-wider text-violet-300">
                    <span className="inline-block h-2 w-2 rounded-full bg-rose-500 animate-ping" aria-hidden="true" />
                    <Tv className="h-4 w-4 text-violet-400" aria-hidden="true" />
                    <span>IFAB VAR PROTOCOL</span>
                  </div>
                  <div className="flex items-center gap-2 font-bold text-slate-300 tabular-nums">
                    <span className="rounded bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-[10px] text-violet-300">
                      00:{String(varElapsedSec).padStart(2, '0')}
                    </span>
                    <span>
                      {pendingVar.minute}&apos; · {pendingVar.categoryLabel}
                    </span>
                  </div>
                </div>

                {/* 5-Step Progress Indicator */}
                <div className="grid grid-cols-5 gap-1 bg-[#0E1520] px-4 py-2 border-b border-slate-800/80 text-[10px] font-bold uppercase tracking-wide text-center">
                  {(
                    [
                      { key: 'var', label: 'VAR' },
                      { key: 'checking', label: 'Checking' },
                      { key: 'infraction', label: 'Pelanggaran' },
                      { key: 'complete', label: 'Complete' },
                      { key: 'decision', label: 'Decision' },
                    ] as const
                  ).map((step, idx) => {
                    const stageOrder: VarStage[] = ['var', 'checking', 'infraction', 'complete', 'decision'];
                    const currentIdx = stageOrder.indexOf(varStage);
                    const active = idx === currentIdx;
                    const done = idx < currentIdx;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-md py-1 px-1 transition-colors ${
                          active
                            ? varStage === 'infraction'
                              ? 'bg-amber-400 text-slate-950'
                              : varStage === 'complete'
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-violet-500 text-slate-950'
                            : done
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-900 text-slate-500'
                        }`}
                      >
                        {step.label}
                      </div>
                    );
                  })}
                </div>

                {/* Animated Stage Body with Dramatic Broadcast Viewfinder Corners */}
                <div className="relative px-5 py-7 text-center space-y-4 overflow-hidden min-h-[218px] flex flex-col justify-center">
                  {/* Viewfinder corner brackets */}
                  <span className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 border-t-2 border-l-2 border-slate-600/80" />
                  <span className="pointer-events-none absolute top-3 right-3 h-3.5 w-3.5 border-t-2 border-r-2 border-slate-600/80" />
                  <span className="pointer-events-none absolute bottom-3 left-3 h-3.5 w-3.5 border-b-2 border-l-2 border-slate-600/80" />
                  <span className="pointer-events-none absolute bottom-3 right-3 h-3.5 w-3.5 border-b-2 border-r-2 border-slate-600/80" />

                  {/* Dramatic broadcast scanline sweep during active checking */}
                  {(varStage === 'checking' || varStage === 'infraction') && (
                    <motion.div
                      initial={{ y: '-100%' }}
                      animate={{ y: '280%' }}
                      transition={{ repeat: Infinity, duration: 1.15, ease: 'linear' }}
                      className={`pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-transparent ${
                        varStage === 'infraction' ? 'via-amber-400/20' : 'via-violet-400/20'
                      } to-transparent`}
                    />
                  )}

                  <AnimatePresence mode="wait">
                    {varStage === 'var' && (
                      <motion.div
                        key="stage-var"
                        initial={{ scale: 0.72, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 1.08, opacity: 0 }}
                        transition={{ duration: 0.3 }}
                        className="relative space-y-3"
                      >
                        <div className="relative mx-auto inline-flex items-center justify-center">
                          <motion.div
                            initial={{ scale: 0.85, opacity: 0.8 }}
                            animate={{ scale: 1.55, opacity: 0 }}
                            transition={{ repeat: Infinity, duration: 1.1, ease: 'easeOut' }}
                            className="absolute inset-0 rounded-xl border-2 border-violet-400"
                          />
                          <div className="relative inline-flex h-16 w-28 items-center justify-center overflow-hidden rounded-xl border-2 border-violet-400 bg-violet-500/20 shadow-[0_0_24px_rgba(139,92,246,0.45)]">
                            <motion.div
                              initial={{ x: '-130%' }}
                              animate={{ x: '220%' }}
                              transition={{ duration: 0.9, ease: 'easeInOut', delay: 0.15 }}
                              className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                            />
                            <span
                              className="relative text-4xl font-black tracking-widest text-white"
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              VAR
                            </span>
                          </div>
                        </div>
                        <div className="text-sm font-bold uppercase tracking-[0.2em] text-violet-300">
                          Video Assistant Referee
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {pendingVar.initialCallText}
                        </p>
                      </motion.div>
                    )}

                    {varStage === 'checking' && (
                      <motion.div
                        key="stage-checking"
                        initial={{ y: 14, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -12, opacity: 0 }}
                        transition={{ duration: 0.28 }}
                        className="space-y-3"
                      >
                        <div className="flex items-center justify-center gap-2 text-violet-300">
                          <ScanEye className="h-6 w-6 animate-pulse" aria-hidden="true" />
                          <span
                            className="text-3xl sm:text-4xl font-black uppercase tracking-wider text-white"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            VAR CHECKING
                          </span>
                        </div>
                        {/* Multi-angle video calibration monitor */}
                        <div className="mx-auto max-w-xs rounded-xl border border-violet-500/40 bg-[#0F1926] p-3 space-y-2 shadow-inner">
                          <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-400">
                            <span className="inline-flex items-center gap-1 text-rose-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                              REC · CAM 4A
                            </span>
                            <span className="tabular-nums text-sky-300">FRAME SYNC 120FPS</span>
                          </div>
                          <div className="relative h-14 rounded-lg bg-[#0D4A2E] border border-emerald-700/60 overflow-hidden flex items-center justify-center">
                            {/* Pitch markings */}
                            <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
                            <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
                            {/* Defender calibration line */}
                            <div className="absolute inset-y-0 left-1/2 w-0.5 bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
                            {/* Sweeping attacker offside/contact line */}
                            <motion.div
                              animate={{ x: [-42, 42, -42] }}
                              transition={{ repeat: Infinity, duration: 1.25, ease: 'easeInOut' }}
                              className="h-full w-0.5 bg-rose-400 shadow-[0_0_10px_#fb7185]"
                            />
                            <span className="relative z-10 rounded bg-black/75 border border-slate-700 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-slate-100">
                              {pendingVar.requiresOnFieldReview
                                ? 'ON-FIELD REVIEW (MONITOR)'
                                : 'GARIS KALIBRASI RUANG VAR'}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold text-slate-300">
                            Kategori: {pendingVar.categoryLabel}
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {varStage === 'infraction' && (
                      <motion.div
                        key="stage-infraction"
                        initial={{ scale: 0.88, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.96, opacity: 0 }}
                        transition={{ duration: 0.26 }}
                        className="space-y-3"
                      >
                        <div className="relative inline-flex items-center gap-2 rounded-full border border-amber-400/70 bg-amber-500/20 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.35)]">
                          <AlertTriangle className="h-3.5 w-3.5 animate-bounce" aria-hidden="true" />
                          <span>Pelanggaran Terdeteksi</span>
                        </div>
                        <motion.div
                          animate={{ scale: [1, 1.03, 1] }}
                          transition={{ repeat: Infinity, duration: 1.15, ease: 'easeInOut' }}
                          className="text-2xl sm:text-3xl font-black uppercase tracking-wide text-amber-300 leading-tight drop-shadow-[0_2px_10px_rgba(245,158,11,0.35)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {pendingVar.infractionLabel}
                        </motion.div>
                        <div className="rounded-xl border border-amber-500/35 bg-[#111A24] p-3 text-xs text-slate-200 space-y-1.5">
                          <div>
                            <span className="text-slate-400">Pemain Terlibat: </span>
                            <strong className="text-white">{pendingVar.subjectPlayerName}</strong>
                            {pendingVar.correctPlayerName && (
                              <span className="text-amber-300 font-semibold">
                                {' '}
                                &rarr; {pendingVar.correctPlayerName}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {pendingVar.requiresOnFieldReview
                              ? 'Wasit utama memeriksa ulang sudut lambat di monitor tepi lapangan.'
                              : 'Ruang VAR mengunci bukti sudut kamera & garis kalibrasi faktual.'}
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {varStage === 'complete' && (
                      <motion.div
                        key="stage-complete"
                        initial={{ scale: 0.82, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.26 }}
                        className="space-y-3"
                      >
                        <div className="relative mx-auto inline-flex items-center justify-center">
                          <motion.div
                            initial={{ scale: 0.8, opacity: 0.85 }}
                            animate={{ scale: 1.7, opacity: 0 }}
                            transition={{ duration: 0.9, ease: 'easeOut' }}
                            className="absolute inset-0 rounded-full border-2 border-emerald-400"
                          />
                          <div className="relative inline-flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400 bg-emerald-500/20 text-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.45)]">
                            <MonitorCheck className="h-7 w-7" aria-hidden="true" />
                          </div>
                        </div>
                        <div
                          className="text-3xl font-black uppercase tracking-wider text-emerald-400"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          VAR CHECKING COMPLETE
                        </div>
                        <p className="text-xs text-slate-300">
                          Analisis 100% tuntas. Wasit kembali ke lapangan untuk mengumumkan keputusan final...
                        </p>
                      </motion.div>
                    )}

                    {varStage === 'decision' && (
                      <motion.div
                        key="stage-decision"
                        initial={{ scale: 1.16, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 440, damping: 20 }}
                        className="space-y-3"
                      >
                        <div className="text-[11px] font-bold uppercase tracking-[0.26em] text-slate-300">
                          DECISION
                        </div>
                        {(() => {
                          const dec = pendingVar.decision;
                          const colorClass =
                            dec === 'GOAL_AWARDED' || dec === 'NO_PENALTY' || dec === 'NO_RED_CARD'
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_28px_rgba(16,185,129,0.35)]'
                              : dec === 'PENALTY_AWARDED' || dec === 'MISTAKEN_IDENTITY_FIXED'
                              ? 'border-amber-400 bg-amber-500/20 text-amber-300 shadow-[0_0_28px_rgba(245,158,11,0.35)]'
                              : 'border-rose-400 bg-rose-500/20 text-rose-300 shadow-[0_0_28px_rgba(244,63,94,0.35)]';
                          return (
                            <div
                              className={`relative overflow-hidden rounded-xl border-2 px-4 py-3.5 text-3xl sm:text-4xl font-black uppercase tracking-wider leading-none ${colorClass}`}
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              <motion.div
                                initial={{ x: '-120%' }}
                                animate={{ x: '220%' }}
                                transition={{ duration: 0.75, ease: 'easeInOut' }}
                                className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                              />
                              <span className="relative">{pendingVar.decisionHeadline}</span>
                            </div>
                          );
                        })()}
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {pendingVar.decisionDetail}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Footer with subtle skip/continue action */}
                <div className="flex items-center justify-between border-t border-slate-800 bg-[#0E1520] px-4 py-2.5 text-[11px] text-slate-400">
                  <span>
                    {pendingVar.team === 'home' ? homeClub.name : awayClub.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onResolveVar()}
                    className="font-semibold text-violet-300 hover:text-white cursor-pointer"
                  >
                    {varStage === 'decision' ? 'Lanjutkan Laga' : 'Langsung ke Keputusan'}
                  </button>
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

