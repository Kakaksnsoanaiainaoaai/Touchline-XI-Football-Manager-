import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Coins,
  Crown,
  Dumbbell,
  Flag,
  Layers,
  Minus,
  Shield,
  Sliders,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { formatCurrency } from '../engine/data';
import { buildSquadSelectionWarnings, getMatchPrepLabel } from '../engine/squadIntel';
import {
  calculateTeamChemistry,
  calculateTeamStrength,
  DETAILED_ROLE_CATALOG,
  FORMATIONS,
  getAvailableRolesForSlot,
  getFormationProfile,
  getPlayerMatchCondition,
  getPlayerMoraleIndicator,
  getPositionFit,
  getSlotDetailedRole,
  getSlotInstructions,
  resolveClubLeadershipAndSetPieces,
  TEAM_TACTIC_PRESETS,
  type MoraleTrend,
} from '../engine/tactics';
import type {
  Club,
  DetailedPlayerRole,
  FormationId,
  MatchPreparationFocus,
  Player,
  PlayerInstructions,
  Position,
  SetPieceTactics,
  TacticalSliders,
  Tactics,
  TeamTacticPreset,
} from '../engine/types';
import { SquadDepthChart } from './SquadDepthChart';
import {
  DepthRelationshipsPanel,
  RolesInstructionsPanel,
  SetPiecesCaptainPanel,
  TacticsSlidersPrepPanel,
} from './SquadStrategyPanels';

interface SquadTacticsViewProps {
  club: Club;
  currentWeek: number;
  trainingUsedThisWeek: number;
  matchPreparation: MatchPreparationFocus | null;
  matchPreparationLocked: boolean;
  onChangeFormation: (formation: FormationId) => void;
  onUpdateTactics: (tactics: Tactics) => void;
  onSelectPreset: (preset: TeamTacticPreset) => void;
  onUpdateSliders: (sliders: TacticalSliders) => void;
  onUpdateSlotRole: (slotIndex: number, role: DetailedPlayerRole) => void;
  onUpdateSlotInstructions: (slotIndex: number, instructions: PlayerInstructions) => void;
  onSetCaptain: (playerId: string) => void;
  onSetSetPieces: (setPieces: SetPieceTactics) => void;
  onSelectMatchPreparation: (focus: MatchPreparationFocus) => void;
  onSwapSlot: (slotIndex: number, playerId: string) => void;
  onAutoPickLineup: () => void;
  onTrainPlayer: (playerId: string) => void;
  onSellPlayer: (playerId: string) => void;
}

type SquadSubTab = 'formation' | 'roles' | 'tactics' | 'setpieces' | 'roster' | 'depth';
type PosFilter = 'ALL' | Position;
type SortKey = 'ovr' | 'stamina' | 'morale' | 'goals' | 'value';

function MoraleTrendIcon({ trend, className }: { trend: MoraleTrend; className?: string }) {
  if (trend === 'up') {
    return <TrendingUp className={className} aria-hidden="true" />;
  }
  if (trend === 'down') {
    return <TrendingDown className={className} aria-hidden="true" />;
  }
  return <Minus className={className} aria-hidden="true" />;
}

