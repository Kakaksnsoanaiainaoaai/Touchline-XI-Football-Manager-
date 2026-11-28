import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Crown,
  Flag,
  Handshake,
  ShieldAlert,
  Sliders,
  Target,
  UserCog,
} from 'lucide-react';
import {
  MATCH_PREPARATION_OPTIONS,
} from '../engine/squadIntel';
import {
  computeSquadDepthByPosition,
  DETAILED_ROLE_CATALOG,
  FORMATIONS,
  getAvailableRolesForSlot,
  getEffectiveSliders,
  getPositionFit,
  getRoleFitScore,
  getSlotDetailedRole,
  getSlotInstructions,
  INSTRUCTION_LABELS,
  resolveClubLeadershipAndSetPieces,
  TEAM_TACTIC_PRESETS,
} from '../engine/tactics';
import type {
  Club,
  CornerRoutine,
  DefensiveSetPieceMarking,
  DetailedPlayerRole,
  FreeKickRoutine,
  InstructionAttacking,
  InstructionDefensive,
  InstructionPassing,
  InstructionPositioning,
  MatchPreparationFocus,
  Mentality,
  PassingStyle,
  Player,
  PlayerInstructions,
  Position,
  Pressing,
  SetPieceTactics,
  TacticalApproach,
  TacticalSliders,
  Tactics,
  TeamTacticPreset,
} from '../engine/types';
import { SquadDepthChart } from './SquadDepthChart';

interface RolesInstructionsPanelProps {
  club: Club;
  onUpdateSlotRole: (slotIndex: number, role: DetailedPlayerRole) => void;
  onUpdateSlotInstructions: (slotIndex: number, instructions: PlayerInstructions) => void;
}

