import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  Compass,
  Crosshair,
  Globe,
  HeartPulse,
  Mic,
  RefreshCw,
  Shield,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '../engine/data';
import { computeStandings, TRAINING_SCHEDULE_OPTIONS } from '../engine/league';
import { buildSquadSelectionWarnings, getMatchPrepLabel } from '../engine/squadIntel';
import { calculateTeamChemistry, calculateTeamStrength } from '../engine/tactics';
import type { CareerState, MainTab, Mentality, TrainingFocusArea } from '../engine/types';
import { ClubCrest } from './ClubCrest';

interface DashboardViewProps {
  state: CareerState;
  onNavigate: (tab: MainTab) => void;
  onStartNextMatch: () => void;
  onChangeMentality: (mentality: Mentality) => void;
  onRunRecovery: () => void;
  onAutoPickLineup: () => void;
  onAnswerPressConference?: (optionId: string) => void;
  onSelectTrainingSchedule?: (focus: TrainingFocusArea) => void;
}

interface SearchNewsResult {
  answer: string;
  sources: Array<{ title: string; uri: string }>;
}

export function DashboardView({
  state,
  onNavigate,
  onStartNextMatch,
  onChangeMentality,
  onRunRecovery,
  onAutoPickLineup,
  onAnswerPressConference,
  onSelectTrainingSchedule,
}: DashboardViewProps) {
  const [liveNews, setLiveNews] = useState<SearchNewsResult | null>(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);

  const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
  const standings = computeStandings(state.clubs, state.fixtures);
  const userRowIdx = standings.findIndex((r) => r.clubId === userClub.id);
  const userRow = standings[userRowIdx];
  const userStrength = calculateTeamStrength(userClub);
  const userChemistry = calculateTeamChemistry(userClub);

  const nextFixture = state.fixtures.find(
    (fx) =>
      fx.week === state.currentWeek &&
      (fx.homeClubId === userClub.id || fx.awayClubId === userClub.id)
  );

  const homeClub = nextFixture
    ? state.clubs.find((c) => c.id === nextFixture.homeClubId)
    : undefined;
  const awayClub = nextFixture
    ? state.clubs.find((c) => c.id === nextFixture.awayClubId)
    : undefined;

  const homeStrength = homeClub ? calculateTeamStrength(homeClub) : null;
  const awayStrength = awayClub ? calculateTeamStrength(awayClub) : null;

  const avgStamina = Math.round(
    userClub.players.reduce((acc, p) => acc + p.stamina, 0) / Math.max(1, userClub.players.length)
  );
  const avgMorale = Math.round(
    userClub.players.reduce((acc, p) => acc + p.morale, 0) / Math.max(1, userClub.players.length)
  );
  const suspendedCount = userClub.players.filter((p) => p.suspendedMatches > 0).length;
  const injuredCount = userClub.players.filter((p) => (p.injuredMatches ?? 0) > 0).length;
  const tiredStarters = userClub.lineupIds.filter((pid) => {
    const p = userClub.players.find((pl) => pl.id === pid);
    return p && p.stamina < 65;
  }).length;

  const topScorer = [...userClub.players].sort((a, b) => b.goals - a.goals || b.ovr - a.ovr)[0];
  const pressConference = state.pendingPressConference ?? null;
  const answeredPressOption = pressConference?.answeredOptionId
    ? pressConference.options.find((o) => o.id === pressConference.answeredOptionId)
    : undefined;
  const isTrainingScheduledThisWeek = state.weeklyTrainingWeek === state.currentWeek;
  const scheduledTrainingFocus = isTrainingScheduledThisWeek ? state.weeklyTrainingFocus ?? null : null;
  const scheduledTrainingMeta = scheduledTrainingFocus
    ? TRAINING_SCHEDULE_OPTIONS.find((opt) => opt.focus === scheduledTrainingFocus) ?? null
    : null;
  const activeMatchPrep =
    state.matchPreparationWeek === state.currentWeek ? state.matchPreparation ?? null : null;
  const topSquadWarning = buildSquadSelectionWarnings(userClub)[0] ?? null;

  const handleFetchWorldNews = async () => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const resp = await fetch('/api/scout-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'news',
          query: `Berita sepak bola terbaru ${state.leagueName}, Liga Champions, dan taktik sepak bola terkini`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Gagal mengambil berita sepak bola.');
      }
      setLiveNews(data);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'Gagal memuat radar berita.');
    } finally {
      setNewsLoading(false);
    }
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Top Hero Grid: Next Fixture + Quick Tactical Clipboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Next Match Focal Card */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#111A24] p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="font-semibold text-emerald-400 uppercase tracking-wider">
                Jadwal Berikutnya · Pekan {state.currentWeek}/{state.totalWeeks}
              </span>
              <span>{homeClub?.stadium ?? userClub.stadium}</span>
            </div>

            {nextFixture && homeClub && awayClub && homeStrength && awayStrength ? (
              <div className="mt-4 grid grid-cols-3 items-center gap-2 sm:gap-4 py-2">
                {/* Home Team */}
                <div className="flex flex-col items-center text-center gap-2">
                  <ClubCrest
                    shortName={homeClub.shortName}
                    primaryColor={homeClub.primaryColor}
                    secondaryColor={homeClub.secondaryColor}
                    shape={homeClub.emblemShape}
                    size={54}
                  />
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white leading-tight">
                      {homeClub.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Kandang · OVR {homeStrength.overall}
                    </div>
                  </div>
                </div>

                {/* VS Center */}
                <div className="flex flex-col items-center justify-center text-center">
                  <div
                    className="text-2xl sm:text-3xl font-bold text-slate-300 tracking-wider tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    VS
                  </div>
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">
                    {homeClub.tactics.formation} vs {awayClub.tactics.formation}
                  </div>
                </div>

                {/* Away Team */}
                <div className="flex flex-col items-center text-center gap-2">
                  <ClubCrest
                    shortName={awayClub.shortName}
                    primaryColor={awayClub.primaryColor}
                    secondaryColor={awayClub.secondaryColor}
                    shape={awayClub.emblemShape}
                    size={54}
                  />
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white leading-tight">
                      {awayClub.name}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Tandang · OVR {awayStrength.overall}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-slate-400">
                Semua pertandingan musim ini telah selesai.
              </div>
            )}
          </div>

          {/* Quick Mentality & Kickoff CTA */}
          <div className="mt-4 pt-4 border-t border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 bg-[#0B1117] p-1 rounded-xl border border-slate-800 self-start">
              {(['defensive', 'balanced', 'attacking'] as Mentality[]).map((m) => {
                const label = m === 'defensive' ? 'Bertahan' : m === 'balanced' ? 'Seimbang' : 'Menyerang';
                const active = userClub.tactics.mentality === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeMentality(m)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onStartNextMatch}
              disabled={!nextFixture}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <span>{state.activeMatch ? 'Lanjutkan Laga Berlangsung' : 'Mainkan Laga'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Tactical Board Visual Card */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#111A24] overflow-hidden flex flex-col justify-between">
          <div className="relative h-32 sm:h-36 w-full bg-[#0B1117]">
            <img
              src="/src/assets/images/tactical_board_hero_1795812065753.jpg"
              alt="Papan taktik tim"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-65"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111A24] via-[#111A24]/75 to-[#111A24]/20" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
              <div>
                <div className="text-xs text-emerald-300 font-semibold uppercase tracking-wider drop-shadow-sm">
                  Kekuatan Lineup ({userClub.tactics.formation}) · Chemistry {userChemistry}%
                  {activeMatchPrep ? ` · Prep: ${getMatchPrepLabel(activeMatchPrep)}` : ''}
                </div>
                <div
                  className="text-2xl font-bold text-white tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  OVR {userStrength.overall}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('squad')}
                className="min-h-[38px] rounded-lg border border-slate-600/80 bg-[#0B1117]/85 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
              >
                Atur Formasi
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#0B1117] px-2 py-2.5 border border-slate-800/80">
                <div className="text-[11px] text-slate-400">Serangan</div>
                <div className="text-lg font-bold text-white tabular-nums">{userStrength.attack}</div>
              </div>
              <div className="rounded-xl bg-[#0B1117] px-2 py-2.5 border border-slate-800/80">
                <div className="text-[11px] text-slate-400">Tengah</div>
                <div className="text-lg font-bold text-white tabular-nums">{userStrength.midfield}</div>
              </div>
              <div className="rounded-xl bg-[#0B1117] px-2 py-2.5 border border-slate-800/80">
                <div className="text-[11px] text-slate-400">Pertahanan</div>
                <div className="text-lg font-bold text-white tabular-nums">{userStrength.defense}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRunRecovery}
                disabled={state.recoveryUsedThisWeek}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#182330] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/60 disabled:opacity-45 cursor-pointer"
              >
                <BatteryCharging className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {state.recoveryUsedThisWeek ? 'Pemulihan Selesai' : 'Pemulihan (+12%)'}
                </span>
              </button>
              <button
                type="button"
                onClick={onAutoPickLineup}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#182330] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/60 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="truncate">XI Terbaik</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 4-Column Club KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-label="Ringkasan Klub">
        <button
          type="button"
          onClick={() => onNavigate('league')}
          className="text-left rounded-2xl border border-slate-800 bg-[#111A24] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-400">Posisi Klasemen</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-white tabular-nums">
              #{userRowIdx + 1}
            </span>
            <span className="text-xs font-semibold text-emerald-400 tabular-nums">
              {userRow?.points ?? 0} Poin
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            Target Papan #{userClub.targetRank}
          </div>
        </button>

        <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4">
          <div className="text-xs text-slate-400">Performa 5 Laga</div>
          <div className="mt-2 flex items-center gap-1.5 min-h-[28px]">
            {userRow && userRow.form.length > 0 ? (
              userRow.form.map((res, idx) => (
                <span
                  key={idx}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold tabular-nums ${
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
            ) : (
              <span className="text-xs text-slate-500">Belum bertanding</span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {userRow ? `${userRow.won}M · ${userRow.drawn}S · ${userRow.lost}K` : 'Musim Baru'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('transfers')}
          className="text-left rounded-2xl border border-slate-800 bg-[#111A24] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-400">Anggaran Transfer</div>
          <div className="mt-1 text-2xl font-bold text-amber-400 tabular-nums">
            {formatCurrency(userClub.budget)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Ketuk untuk buka bursa
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('squad')}
          className="text-left rounded-2xl border border-slate-800 bg-[#111A24] p-4 hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-400">Kebugaran & Moral</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-white tabular-nums">{avgStamina}%</span>
            <span
              data-testid="squad-morale-kpi"
              className={`text-xs font-semibold tabular-nums ${
                avgMorale >= 75
                  ? 'text-emerald-400'
                  : avgMorale >= 55
                  ? 'text-amber-300'
                  : 'text-rose-400'
              }`}
            >
              Moral {avgMorale}%
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums truncate">
            {injuredCount > 0 || suspendedCount > 0 || tiredStarters > 0
              ? [
                  injuredCount > 0 ? `${injuredCount} cedera` : null,
                  suspendedCount > 0 ? `${suspendedCount} skorsing` : null,
                  tiredStarters > 0 ? `${tiredStarters} lelah` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : topSquadWarning
              ? topSquadWarning.message
              : `${userClub.players.length} pemain siap tampil`}
          </div>
        </button>
      </section>

      {/* Post-Match Press Conference */}
      {pressConference && (
        <section
          aria-label="Konferensi Pers Pasca-Laga"
          data-testid="press-conference"
          className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Mic className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Konferensi Pers Pasca-Laga
                </h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  Pekan {pressConference.week} · vs {pressConference.opponentName} ({pressConference.scoreline})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span
                className={`font-bold uppercase tracking-wider ${
                  pressConference.outcome === 'win'
                    ? 'text-emerald-400'
                    : pressConference.outcome === 'draw'
                    ? 'text-amber-300'
                    : 'text-rose-400'
                }`}
              >
                {pressConference.outcome === 'win'
                  ? 'Menang'
                  : pressConference.outcome === 'draw'
                  ? 'Imbang'
                  : 'Kalah'}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-slate-300 font-semibold">
                Moral Skuad:{' '}
                <strong
                  data-testid="press-conference-morale"
                  className={
                    avgMorale >= 75
                      ? 'text-emerald-400'
                      : avgMorale >= 55
                      ? 'text-amber-300'
                      : 'text-rose-400'
                  }
                >
                  {avgMorale}%
                </strong>
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#0B1117] border border-slate-800 p-3.5 text-xs sm:text-sm text-slate-100 leading-relaxed">
            <span className="font-semibold text-amber-300">Pertanyaan Jurnalis: </span>
            &ldquo;{pressConference.question}&rdquo;
          </div>

          {!answeredPressOption ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {pressConference.options.map((opt) => {
                const toneLabel =
                  opt.tone === 'inspirational'
                    ? 'Inspiratif'
                    : opt.tone === 'calm'
                    ? 'Tenang'
                    : 'Kritis';
                const toneColor =
                  opt.tone === 'inspirational'
                    ? 'text-emerald-400'
                    : opt.tone === 'calm'
                    ? 'text-sky-400'
                    : 'text-rose-400';

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onAnswerPressConference?.(opt.id)}
                    className="text-left rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 hover:border-emerald-500/70 hover:bg-[#14202D] transition-colors cursor-pointer flex flex-col justify-between gap-2.5 min-h-[112px]"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`font-bold uppercase tracking-wider ${toneColor}`}>
                          {toneLabel}
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            opt.moraleDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {opt.moraleDelta > 0 ? `+${opt.moraleDelta}%` : `${opt.moraleDelta}%`} Moral
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white leading-snug">{opt.label}</div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        &ldquo;{opt.replyText}&rdquo;
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              data-testid="press-conference-result"
              className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                answeredPressOption.moraleDelta >= 0
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    answeredPressOption.moraleDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    Jawaban Anda: {answeredPressOption.label}
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    &ldquo;{answeredPressOption.replyText}&rdquo;
                  </p>
                </div>
              </div>
              <div
                className={`text-xs font-bold shrink-0 tabular-nums ${
                  answeredPressOption.moraleDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {answeredPressOption.feedbackHeadline}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Weekly Training Schedule */}
      <section
        aria-label="Jadwal Latihan Mingguan"
        data-testid="training-schedule-section"
        className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CalendarClock className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Jadwal Latihan (Training Schedule)
              </h3>
              <p className="text-xs text-slate-400">
                Pilih satu fokus latihan untuk mendongkrak atribut pemain menjelang Pekan {Math.min(state.currentWeek, state.totalWeeks)}.
              </p>
            </div>
          </div>

          <div className="text-xs font-semibold tabular-nums">
            {scheduledTrainingMeta ? (
              <span data-testid="training-schedule-status" className="text-emerald-400">
                Terjadwal · {scheduledTrainingMeta.title}
              </span>
            ) : (
              <span data-testid="training-schedule-status" className="text-amber-300">
                Pekan {Math.min(state.currentWeek, state.totalWeeks)} · Belum dipilih
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TRAINING_SCHEDULE_OPTIONS.map((opt) => {
            const Icon =
              opt.focus === 'attack'
                ? Crosshair
                : opt.focus === 'midfield'
                ? Compass
                : opt.focus === 'defense'
                ? Shield
                : HeartPulse;

            const isChosen = scheduledTrainingFocus === opt.focus;
            const disabled = isTrainingScheduledThisWeek;
            const relevantCount =
              opt.focus === 'attack'
                ? userClub.players.filter((p) => p.position === 'FWD').length
                : opt.focus === 'midfield'
                ? userClub.players.filter((p) => p.position === 'MID').length
                : opt.focus === 'defense'
                ? userClub.players.filter((p) => p.position === 'DEF' || p.position === 'GK').length
                : userClub.players.length;

            return (
              <button
                key={opt.focus}
                type="button"
                data-testid={`training-focus-${opt.focus}`}
                disabled={disabled}
                onClick={() => onSelectTrainingSchedule?.(opt.focus)}
                className={`text-left rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 min-h-[116px] ${
                  isChosen
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : disabled
                    ? 'border-slate-800/80 bg-[#0B1117]/60 opacity-50 cursor-not-allowed'
                    : 'border-slate-800 bg-[#0B1117] hover:border-emerald-500/70 hover:bg-[#14202D] cursor-pointer'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isChosen ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{opt.title}</span>
                    </span>
                    {isChosen && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{opt.description}</p>
                </div>

                <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="text-slate-300 font-medium">{relevantCount} pemain</span>
                  <span className="font-bold text-emerald-400">{opt.boostLabel}</span>
                </div>
              </button>
            );
          })}
        </div>

        {scheduledTrainingMeta && (
          <div
            data-testid="training-schedule-confirmation"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-200 pt-1"
          >
            <span>
              Program <strong>{scheduledTrainingMeta.title}</strong> aktif untuk Pekan {Math.min(state.currentWeek, state.totalWeeks)} ({scheduledTrainingMeta.targetLabel} · {scheduledTrainingMeta.boostLabel}).
            </span>
            <button
              type="button"
              onClick={() => onNavigate('squad')}
              className="text-left sm:text-right font-semibold text-emerald-400 hover:text-emerald-300 underline underline-offset-2 cursor-pointer shrink-0"
            >
              Lihat Skuad
            </button>
          </div>
        )}
      </section>

      {/* Bottom Split: Club News + Real-World Football Search Grounding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Club Pulse & News */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Laporan Ruang Ganti</span>
            </h3>
            {topScorer && (
              <span className="text-xs text-slate-400 tabular-nums">
                Top Skor: {topScorer.name} ({topScorer.goals})
              </span>
            )}
          </div>

          {(injuredCount > 0 || suspendedCount > 0 || tiredStarters > 0) && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-semibold">Perhatian Lineup:</span>{' '}
                {injuredCount > 0 && `${injuredCount} pemain sedang cedera. `}
                {suspendedCount > 0 && `${suspendedCount} pemain terkena akumulasi kartu/skorsing. `}
                {tiredStarters > 0 && `${tiredStarters} starter memiliki stamina di bawah 65%.`}
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-800/80">
            {state.news.slice(0, 4).map((item) => (
              <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="font-semibold text-emerald-400">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>Pekan {item.week}</span>
                </div>
                <div className="text-sm font-semibold text-slate-100 mt-0.5">{item.headline}</div>
                <p className="text-xs text-slate-400 mt-0.5">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Google Search Grounded Football News */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Radar Sepak Bola Dunia Nyata</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Berita & tren taktik terkini via Google Search
              </p>
            </div>
            <button
              type="button"
              onClick={handleFetchWorldNews}
              disabled={newsLoading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-[#182330] px-3 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/60 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${newsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{newsLoading ? 'Memuat...' : 'Perbarui Radar'}</span>
            </button>
          </div>

          {newsError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {newsError}
            </div>
          )}

          {liveNews ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#0B1117] border border-slate-800/80 p-3 text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                {liveNews.answer}
              </div>
              {liveNews.sources.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-slate-400">Sumber Terverifikasi:</div>
                  <div className="flex flex-wrap gap-2">
                    {liveNews.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-emerald-400 hover:text-emerald-300 underline underline-offset-2 truncate max-w-[240px]"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-[#0B1117]/70 border border-slate-800/60 p-4 text-xs text-slate-400 flex items-center gap-3">
              <TrendingUp className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Tekan <strong>Perbarui Radar</strong> untuk mengambil rangkuman berita & tren taktik sepak bola nyata secara langsung melalui Google Search.
              </span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