export function SquadTacticsView({
  club,
  currentWeek,
  trainingUsedThisWeek,
  matchPreparation,
  matchPreparationLocked,
  onChangeFormation,
  onUpdateTactics,
  onSelectPreset,
  onUpdateSliders,
  onUpdateSlotRole,
  onUpdateSlotInstructions,
  onSetCaptain,
  onSetSetPieces,
  onSelectMatchPreparation,
  onSwapSlot,
  onAutoPickLineup,
  onTrainPlayer,
  onSellPlayer,
}: SquadTacticsViewProps) {
  const [subTab, setSubTab] = useState<SquadSubTab>('formation');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('ovr');
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);

  const slots = FORMATIONS[club.tactics.formation];
  const formationProfile = getFormationProfile(club.tactics.formation);
  const strength = calculateTeamStrength(club);
  const chemistry = calculateTeamChemistry(club);
  const warnings = useMemo(() => buildSquadSelectionWarnings(club), [club]);
  const leadership = useMemo(() => resolveClubLeadershipAndSetPieces(club), [club]);
  const playerMap = useMemo(() => new Map(club.players.map((p) => [p.id, p])), [club.players]);

  const starterSet = useMemo(() => new Set(club.lineupIds), [club.lineupIds]);
  const nonStarters = useMemo(
    () =>
      club.players
        .filter((p) => !starterSet.has(p.id))
        .sort((a, b) => {
          const aReady = a.suspendedMatches === 0 && (a.injuredMatches ?? 0) === 0 ? 1 : 0;
          const bReady = b.suspendedMatches === 0 && (b.injuredMatches ?? 0) === 0 ? 1 : 0;
          if (bReady !== aReady) return bReady - aReady;
          return b.ovr - a.ovr;
        }),
    [club.players, starterSet]
  );

  // Split 7-man Matchday Bench vs Non-Matchday Reserves
  const benchPlayers = useMemo(() => nonStarters.slice(0, 7), [nonStarters]);
  const reservePlayers = useMemo(() => nonStarters.slice(7), [nonStarters]);
  const benchSet = useMemo(() => new Set(benchPlayers.map((p) => p.id)), [benchPlayers]);

  const avgMorale = useMemo(
    () =>
      Math.round(
        club.players.reduce((sum, p) => sum + p.morale, 0) / Math.max(1, club.players.length)
      ),
    [club.players]
  );

  const filteredRoster = useMemo(() => {
    return club.players
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .sort((a, b) => {
        if (sortBy === 'stamina') return b.stamina - a.stamina;
        if (sortBy === 'morale') return b.morale - a.morale || b.ovr - a.ovr;
        if (sortBy === 'goals') return b.goals - a.goals || b.ovr - a.ovr;
        if (sortBy === 'value') return b.value - a.value;
        return b.ovr - a.ovr;
      });
  }, [club.players, posFilter, sortBy]);

  const handlePitchSlotClick = (slotIdx: number) => {
    if (selectedSlotIdx === null) {
      setSelectedSlotIdx(slotIdx);
      return;
    }
    if (selectedSlotIdx === slotIdx) {
      setSelectedSlotIdx(null);
      return;
    }
    const targetPlayerId = club.lineupIds[slotIdx];
    if (targetPlayerId) {
      onSwapSlot(selectedSlotIdx, targetPlayerId);
    }
    setSelectedSlotIdx(null);
  };

  const handleBenchClick = (player: Player) => {
    if (selectedSlotIdx !== null) {
      onSwapSlot(selectedSlotIdx, player.id);
      setSelectedSlotIdx(null);
    } else {
      setInspectPlayer(player);
    }
  };

  const inspectedLive = inspectPlayer ? playerMap.get(inspectPlayer.id) ?? null : null;
  const activePresetLabel =
    club.tactics.preset && TEAM_TACTIC_PRESETS[club.tactics.preset]
      ? TEAM_TACTIC_PRESETS[club.tactics.preset].label.split(' ')[0]
      : 'Balanced';

  return (
    <div className="space-y-4 pb-4">
      {/* Sub-navigation + Team Strength Strip */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Navigasi Skuad dan Taktik"
            className="flex flex-wrap items-center gap-1 rounded-xl bg-[#111A24] p-1 border border-slate-800 self-start"
          >
            {(
              [
                { id: 'formation', label: 'Formasi 2D', icon: Shield },
                { id: 'roles', label: 'Role & Instruksi', icon: UserCog },
                { id: 'tactics', label: 'Taktik & Slider', icon: Sliders },
                { id: 'setpieces', label: 'Bola Mati & Kapten', icon: Flag },
                { id: 'roster', label: 'Daftar Pemain', icon: Users },
                { id: 'depth', label: 'Kedalaman & Relasi', icon: Layers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-testid={`squad-tab-${tab.id}`}
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
            <span>
              OVR <strong className="text-emerald-400">{strength.overall}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>SER {strength.attack}</span>
            <span>TGH {strength.midfield}</span>
            <span>PRT {strength.defense}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              MRL{' '}
              <strong
                className={
                  avgMorale >= 78
                    ? 'text-emerald-400'
                    : avgMorale >= 58
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }
              >
                {avgMorale}%
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span data-testid="team-chemistry-badge">
              KIM{' '}
              <strong
                className={
                  chemistry >= 78
                    ? 'text-emerald-400'
                    : chemistry >= 62
                    ? 'text-amber-400'
                    : 'text-rose-400'
                }
              >
                {chemistry}%
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-amber-300 font-semibold">{activePresetLabel}</span>
            {matchPreparation && (
              <>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-emerald-300 font-semibold">
                  Prep: {getMatchPrepLabel(matchPreparation)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Squad Selection Warnings Banner */}
        {warnings.length > 0 && (
          <div
            data-testid="squad-warnings-banner"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Peringatan Seleksi &amp; Kondisi Skuad ({warnings.length})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
              {warnings.slice(0, 4).map((w) => (
                <div
                  key={w.id}
                  className={`rounded-lg border px-2.5 py-1.5 ${
                    w.severity === 'critical'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      : w.severity === 'warning'
                      ? 'border-amber-500/35 bg-[#0B1117]/70 text-amber-100'
                      : 'border-slate-700 bg-[#0B1117]/70 text-slate-200'
                  }`}
                >
                  <span className="font-semibold">{w.message}</span>{' '}
                  <span className="text-slate-400">{w.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: FORMASI 2D */}
      {subTab === 'formation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Pitch Container */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#111A24] p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(['4-3-3', '4-4-2', '3-5-2', '4-2-3-1', '5-4-1'] as FormationId[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    data-testid={`formation-btn-${f}`}
                    onClick={() => {
                      onChangeFormation(f);
                      setSelectedSlotIdx(null);
                    }}
                    className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                      club.tactics.formation === f
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#0B1117] text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  onAutoPickLineup();
                  setSelectedSlotIdx(null);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#182330] px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-emerald-500 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Otomatis XI</span>
              </button>
            </div>

            {selectedSlotIdx !== null && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
                <span>
                  Posisi <strong>{slots[selectedSlotIdx].roleLabel}</strong> dipilih — ketuk pemain lain di lapangan atau bangku cadangan untuk menukar.
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSlotIdx(null)}
                  className="text-emerald-300 hover:text-white font-semibold shrink-0 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}

            {/* 2D Football Pitch */}
            <div className="relative w-full aspect-[4/5] sm:aspect-[10/11] max-h-[540px] rounded-xl overflow-hidden border border-emerald-900/60 bg-[#0D4A2E] select-none">
              <svg
                viewBox="0 0 100 110"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full pointer-events-none"
                aria-hidden="true"
              >
                {[0, 2, 4, 6, 8].map((i) => (
                  <rect key={i} x="0" y={i * 11} width="100" height="11" fill="rgba(255,255,255,0.035)" />
                ))}
                <rect x="4" y="4" width="92" height="102" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <line x1="4" y1="55" x2="96" y2="55" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <circle cx="50" cy="55" r="10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <circle cx="50" cy="55" r="0.9" fill="rgba(255,255,255,0.5)" />
                <rect x="24" y="4" width="52" height="15" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <rect x="37" y="4" width="26" height="6" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <rect x="24" y="91" width="52" height="15" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
                <rect x="37" y="100" width="26" height="6" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6" />
              </svg>

              {/* 11 Interactive Player Nodes */}
              {slots.map((slot, idx) => {
                const pid = club.lineupIds[idx];
                const player = pid ? playerMap.get(pid) : undefined;
                const fit = player ? getPositionFit(player.position, slot.requiredPosition) : 'out';
                const isSelected = selectedSlotIdx === idx;
                const nameParts = player ? player.name.split(' ') : [];
                const shortLabel =
                  nameParts.length >= 2
                    ? `${nameParts[0][0]}. ${nameParts.slice(1).join(' ')}`
                    : player?.name ?? slot.roleLabel;
                const moraleInfo = player ? getPlayerMoraleIndicator(player) : null;
                const roleId = getSlotDetailedRole(club.tactics, idx, slot.roleLabel, player);
                const roleShort = DETAILED_ROLE_CATALOG[roleId].shortLabel;
                const isCaptain = player && leadership.captainId === player.id;

                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    onClick={() => handlePitchSlotClick(idx)}
                    aria-label={`Slot ${slot.roleLabel}: ${player?.name ?? 'Kosong'} OVR ${player?.ovr ?? 0}${moraleInfo ? `, Moral ${moraleInfo.value}% (${moraleInfo.label})` : ''}`}
                    style={{
                      left: `${slot.x}%`,
                      top: `${slot.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-10 flex flex-col items-center justify-center min-w-[56px] min-h-[48px] rounded-xl px-1.5 py-1 transition-transform cursor-pointer ${
                      isSelected
                        ? 'scale-110 ring-2 ring-amber-400 bg-slate-950/95'
                        : 'hover:scale-105 bg-slate-950/80'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white border tabular-nums"
                        style={{
                          backgroundColor: club.primaryColor,
                          borderColor:
                            fit === 'natural'
                              ? '#10B981'
                              : fit === 'adjacent'
                              ? '#F59E0B'
                              : '#EF4444',
                        }}
                      >
                        {player?.ovr ?? '--'}
                      </span>
                      {isCaptain && (
                        <span
                          title="Kapten Tim"
                          className="inline-flex h-4 w-4 items-center justify-center rounded bg-amber-400 text-[9px] font-black text-slate-950"
                        >
                          C
                        </span>
                      )}
                      {moraleInfo && player && (
                        <span
                          data-testid={`pitch-morale-${player.id}`}
                          data-morale-level={moraleInfo.level}
                          data-morale-trend={moraleInfo.trend}
                          title={`Moral ${moraleInfo.value}% (${moraleInfo.label})${
                            moraleInfo.delta !== 0
                              ? ` · ${moraleInfo.delta > 0 ? '+' : ''}${moraleInfo.delta}%`
                              : ''
                          }`}
                          className={`inline-flex items-center ${
                            moraleInfo.trend !== 'flat'
                              ? moraleInfo.trendColorClass
                              : moraleInfo.textColorClass
                          }`}
                        >
                          <MoraleTrendIcon trend={moraleInfo.trend} className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[10px] font-semibold text-white max-w-[74px] truncate leading-tight">
                      {shortLabel}
                    </span>
                    <div className="mt-0.5 flex items-center gap-1 w-12">
                      <span className="text-[8.5px] text-slate-300 font-medium truncate">
                        {slot.roleLabel}·{roleShort}
                      </span>
                      <div className="flex-1 h-1 rounded-full bg-slate-700 overflow-hidden min-w-[14px]">
                        <div
                          className={`h-full ${
                            (player?.stamina ?? 0) > 70
                              ? 'bg-emerald-400'
                              : (player?.stamina ?? 0) > 45
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${player?.stamina ?? 0}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Formation Tactical Impact Breakdown */}
            <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300 tabular-nums">
                <span className="font-semibold text-white">Profil Formasi {formationProfile.formation}</span>
                <span className="text-[11px] text-slate-400">
                  Lebar {formationProfile.width} · Tengah {formationProfile.centralDensity} · Tekan {formationProfile.pressingReach}
                </span>
              </div>
              <p className="text-emerald-300/90 leading-relaxed">
                <strong className="text-emerald-400">Kelebihan:</strong> {formationProfile.strengthNote}
              </p>
              <p className="text-amber-200/90 leading-relaxed">
                <strong className="text-amber-400">Celah:</strong> {formationProfile.riskNote}
              </p>
            </div>
          </div>

          {/* Right/Bottom Inspector + Bench + Non-Matchday Reserves */}
          <div className="lg:col-span-5 space-y-4">
            {/* Selected Slot Quick Role + Instructions Inspector */}
            {selectedSlotIdx !== null && club.lineupIds[selectedSlotIdx] && (
              <div className="rounded-2xl border border-emerald-500/40 bg-[#111A24] p-4 space-y-3">
                {(() => {
                  const slot = slots[selectedSlotIdx];
                  const p = playerMap.get(club.lineupIds[selectedSlotIdx]);
                  if (!p) return null;
                  const roleId = getSlotDetailedRole(club.tactics, selectedSlotIdx, slot.roleLabel, p);
                  const allowedRoles = getAvailableRolesForSlot(slot.roleLabel);
                  const instr = getSlotInstructions(club.tactics, selectedSlotIdx);
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] text-emerald-400 font-semibold">
                            Slot Terpilih: {slot.roleLabel} · {p.position}
                          </div>
                          <div className="text-sm font-bold text-white">{p.name}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInspectPlayer(p)}
                          className="min-h-[36px] rounded-lg border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-200 hover:border-emerald-400 cursor-pointer"
                        >
                          Profil Lengkap
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="quick-slot-role" className="block text-[10px] text-slate-400 mb-1">
                            Role Slot
                          </label>
                          <select
                            id="quick-slot-role"
                            value={roleId}
                            onChange={(e) =>
                              onUpdateSlotRole(selectedSlotIdx, e.target.value as DetailedPlayerRole)
                            }
                            className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-[#0B1117] px-2 text-xs text-white"
                          >
                            {allowedRoles.map((r) => (
                              <option key={r} value={r}>
                                {DETAILED_ROLE_CATALOG[r].label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="quick-slot-att" className="block text-[10px] text-slate-400 mb-1">
                            Instruksi Menyerang
                          </label>
                          <select
                            id="quick-slot-att"
                            value={instr.attacking}
                            onChange={(e) =>
                              onUpdateSlotInstructions(selectedSlotIdx, {
                                ...instr,
                                attacking: e.target.value as PlayerInstructions['attacking'],
                              })
                            }
                            className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-[#0B1117] px-2 text-xs text-white"
                          >
                            <option value="balanced">Seimbang</option>
                            <option value="stay_forward">Tetap di Depan</option>
                            <option value="get_into_box">Masuk Kotak</option>
                            <option value="roam">Jelajah Bebas</option>
                          </select>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* Matchday Bench (7) + Non-Matchday Reserves */}
            <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Bangku Cadangan ({benchPlayers.length})
                </h3>
                <span className="text-xs text-slate-400">
                  {selectedSlotIdx !== null ? 'Ketuk pemain untuk masuk XI' : 'Ketuk untuk detail'}
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 max-h-[320px] overflow-y-auto pr-1">
                {benchPlayers.map((player) => {
                  const moraleInfo = getPlayerMoraleIndicator(player);
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => handleBenchClick(player)}
                      className="w-full min-h-[54px] py-2 px-2 flex items-center justify-between gap-2.5 text-left hover:bg-[#182330] rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-8 w-10 items-center justify-center rounded-lg bg-[#0B1117] border border-slate-800 text-xs font-bold text-slate-200 shrink-0">
                          {player.position}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {player.name}
                          </div>
                          <div className="text-xs text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1.5">
                            <span>Usia {player.age}</span>
                            <span aria-hidden="true">·</span>
                            <span>Stam {player.stamina}%</span>
                            <span aria-hidden="true">·</span>
                            <span
                              data-testid={`bench-morale-${player.id}`}
                              data-morale-level={moraleInfo.level}
                              data-morale-trend={moraleInfo.trend}
                              className={`inline-flex items-center gap-0.5 font-semibold ${moraleInfo.textColorClass}`}
                            >
                              <MoraleTrendIcon
                                trend={moraleInfo.trend}
                                className={`h-3 w-3 ${
                                  moraleInfo.trend !== 'flat'
                                    ? moraleInfo.trendColorClass
                                    : moraleInfo.textColorClass
                                }`}
                              />
                              <span>
                                {moraleInfo.value}%
                                {moraleInfo.delta !== 0
                                  ? ` (${moraleInfo.delta > 0 ? '+' : ''}${moraleInfo.delta})`
                                  : ''}
                              </span>
                            </span>
                            {(player.injuredMatches ?? 0) > 0 && (
                              <span className="text-orange-400 font-semibold">
                                · Cedera {player.injuredMatches}L
                              </span>
                            )}
                            {player.suspendedMatches > 0 && (
                              <span className="text-rose-400">· Skorsing</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-base font-bold text-emerald-400 tabular-nums">
                          {player.ovr}
                        </span>
                        {selectedSlotIdx !== null && (
                          <ArrowLeftRight className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {reservePlayers.length > 0 && (
                <div className="pt-3 border-t border-slate-800/90 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300">
                      Di Luar Skuad Pertandingan ({reservePlayers.length})
                    </span>
                    <span className="text-[11px] text-slate-500">Cadangan non-laga</span>
                  </div>
                  <div className="divide-y divide-slate-800/60 max-h-[170px] overflow-y-auto pr-1">
                    {reservePlayers.map((player) => (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => handleBenchClick(player)}
                        className="w-full py-2 px-2 flex items-center justify-between gap-2 text-left hover:bg-[#182330] rounded-lg cursor-pointer"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-400 w-7 shrink-0">
                            {player.position}
                          </span>
                          <span className="text-xs font-medium text-slate-200 truncate">
                            {player.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs tabular-nums shrink-0">
                          <span className="text-[11px] text-slate-400">Stam {player.stamina}%</span>
                          <span className="font-bold text-slate-300">{player.ovr}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ROLE & INSTRUKSI INDIVIDU */}
      {subTab === 'roles' && (
        <RolesInstructionsPanel
          club={club}
          onUpdateSlotRole={onUpdateSlotRole}
          onUpdateSlotInstructions={onUpdateSlotInstructions}
        />
      )}

      {/* TAB 3: TAKTIK, SLIDER & PERSIAPAN LAGA */}
      {subTab === 'tactics' && (
        <TacticsSlidersPrepPanel
          club={club}
          currentWeek={currentWeek}
          matchPreparation={matchPreparation}
          matchPreparationLocked={matchPreparationLocked}
          onUpdateTactics={onUpdateTactics}
          onSelectPreset={onSelectPreset}
          onUpdateSliders={onUpdateSliders}
          onSelectMatchPreparation={onSelectMatchPreparation}
        />
      )}

      {/* TAB 4: BOLA MATI & KAPTEN */}
      {subTab === 'setpieces' && (
        <SetPiecesCaptainPanel
          club={club}
          onSetCaptain={onSetCaptain}
          onSetSetPieces={onSetSetPieces}
        />
      )}

      {/* TAB 5: DAFTAR PEMAIN & PERKEMBANGAN */}
      {subTab === 'roster' && (
        <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as PosFilter[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    posFilter === pos
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#0B1117] text-slate-300 border border-slate-800 hover:text-white'
                  }`}
                >
                  {pos === 'ALL' ? 'Semua' : pos}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="roster-sort" className="text-xs text-slate-400">
                Urutkan:
              </label>
              <select
                id="roster-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[38px] rounded-lg border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <option value="ovr">Rating (OVR)</option>
                <option value="stamina">Kebugaran</option>
                <option value="morale">Moral Skuad</option>
                <option value="goals">Gol Musim Ini</option>
                <option value="value">Nilai Pasar</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-800/80">
            {filteredRoster.map((player) => {
              const slotIndex = club.lineupIds.indexOf(player.id);
              const isStarter = slotIndex !== -1;
              const isBench = benchSet.has(player.id);
              const moraleInfo = getPlayerMoraleIndicator(player);
              const cond = getPlayerMatchCondition(player);
              const slotRoleId = isStarter
                ? getSlotDetailedRole(club.tactics, slotIndex, slots[slotIndex].roleLabel, player)
                : player.preferredRole;
              const roleShort = slotRoleId ? DETAILED_ROLE_CATALOG[slotRoleId].shortLabel : player.position;
              const trend = player.developmentTrend ?? 'steady';
              const isCaptain = leadership.captainId === player.id;

              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => setInspectPlayer(player)}
                  className="w-full min-h-[68px] py-3 px-2 flex items-center justify-between gap-2.5 sm:gap-3 text-left hover:bg-[#182330] rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <span className="inline-flex h-9 w-11 items-center justify-center rounded-lg bg-[#0B1117] border border-slate-800 text-xs font-bold text-slate-200 shrink-0">
                      {player.position}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold text-white truncate">
                          {player.name}
                        </span>
                        {isCaptain && (
                          <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-label="Kapten" />
                        )}
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            isStarter
                              ? 'text-emerald-400'
                              : isBench
                              ? 'text-sky-300'
                              : 'text-slate-500'
                          }`}
                        >
                          {isStarter ? 'XI' : isBench ? 'Cadangan' : 'Luar Skuad'}
                        </span>
                        <span className="text-[10px] text-amber-300/90 font-semibold shrink-0">
                          {roleShort}
                        </span>
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            trend === 'rising'
                              ? 'text-emerald-400'
                              : trend === 'declining'
                              ? 'text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {trend === 'rising' ? '↑ Berkembang' : trend === 'declining' ? '↓ Menurun' : '• Stabil'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 tabular-nums mt-0.5 truncate">
                        {player.age} thn · Form {cond.recentFormAvg.toFixed(1)} · Fat {cond.fatigue}% · Shp {cond.matchSharpness}% · {player.goals}G {player.assists}A
                        {(player.injuredMatches ?? 0) > 0 ? ` · Cedera ${player.injuredMatches}L` : ''}
                        {player.suspendedMatches > 0 ? ' · Skorsing' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                    <div className="hidden sm:block w-20">
                      <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>Stamina</span>
                        <span>{player.stamina}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 mt-1 overflow-hidden">
                        <div
                          className={`h-full ${
                            player.stamina > 70
                              ? 'bg-emerald-400'
                              : player.stamina > 45
                              ? 'bg-amber-400'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${player.stamina}%` }}
                        />
                      </div>
                    </div>

                    <div
                      data-testid={`roster-morale-${player.id}`}
                      data-morale-level={moraleInfo.level}
                      data-morale-trend={moraleInfo.trend}
                      title={
                        moraleInfo.sourceLabel
                          ? `${moraleInfo.sourceLabel}: ${moraleInfo.delta > 0 ? '+' : ''}${moraleInfo.delta}%`
                          : `Moral ${moraleInfo.label}`
                      }
                      className="text-right min-w-[66px]"
                    >
                      <div
                        className={`inline-flex items-center justify-end gap-1 text-xs font-bold tabular-nums leading-none ${moraleInfo.textColorClass}`}
                      >
                        <MoraleTrendIcon
                          trend={moraleInfo.trend}
                          className={`h-3.5 w-3.5 ${
                            moraleInfo.trend !== 'flat'
                              ? moraleInfo.trendColorClass
                              : moraleInfo.textColorClass
                          }`}
                        />
                        <span>{moraleInfo.value}%</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        {moraleInfo.label}
                        {moraleInfo.delta !== 0
                          ? ` (${moraleInfo.delta > 0 ? '+' : ''}${moraleInfo.delta})`
                          : ''}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-lg font-bold text-emerald-400 tabular-nums leading-none">
                        {player.ovr}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        POT {player.potential ?? player.ovr}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 6: KEDALAMAN & RELASI */}
      {subTab === 'depth' && (
        <DepthRelationshipsPanel
          club={club}
          onSelectPositionInRoster={(pos) => {
            setPosFilter(pos);
            setSubTab('roster');
          }}
          onInspectPlayer={(p) => setInspectPlayer(p)}
        />
      )}

      {/* Keep D3 Squad Depth chart visible right under Formasi 2D & Daftar Pemain */}
      {(subTab === 'formation' || subTab === 'roster') && (
        <SquadDepthChart
          players={club.players}
          onSelectPosition={(pos) => {
            setPosFilter(pos);
            setSubTab('roster');
          }}
        />
      )}

      {/* Player Detail Modal / Bottom Sheet */}
      {inspectedLive && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="player-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#111A24] p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-emerald-400">
                  {inspectedLive.position} · {inspectedLive.nationality} · Usia {inspectedLive.age}
                  {inspectedLive.preferredRole &&
                    ` · ${DETAILED_ROLE_CATALOG[inspectedLive.preferredRole].label}`}
                </div>
                <h3 id="player-modal-title" className="text-xl font-bold text-white mt-0.5">
                  {inspectedLive.name}
                </h3>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">
                  Nilai {formatCurrency(inspectedLive.value)} · Gaji {formatCurrency(inspectedLive.wage)}/pekan · Kontrak {inspectedLive.contractYears} thn
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup detail pemain"
                onClick={() => setInspectPlayer(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
                <div className="text-[11px] text-slate-400">OVR / POT</div>
                <div className="text-base font-bold text-emerald-400 tabular-nums">
                  {inspectedLive.ovr}/{inspectedLive.potential ?? inspectedLive.ovr}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
                <div className="text-[11px] text-slate-400">Stamina</div>
                <div className="text-base font-bold text-white tabular-nums">{inspectedLive.stamina}%</div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
                <div className="text-[11px] text-slate-400">Gol / Ast</div>
                <div className="text-base font-bold text-white tabular-nums">
                  {inspectedLive.goals}/{inspectedLive.assists}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
                <div className="text-[11px] text-slate-400">Kepemimpinan</div>
                <div className="text-base font-bold text-amber-400 tabular-nums">
                  {inspectedLive.leadership ?? 70}
                </div>
              </div>
            </div>

            {/* 5-Dim Condition Breakdown + Development Progress */}
            {(() => {
              const cond = getPlayerMatchCondition(inspectedLive);
              return (
                <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 space-y-2 text-xs tabular-nums">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400">Fitness</div>
                      <div className="font-bold text-emerald-400">{cond.fitness}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Fatigue</div>
                      <div className={cond.fatigue >= 55 ? 'font-bold text-rose-400' : 'font-bold text-slate-200'}>
                        {cond.fatigue}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Sharpness</div>
                      <div className="font-bold text-sky-300">{cond.matchSharpness}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Recovery</div>
                      <div className="font-bold text-white">{cond.recovery}%</div>
                    </div>
                  </div>
                  <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Progres Perkembangan</span>
                    <span className="font-semibold text-emerald-400">
                      {inspectedLive.trainingProgress ?? 30}% (
                      {inspectedLive.developmentTrend === 'rising'
                        ? 'Naik'
                        : inspectedLive.developmentTrend === 'declining'
                        ? 'Menurun'
                        : 'Stabil'}
                      )
                    </span>
                  </div>
                </div>
              );
            })()}

            {(() => {
              const moraleInfo = getPlayerMoraleIndicator(inspectedLive);
              return (
                <div
                  data-testid="modal-morale-summary"
                  className="pt-1 pb-0.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-slate-300 font-medium">
                      Status Moral
                      {moraleInfo.sourceLabel ? ` · ${moraleInfo.sourceLabel}` : ''}
                    </span>
                    <span className={`inline-flex items-center gap-1 font-bold ${moraleInfo.textColorClass}`}>
                      <MoraleTrendIcon
                        trend={moraleInfo.trend}
                        className={`h-3.5 w-3.5 ${
                          moraleInfo.trend !== 'flat'
                            ? moraleInfo.trendColorClass
                            : moraleInfo.textColorClass
                        }`}
                      />
                      <span>
                        {moraleInfo.value}% ({moraleInfo.label})
                        {moraleInfo.delta !== 0
                          ? ` ${moraleInfo.delta > 0 ? '+' : ''}${moraleInfo.delta}%`
                          : ''}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${moraleInfo.barColorClass}`}
                      style={{ width: `${moraleInfo.value}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* 6 Core Attributes with Development Deltas */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {(
                [
                  { key: 'pac', label: 'Kecepatan (PAC)' },
                  { key: 'sho', label: 'Tembakan (SHO)' },
                  { key: 'pas', label: 'Umpan (PAS)' },
                  { key: 'dri', label: 'Dribel (DRI)' },
                  { key: 'def', label: 'Bertahan (DEF)' },
                  { key: 'phy', label: 'Fisik (PHY)' },
                ] as const
              ).map((attr) => {
                const val = inspectedLive.attributes[attr.key];
                const delta = inspectedLive.attributeDeltas?.[attr.key] ?? 0;
                return (
                  <div key={attr.key}>
                    <div className="flex justify-between text-xs text-slate-300 tabular-nums">
                      <span>{attr.label}</span>
                      <span className="font-bold text-white">
                        {val}
                        {delta !== 0 && (
                          <span className={delta > 0 ? 'text-emerald-400 ml-1' : 'text-rose-400 ml-1'}>
                            ({delta > 0 ? `+${delta}` : delta})
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 mt-1 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={trainingUsedThisWeek >= 3 || club.budget < 400_000 || inspectedLive.ovr >= 92}
                onClick={() => onTrainPlayer(inspectedLive.id)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer"
              >
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
                <span>Latih +1 OVR (€400K · {3 - trainingUsedThisWeek} sisa)</span>
              </button>

              <button
                type="button"
                disabled={club.players.length <= 14}
                onClick={() => {
                  onSellPlayer(inspectedLive.id);
                  setInspectPlayer(null);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
              >
                <Coins className="h-4 w-4" aria-hidden="true" />
                <span>Jual ({formatCurrency(Math.round(inspectedLive.value * 0.85))})</span>
              </button>
            </div>

            {club.players.length <= 14 && (
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Minimal 14 pemain harus tetap berada di skuad klub.</span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