export function RolesInstructionsPanel({
  club,
  onUpdateSlotRole,
  onUpdateSlotInstructions,
}: RolesInstructionsPanelProps) {
  const slots = FORMATIONS[club.tactics.formation];
  const playerMap = new Map(club.players.map((p) => [p.id, p]));

  return (
    <div data-testid="squad-roles-panel" className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <UserCog className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Role Pemain &amp; Instruksi Individu ({club.tactics.formation})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Setiap role dan instruksi mengubah posisi serangan, intensitas pressing, konsumsi stamina, dan kecenderungan umpan di mesin pertandingan.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {slots.map((slot, idx) => {
          const pid = club.lineupIds[idx];
          const player = pid ? playerMap.get(pid) : undefined;
          const activeRole = getSlotDetailedRole(club.tactics, idx, slot.roleLabel, player);
          const roleMeta = DETAILED_ROLE_CATALOG[activeRole];
          const availableRoles = getAvailableRolesForSlot(slot.roleLabel);
          const instr = getSlotInstructions(club.tactics, idx);
          const fit = player ? getPositionFit(player.position, slot.requiredPosition) : 'out';
          const roleScore = player ? getRoleFitScore(player, slot, activeRole) : 60;

          return (
            <div
              key={slot.slotIndex}
              data-testid={`slot-role-card-${idx}`}
              className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 min-w-[38px] items-center justify-center rounded-md bg-[#0B1117] border border-slate-700 px-1.5 text-[11px] font-bold text-emerald-400">
                      {slot.roleLabel}
                    </span>
                    <span className="text-sm font-bold text-white truncate">
                      {player?.name ?? 'Slot Kosong'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                    <span>{player ? `${player.position} · OVR ${player.ovr}` : '-'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        fit === 'natural'
                          ? 'text-emerald-400 font-semibold'
                          : fit === 'adjacent'
                          ? 'text-amber-300 font-semibold'
                          : 'text-rose-400 font-semibold'
                      }
                    >
                      Kecocokan {roleScore}%
                    </span>
                  </div>
                </div>

                <span className="text-[11px] font-bold text-amber-300 bg-[#0B1117] border border-slate-800 rounded-md px-2 py-1 shrink-0">
                  {roleMeta.shortLabel}
                </span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`role-select-${idx}`}
                  className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400"
                >
                  Role Taktis
                </label>
                <select
                  id={`role-select-${idx}`}
                  value={activeRole}
                  onChange={(e) => onUpdateSlotRole(idx, e.target.value as DetailedPlayerRole)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {availableRoles.map((r) => (
                    <option key={r} value={r}>
                      {DETAILED_ROLE_CATALOG[r].label} ({DETAILED_ROLE_CATALOG[r].shortLabel})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {roleMeta.summary}{' '}
                  <span className="text-emerald-400 font-medium">{roleMeta.effectHint}</span>
                </p>
              </div>

              {/* 4-Axis Individual Instructions */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label
                    htmlFor={`instr-att-${idx}`}
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                  >
                    Menyerang
                  </label>
                  <select
                    id={`instr-att-${idx}`}
                    value={instr.attacking}
                    onChange={(e) =>
                      onUpdateSlotInstructions(idx, {
                        ...instr,
                        attacking: e.target.value as InstructionAttacking,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1 text-[11px] font-medium text-slate-100"
                  >
                    {(Object.keys(INSTRUCTION_LABELS.attacking) as InstructionAttacking[]).map((k) => (
                      <option key={k} value={k}>
                        {INSTRUCTION_LABELS.attacking[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`instr-def-${idx}`}
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                  >
                    Bertahan
                  </label>
                  <select
                    id={`instr-def-${idx}`}
                    value={instr.defensive}
                    onChange={(e) =>
                      onUpdateSlotInstructions(idx, {
                        ...instr,
                        defensive: e.target.value as InstructionDefensive,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1 text-[11px] font-medium text-slate-100"
                  >
                    {(Object.keys(INSTRUCTION_LABELS.defensive) as InstructionDefensive[]).map((k) => (
                      <option key={k} value={k}>
                        {INSTRUCTION_LABELS.defensive[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`instr-pas-${idx}`}
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                  >
                    Umpan
                  </label>
                  <select
                    id={`instr-pas-${idx}`}
                    value={instr.passing}
                    onChange={(e) =>
                      onUpdateSlotInstructions(idx, {
                        ...instr,
                        passing: e.target.value as InstructionPassing,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1 text-[11px] font-medium text-slate-100"
                  >
                    {(Object.keys(INSTRUCTION_LABELS.passing) as InstructionPassing[]).map((k) => (
                      <option key={k} value={k}>
                        {INSTRUCTION_LABELS.passing[k]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`instr-pos-${idx}`}
                    className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1"
                  >
                    Posisi
                  </label>
                  <select
                    id={`instr-pos-${idx}`}
                    value={instr.positioning}
                    onChange={(e) =>
                      onUpdateSlotInstructions(idx, {
                        ...instr,
                        positioning: e.target.value as InstructionPositioning,
                      })
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-800 bg-[#0B1117] px-2 py-1 text-[11px] font-medium text-slate-100"
                  >
                    {(Object.keys(INSTRUCTION_LABELS.positioning) as InstructionPositioning[]).map((k) => (
                      <option key={k} value={k}>
                        {INSTRUCTION_LABELS.positioning[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface TacticsSlidersPrepPanelProps {
  club: Club;
  currentWeek: number;
  matchPreparation: MatchPreparationFocus | null;
  matchPreparationLocked: boolean;
  onUpdateTactics: (tactics: Tactics) => void;
  onSelectPreset: (preset: TeamTacticPreset) => void;
  onUpdateSliders: (sliders: TacticalSliders) => void;
  onSelectMatchPreparation: (focus: MatchPreparationFocus) => void;
}

const SLIDER_META: Array<{
  key: keyof TacticalSliders;
  label: string;
  min: number;
  max: number;
  lowLabel: string;
  highLabel: string;
}> = [
  { key: 'defensiveLine', label: 'Garis Pertahanan (Defensive Line)', min: 15, max: 90, lowLabel: 'Dalam', highLabel: 'Tinggi' },
  { key: 'pressingIntensity', label: 'Intensitas Pressing', min: 15, max: 95, lowLabel: 'Hemat', highLabel: 'Agresif' },
  { key: 'passingTempo', label: 'Tempo Permainan', min: 20, max: 95, lowLabel: 'Sabar', highLabel: 'Cepat' },
  { key: 'passingDirectness', label: 'Kelangsungan Umpan (Directness)', min: 15, max: 90, lowLabel: 'Pendek', highLabel: 'Langsung' },
  { key: 'attackingWidth', label: 'Lebar Serangan', min: 25, max: 95, lowLabel: 'Sempit', highLabel: 'Lebar' },
  { key: 'defensiveWidth', label: 'Lebar Pertahanan', min: 25, max: 90, lowLabel: 'Rapat', highLabel: 'Meluas' },
  { key: 'mentality', label: 'Mentalitas Serang', min: 20, max: 90, lowLabel: 'Hati-hati', highLabel: 'Agresif' },
  { key: 'buildUpSpeed', label: 'Kecepatan Build-Up', min: 20, max: 95, lowLabel: 'Terukur', highLabel: 'Kilat' },
];

export function TacticsSlidersPrepPanel({
  club,
  currentWeek,
  matchPreparation,
  matchPreparationLocked,
  onUpdateTactics,
  onSelectPreset,
  onUpdateSliders,
  onSelectMatchPreparation,
}: TacticsSlidersPrepPanelProps) {
  const sliders = getEffectiveSliders(club.tactics);
  const currentPreset = club.tactics.preset ?? 'balanced';

  return (
    <div data-testid="squad-tactics-panel" className="space-y-4">
      {/* 1. Team Tactic Presets */}
      <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Compass className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Preset Taktik Tim (Trade-Off Nyata)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Memilih preset akan menyetel seluruh parameter taktik dan 8 slider secara proporsional. Tidak ada satu taktik yang sempurna di semua kondisi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(Object.keys(TEAM_TACTIC_PRESETS) as TeamTacticPreset[]).map((presetId) => {
            const spec = TEAM_TACTIC_PRESETS[presetId];
            const active = currentPreset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                data-testid={`tactic-preset-${presetId}`}
                onClick={() => onSelectPreset(presetId)}
                className={`text-left rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 min-h-[124px] cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-800 bg-[#0B1117] hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-white">{spec.label}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{spec.description}</p>
                </div>
                <div className="space-y-0.5 pt-1.5 border-t border-slate-800/80 text-[10px] leading-snug">
                  <div className="text-emerald-400">+ {spec.pros}</div>
                  <div className="text-amber-300">- {spec.cons}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. 8 Live Tactical Sliders */}
      <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Pengaturan Slider Detail (8 Parameter)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Menggeser slider langsung mengubah garis pertahanan, laju kelelahan, penguasaan bola, dan efektivitas transisi di pertandingan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SLIDER_META.map((s) => {
            const val = sliders[s.key];
            return (
              <div
                key={s.key}
                className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor={`slider-${s.key}`} className="font-semibold text-slate-100">
                    {s.label}
                  </label>
                  <span className="font-bold text-emerald-400 tabular-nums">{val}</span>
                </div>
                <input
                  id={`slider-${s.key}`}
                  data-testid={`tactical-slider-${s.key}`}
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={val}
                  onChange={(e) =>
                    onUpdateSliders({
                      ...sliders,
                      [s.key]: Number(e.target.value),
                    })
                  }
                  className="w-full accent-emerald-500 cursor-pointer h-2"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>{s.lowLabel} ({s.min})</span>
                  <span>{s.highLabel} ({s.max})</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Match Preparation (7 focuses) */}
      <section
        data-testid="match-preparation-section"
        className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Persiapan Pertandingan (Pekan {currentWeek})</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Pilih 1 fokus persiapan khusus sebelum kick-off untuk memengaruhi jalannya laga berikutnya.
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-300 tabular-nums">
            {matchPreparation
              ? `Aktif: ${MATCH_PREPARATION_OPTIONS.find((m) => m.id === matchPreparation)?.label}`
              : 'Belum dikunci'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {MATCH_PREPARATION_OPTIONS.map((opt) => {
            const active = matchPreparation === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`match-prep-${opt.id}`}
                disabled={matchPreparationLocked}
                onClick={() => onSelectMatchPreparation(opt.id)}
                className={`text-left rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 min-h-[104px] ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : matchPreparationLocked
                    ? 'border-slate-800/70 bg-[#0B1117]/60 opacity-50 cursor-not-allowed'
                    : 'border-slate-800 bg-[#0B1117] hover:border-emerald-500/60 cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-white">{opt.label}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{opt.description}</p>
                </div>
                <div className="text-[11px] font-semibold text-emerald-400 pt-1 border-t border-slate-800/80">
                  {opt.effectSummary}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Core Mentality / Pressing / Passing / Approach Overrides */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold text-white">Mentalitas &amp; Pressing Cepat</h3>
          <div className="grid grid-cols-3 gap-2">
            {(['defensive', 'balanced', 'attacking'] as Mentality[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdateTactics({ ...club.tactics, mentality: m })}
                className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                  club.tactics.mentality === m
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#0B1117] text-slate-300 hover:border-slate-700'
                }`}
              >
                {m === 'defensive' ? 'Bertahan' : m === 'balanced' ? 'Seimbang' : 'Menyerang'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1">
            {(['low', 'medium', 'high'] as Pressing[]).map((pr) => (
              <button
                key={pr}
                type="button"
                onClick={() => onUpdateTactics({ ...club.tactics, pressing: pr })}
                className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                  club.tactics.pressing === pr
                    ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                    : 'border-slate-800 bg-[#0B1117] text-slate-300 hover:border-slate-700'
                }`}
              >
                {pr === 'low' ? 'Press Rendah' : pr === 'medium' ? 'Press Sedang' : 'Press Tinggi'}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold text-white">Gaya Umpan &amp; Pendekatan Strategi</h3>
          <div className="grid grid-cols-3 gap-2">
            {(['short', 'mixed', 'direct'] as PassingStyle[]).map((ps) => (
              <button
                key={ps}
                type="button"
                onClick={() => onUpdateTactics({ ...club.tactics, passing: ps })}
                className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                  club.tactics.passing === ps
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#0B1117] text-slate-300 hover:border-slate-700'
                }`}
              >
                {ps === 'short' ? 'Pendek' : ps === 'mixed' ? 'Campuran' : 'Langsung'}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {(
              [
                { id: 'balanced', label: 'Seimbang' },
                { id: 'possession', label: 'Penguasaan' },
                { id: 'counter', label: 'Serangan Balik' },
                { id: 'wing_play', label: 'Sayap' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`tactic-approach-${opt.id}`}
                onClick={() =>
                  onUpdateTactics({ ...club.tactics, approach: opt.id as TacticalApproach })
                }
                className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                  (club.tactics.approach ?? 'balanced') === opt.id
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#0B1117] text-slate-300 hover:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface SetPiecesCaptainPanelProps {
  club: Club;
  onSetCaptain: (playerId: string) => void;
  onSetSetPieces: (setPieces: SetPieceTactics) => void;
}

export function SetPiecesCaptainPanel({
  club,
  onSetCaptain,
  onSetSetPieces,
}: SetPiecesCaptainPanelProps) {
  const resolved = resolveClubLeadershipAndSetPieces(club);
  const captainId = resolved.captainId;
  const sp = resolved.setPieces;
  const starterSet = new Set(club.lineupIds);
  const sortedSquad = [...club.players].sort((a, b) => {
    const aStart = starterSet.has(a.id) ? 1 : 0;
    const bStart = starterSet.has(b.id) ? 1 : 0;
    if (bStart !== aStart) return bStart - aStart;
    return (b.leadership ?? b.ovr) - (a.leadership ?? a.ovr);
  });
  const outfieldSquad = sortedSquad.filter((p) => p.position !== 'GK');
  const captainObj = club.players.find((p) => p.id === captainId);

  return (
    <div data-testid="squad-setpieces-panel" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Captain & Leadership */}
      <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Kapten &amp; Kepemimpinan</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Kapten dengan jiwa kepemimpinan tinggi menstabilkan ketenangan tim saat tertinggal atau bermain dengan 10 orang.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="captain-select" className="block text-xs font-semibold text-slate-300">
            Kapten Utama
          </label>
          <select
            id="captain-select"
            data-testid="captain-select"
            value={captainId}
            onChange={(e) => onSetCaptain(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs font-semibold text-white"
          >
            {sortedSquad.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.position} · LDR {p.leadership ?? 70} · Usia {p.age}
                {starterSet.has(p.id) ? ' · XI' : ' · Cadangan'})
              </option>
            ))}
          </select>
        </div>

        {captainObj && (
          <div className="rounded-xl border border-amber-500/30 bg-[#0B1117] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">{captainObj.name}</span>
              <span className="font-bold text-amber-400 tabular-nums">
                Kepemimpinan {captainObj.leadership ?? 70}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="rounded-lg bg-[#111A24] p-2 border border-slate-800">
                <div className="text-[10px] text-slate-400">OVR</div>
                <div className="font-bold text-emerald-400">{captainObj.ovr}</div>
              </div>
              <div className="rounded-lg bg-[#111A24] p-2 border border-slate-800">
                <div className="text-[10px] text-slate-400">Moral</div>
                <div className="font-bold text-white">{captainObj.morale}%</div>
              </div>
              <div className="rounded-lg bg-[#111A24] p-2 border border-slate-800">
                <div className="text-[10px] text-slate-400">Status</div>
                <div className={`font-bold ${starterSet.has(captainObj.id) ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {starterSet.has(captainObj.id) ? 'Starter XI' : 'Cadangan'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Set Pieces */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Flag className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Eksekutor &amp; Rutinitas Bola Mati</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Menentukan siapa yang mengambil penalti, tendangan bebas, sepak pojok, serta penjagaan saat bertahan.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Corner Routine */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 space-y-2.5">
            <div className="text-xs font-bold text-emerald-400">Sepak Pojok (Corners)</div>
            <div>
              <label htmlFor="sp-corner-taker" className="block text-[11px] text-slate-400 mb-1">
                Eksekutor Sepak Pojok
              </label>
              <select
                id="sp-corner-taker"
                value={sp.cornerTakerId ?? ''}
                onChange={(e) => onSetSetPieces({ ...sp, cornerTakerId: e.target.value })}
                className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2.5 py-1.5 text-xs text-white"
              >
                {outfieldSquad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (PAS {p.attributes.pas} · {p.position})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sp-corner-target" className="block text-[11px] text-slate-400 mb-1">
                Target Duel Udara
              </label>
              <select
                id="sp-corner-target"
                value={sp.cornerTargetId ?? ''}
                onChange={(e) => onSetSetPieces({ ...sp, cornerTargetId: e.target.value })}
                className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2.5 py-1.5 text-xs text-white"
              >
                {outfieldSquad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (PHY {p.attributes.phy} · SHO {p.attributes.sho})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sp-corner-routine" className="block text-[11px] text-slate-400 mb-1">
                Skema Umpan Pojok
              </label>
              <select
                id="sp-corner-routine"
                value={sp.cornerRoutine}
                onChange={(e) =>
                  onSetSetPieces({ ...sp, cornerRoutine: e.target.value as CornerRoutine })
                }
                className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="near_post">Tiang Dekat (Near Post)</option>
                <option value="far_post">Tiang Jauh (Far Post)</option>
                <option value="short">Kombinasi Pendek (Short)</option>
              </select>
            </div>
          </div>

          {/* Free Kicks & Penalties */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 space-y-2.5">
            <div className="text-xs font-bold text-amber-400">Tendangan Bebas &amp; Penalti</div>
            <div>
              <label htmlFor="sp-fk-taker" className="block text-[11px] text-slate-400 mb-1">
                Eksekutor Tendangan Bebas
              </label>
              <select
                id="sp-fk-taker"
                value={sp.freeKickTakerId ?? ''}
                onChange={(e) => onSetSetPieces({ ...sp, freeKickTakerId: e.target.value })}
                className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2.5 py-1.5 text-xs text-white"
              >
                {outfieldSquad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (SHO {p.attributes.sho} · PAS {p.attributes.pas})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sp-fk-routine" className="block text-[11px] text-slate-400 mb-1">
                Pendekatan Tendangan Bebas
              </label>
              <select
                id="sp-fk-routine"
                value={sp.freeKickRoutine}
                onChange={(e) =>
                  onSetSetPieces({ ...sp, freeKickRoutine: e.target.value as FreeKickRoutine })
                }
                className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="direct">Tembakan Langsung (Direct)</option>
                <option value="cross">Umpan Silang ke Kotak</option>
                <option value="short">Operan Pendek Cepat</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="sp-pen-primary" className="block text-[11px] text-slate-400 mb-1">
                  Penalti Utama
                </label>
                <select
                  id="sp-pen-primary"
                  data-testid="penalty-taker-select"
                  value={sp.penaltyTakerId ?? ''}
                  onChange={(e) => onSetSetPieces({ ...sp, penaltyTakerId: e.target.value })}
                  className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2 py-1.5 text-xs text-white"
                >
                  {outfieldSquad.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (SHO {p.attributes.sho})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sp-pen-backup" className="block text-[11px] text-slate-400 mb-1">
                  Cadangan Penalti
                </label>
                <select
                  id="sp-pen-backup"
                  value={sp.penaltyBackupId ?? ''}
                  onChange={(e) => onSetSetPieces({ ...sp, penaltyBackupId: e.target.value })}
                  className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#111A24] px-2 py-1.5 text-xs text-white"
                >
                  {outfieldSquad.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (SHO {p.attributes.sho})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-white">Penjagaan Bola Mati Bertahan</div>
            <div className="text-[11px] text-slate-400">
              Menentukan organisasi kotak penalti saat menghadapi tendangan sudut/bebas lawan.
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            {(
              [
                { id: 'marking', label: 'Man-Marking' },
                { id: 'zonal', label: 'Zonal' },
                { id: 'mixed', label: 'Campuran' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onSetSetPieces({ ...sp, defensiveMarking: opt.id as DefensiveSetPieceMarking })
                }
                className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                  sp.defensiveMarking === opt.id
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-[#111A24] text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

interface DepthRelationshipsPanelProps {
  club: Club;
  onSelectPositionInRoster: (pos: Position) => void;
  onInspectPlayer: (player: Player) => void;
}

export function DepthRelationshipsPanel({
  club,
  onSelectPositionInRoster,
  onInspectPlayer,
}: DepthRelationshipsPanelProps) {
  const depthList = computeSquadDepthByPosition(club.players);
  const playerMap = new Map(club.players.map((p) => [p.id, p]));
  const relationships = club.relationships ?? [];
  const starterSet = new Set(club.lineupIds);

  return (
    <div data-testid="squad-depth-relationships-panel" className="space-y-4">
      <SquadDepthChart players={club.players} onSelectPosition={onSelectPositionInRoster} />

      {/* Ranked Position Depth Cards */}
      <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white">
            Peringkat Kedalaman per Posisi
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Daftar urutan opsi pemain di setiap lini beserta penilaian ketahanan rotasi (Strong / Adequate / Weak / Critical).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {depthList.map((row) => {
            const tierColor =
              row.depthTier === 'Strong'
                ? 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10'
                : row.depthTier === 'Adequate'
                ? 'text-sky-300 border-sky-500/35 bg-sky-500/10'
                : row.depthTier === 'Weak'
                ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
                : 'text-rose-400 border-rose-500/35 bg-rose-500/10';

            return (
              <div
                key={row.position}
                data-testid={`depth-tier-card-${row.position}`}
                className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div>
                    <div className="text-xs font-bold text-white">
                      {row.position} · {row.label}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {row.availableCount}/{row.count} siap · Avg {row.avgOvr}
                    </div>
                  </div>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${tierColor}`}>
                    {row.depthTier}
                  </span>
                </div>

                <ol className="space-y-1.5 text-xs">
                  {row.rankedPlayers.slice(0, 5).map((p, idx) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onInspectPlayer(p)}
                        className="w-full flex items-center justify-between gap-2 text-left hover:text-emerald-300 cursor-pointer py-0.5"
                      >
                        <span className="truncate text-slate-200">
                          <span className="text-slate-500 tabular-nums mr-1">{idx + 1}.</span>
                          {p.name}
                          {starterSet.has(p.id) && (
                            <span className="text-[10px] text-emerald-400 ml-1">XI</span>
                          )}
                        </span>
                        <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                          {p.ovr}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </section>

      {/* Player Relationships */}
      <section
        data-testid="squad-relationships-section"
        className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Handshake className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Relasi &amp; Dinamika Ruang Ganti</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Hubungan antar pemain berkembang dari menit bermain bersama, persaingan posisi, dan hasil pertandingan.
            </p>
          </div>
          <span className="text-xs text-slate-300 tabular-nums">
            Stabilitas Lineup: <strong className="text-emerald-400">{club.lineupStability ?? 84}%</strong>
          </span>
        </div>

        {relationships.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-4 text-xs text-slate-400">
            Hubungan pemain akan terbentuk setelah beberapa pekan pertandingan bersama.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {relationships.map((rel, idx) => {
              const pA = playerMap.get(rel.playerAId);
              const pB = playerMap.get(rel.playerBId);
              if (!pA || !pB) return null;
              const statusColor =
                rel.status === 'compatible'
                  ? 'text-emerald-400'
                  : rel.status === 'conflict'
                  ? 'text-rose-400'
                  : 'text-amber-300';
              const statusLabel =
                rel.status === 'compatible'
                  ? 'Kompatibel'
                  : rel.status === 'conflict'
                  ? 'Konflik'
                  : 'Netral';

              return (
                <div
                  key={`${rel.playerAId}-${rel.playerBId}-${idx}`}
                  className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {pA.name} &harr; {pB.name}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{rel.note}</p>
                    <div className="text-[10px] text-slate-500 mt-1 tabular-nums">
                      {rel.matchesTogether} laga bersama
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold shrink-0 ${statusColor}`}>
                    {rel.status === 'conflict' ? (
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : rel.status === 'compatible' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{statusLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
