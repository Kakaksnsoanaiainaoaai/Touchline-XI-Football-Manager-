import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  ChevronRight,
  Coins,
  Crown,
  Dumbbell,
  Minus,
  TrendingDown,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { formatCurrency } from '../../engine/data';
import { getPlayerFormLabel } from '../../engine/clubMetrics';
import {
  DETAILED_ROLE_CATALOG,
  getPlayerMatchCondition,
  getPlayerMoraleIndicator,
} from '../../engine/tactics';
import type { Club, DetailedPlayerRole, Player, Position } from '../../engine/types';

export function SectionCard({
  children,
  className = '',
  testId,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
  ariaLabel?: string;
}) {
  return (
    <section
      data-testid={testId}
      aria-label={ariaLabel}
      className={`rounded-2xl border border-slate-800/90 bg-[#111A24] p-4 sm:p-5 transition-colors duration-150 ${className}`}
    >
      {children}
    </section>
  );
}

export function BottomSheetModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'sm:max-w-lg',
  closeLabel = 'Tutup panel',
  testId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  closeLabel?: string;
  testId?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid={testId}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-t-3xl sm:rounded-2xl border border-slate-700/90 bg-[#111A24] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-[fadeSlideUp_180ms_cubic-bezier(0.16,1,0.3,1)]`}
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-700" aria-hidden="true" />
        </div>

        <div className="px-5 pt-3 sm:pt-4 pb-3 border-b border-slate-800/90 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            {subtitle && (
              <div className="text-xs font-semibold text-emerald-400 truncate">{subtitle}</div>
            )}
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/80 bg-[#0B1117] text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer shrink-0 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">{children}</div>
      </div>
    </div>
  );
}

export function MoraleTrendIcon({
  trend,
  className = 'h-3.5 w-3.5',
}: {
  trend: 'up' | 'down' | 'flat';
  className?: string;
}) {
  if (trend === 'up') return <TrendingUp className={className} aria-hidden="true" />;
  if (trend === 'down') return <TrendingDown className={className} aria-hidden="true" />;
  return <Minus className={className} aria-hidden="true" />;
}

export function PlayerAvatar({
  name,
  position,
  primaryColor = '#10B981',
  size = 'md',
}: {
  name: string;
  position: Position;
  primaryColor?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const parts = name.trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();

  const posBg =
    position === 'GK'
      ? 'text-amber-300 border-amber-500/40'
      : position === 'DEF'
      ? 'text-sky-300 border-sky-500/40'
      : position === 'MID'
      ? 'text-emerald-300 border-emerald-500/40'
      : 'text-rose-300 border-rose-500/40';

  const dims =
    size === 'sm'
      ? 'h-9 w-9 text-xs rounded-lg'
      : size === 'lg'
      ? 'h-14 w-14 text-base rounded-2xl'
      : 'h-11 w-11 text-xs rounded-xl';

  return (
    <div
      className={`relative shrink-0 inline-flex flex-col items-center justify-center font-bold border bg-[#0B1117] overflow-hidden ${dims} ${posBg}`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-0 top-0 h-1.5 opacity-85"
        style={{ backgroundColor: primaryColor }}
      />
      <span className="mt-0.5 leading-none tracking-tight">{initials}</span>
      <span className="text-[8.5px] font-semibold opacity-80 leading-none mt-0.5">{position}</span>
    </div>
  );
}

export function PlayerSummaryCard({
  player,
  clubColor,
  statusLabel,
  statusToneClass = 'text-slate-400',
  isCaptain = false,
  roleLabel,
  onClick,
}: {
  player: Player;
  clubColor?: string;
  statusLabel?: string;
  statusToneClass?: string;
  isCaptain?: boolean;
  roleLabel?: string;
  onClick: () => void;
}) {
  const cond = getPlayerMatchCondition(player);
  const formLabel = getPlayerFormLabel(player);
  const moraleInfo = getPlayerMoraleIndicator(player);

  return (
    <button
      type="button"
      data-testid={`player-card-${player.id}`}
      onClick={onClick}
      className="w-full min-h-[72px] rounded-xl border border-slate-800/90 bg-[#0B1117]/80 hover:border-emerald-500/50 hover:bg-[#14202D] active:scale-[0.99] transition-all duration-150 p-3 flex items-center justify-between gap-3 text-left cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <PlayerAvatar name={player.name} position={player.position} primaryColor={clubColor} />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-white truncate">{player.name}</span>
            {isCaptain && (
              <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-label="Kapten" />
            )}
            {statusLabel && (
              <span className={`text-[11px] font-semibold shrink-0 ${statusToneClass}`}>
                · {statusLabel}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 tabular-nums">
            <span className="text-slate-200 font-semibold">
              {player.position} • {player.ovr}
            </span>
            {roleLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300/90">{roleLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Fitness {cond.fitness}%</span>
            <span aria-hidden="true">·</span>
            <span>Form {formLabel}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div
          data-testid={`roster-morale-${player.id}`}
          data-morale-level={moraleInfo.level}
          data-morale-trend={moraleInfo.trend}
          className="text-right tabular-nums"
        >
          <div className="text-base font-bold text-emerald-400 leading-none">{player.ovr}</div>
          <div
            className={`mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold ${moraleInfo.textColorClass}`}
          >
            <MoraleTrendIcon trend={moraleInfo.trend} className="h-3 w-3" />
            <span>{moraleInfo.value}%</span>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
      </div>
    </button>
  );
}

export function PlayerDetailModal({
  player,
  club,
  trainingUsedThisWeek,
  slotRole,
  onClose,
  onTrainPlayer,
  onSellPlayer,
}: {
  player: Player | null;
  club: Club;
  trainingUsedThisWeek: number;
  slotRole?: DetailedPlayerRole;
  onClose: () => void;
  onTrainPlayer?: (playerId: string) => void;
  onSellPlayer?: (playerId: string) => void;
}) {
  const [detailTab, setDetailTab] = useState<'overview' | 'condition' | 'contract'>('overview');

  useEffect(() => {
    setDetailTab('overview');
  }, [player?.id]);

  if (!player) return null;

  const cond = getPlayerMatchCondition(player);
  const moraleInfo = getPlayerMoraleIndicator(player);
  const effectiveRole = slotRole ?? player.preferredRole;
  const roleMeta = effectiveRole ? DETAILED_ROLE_CATALOG[effectiveRole] : null;
  const isStarter = club.lineupIds.includes(player.id);
  const isCaptain = club.tactics.captainId === player.id;

  return (
    <BottomSheetModal
      open={Boolean(player)}
      onClose={onClose}
      title={player.name}
      subtitle={`${player.position} · ${player.nationality} · Usia ${player.age}${roleMeta ? ` · ${roleMeta.label}` : ''}`}
      closeLabel="Tutup detail pemain"
      maxWidthClass="sm:max-w-lg"
    >
      {/* Top 4-Stat Quick Strip */}
      <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
        <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
          <div className="text-[11px] text-slate-400">OVR / POT</div>
          <div className="text-base font-bold text-emerald-400">
            {player.ovr}/{player.potential ?? player.ovr}
          </div>
        </div>
        <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
          <div className="text-[11px] text-slate-400">Fitness</div>
          <div className="text-base font-bold text-white">{cond.fitness}%</div>
        </div>
        <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
          <div className="text-[11px] text-slate-400">Gol / Ast</div>
          <div className="text-base font-bold text-white">
            {player.goals}/{player.assists}
          </div>
        </div>
        <div className="rounded-xl bg-[#0B1117] p-2.5 border border-slate-800">
          <div className="text-[11px] text-slate-400">Moral</div>
          <div className={`text-base font-bold ${moraleInfo.textColorClass}`}>
            {moraleInfo.value}%
          </div>
        </div>
      </div>

      {/* Inside-Modal Segmented Tabs (Detail Second) */}
      <div
        role="tablist"
        aria-label="Detail profil pemain"
        className="grid grid-cols-3 gap-1 rounded-xl bg-[#0B1117] p-1 border border-slate-800"
      >
        {(
          [
            { id: 'overview', label: 'Atribut' },
            { id: 'condition', label: 'Kondisi & Form' },
            { id: 'contract', label: 'Kontrak & Role' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={detailTab === t.id}
            onClick={() => setDetailTab(t.id)}
            className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              detailTab === t.id
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: ATTRIBUTES & DEVELOPMENT */}
      {detailTab === 'overview' && (
        <div className="space-y-4">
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
              const val = player.attributes[attr.key];
              const delta = player.attributeDeltas?.[attr.key] ?? 0;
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
                    <div className="h-full bg-emerald-500" style={{ width: `${val}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3 flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-400">Progres Perkembangan</span>
            <span className="font-semibold text-emerald-400">
              {player.trainingProgress ?? 30}% (
              {player.developmentTrend === 'rising'
                ? 'Berkembang'
                : player.developmentTrend === 'declining'
                ? 'Menurun'
                : 'Stabil'}
              )
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: 5-DIM CONDITION, MORALE & MATCH HISTORY */}
      {detailTab === 'condition' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 grid grid-cols-5 gap-2 text-center text-xs tabular-nums">
            <div>
              <div className="text-[10px] text-slate-400">Stamina</div>
              <div className="font-bold text-white mt-0.5">{player.stamina}%</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Fitness</div>
              <div className="font-bold text-emerald-400 mt-0.5">{cond.fitness}%</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Fatigue</div>
              <div
                className={`font-bold mt-0.5 ${
                  cond.fatigue >= 55 ? 'text-rose-400' : 'text-slate-200'
                }`}
              >
                {cond.fatigue}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Sharp</div>
              <div className="font-bold text-sky-300 mt-0.5">{cond.matchSharpness}%</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Recovery</div>
              <div className="font-bold text-white mt-0.5">{cond.recovery}%</div>
            </div>
          </div>

          <div data-testid="modal-morale-summary" className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-slate-300 font-medium">
                Status Moral{moraleInfo.sourceLabel ? ` · ${moraleInfo.sourceLabel}` : ''}
              </span>
              <span className={`inline-flex items-center gap-1 font-bold ${moraleInfo.textColorClass}`}>
                <MoraleTrendIcon trend={moraleInfo.trend} className="h-3.5 w-3.5" />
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

          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Riwayat Rating 5 Laga Terakhir</span>
              <span className="font-semibold text-white tabular-nums">
                Rata-rata {cond.recentFormAvg.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              {player.formHistory.length > 0 ? (
                player.formHistory.map((r, i) => (
                  <span
                    key={i}
                    className={`flex-1 text-center py-1.5 rounded-lg font-bold ${
                      r >= 7.3
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : r >= 6.4
                        ? 'bg-slate-800 text-slate-200'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {r.toFixed(1)}
                  </span>
                ))
              ) : (
                <span className="text-slate-500">Belum memiliki riwayat laga musim ini.</span>
              )}
            </div>
            <div className="pt-1 border-t border-slate-800/80 flex justify-between text-[11px] text-slate-400 tabular-nums">
              <span>Penampilan: {player.appearances}</span>
              <span>Clean Sheet: {player.cleanSheets}</span>
              <span>Kartu Kuning: {player.yellowCards}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CONTRACT, ROLE & CHEMISTRY */}
      {detailTab === 'contract' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <div className="text-slate-400">Nilai Pasar</div>
              <div className="text-sm font-bold text-amber-400 mt-0.5">
                {formatCurrency(player.value)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Gaji Mingguan</div>
              <div className="text-sm font-bold text-white mt-0.5">
                {formatCurrency(player.wage)}/pekan
              </div>
            </div>
            <div>
              <div className="text-slate-400">Sisa Kontrak</div>
              <div className="text-sm font-bold text-white mt-0.5">
                {player.contractYears} tahun
              </div>
            </div>
            <div>
              <div className="text-slate-400">Kepemimpinan</div>
              <div className="text-sm font-bold text-emerald-400 mt-0.5">
                {player.leadership ?? 70} {isCaptain ? '(Kapten)' : ''}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">
                Status Skuad: {isStarter ? 'Starting XI' : 'Cadangan / Rotasi'}
              </span>
              <span className="text-emerald-400 font-semibold">
                {(player.injuredMatches ?? 0) > 0
                  ? `Cedera (${player.injuredMatches}L)`
                  : player.suspendedMatches > 0
                  ? 'Skorsing'
                  : 'Siap Tampil'}
              </span>
            </div>
            {roleMeta && (
              <p className="text-slate-400 leading-relaxed">
                <strong className="text-slate-200">{roleMeta.label}:</strong> {roleMeta.summary}{' '}
                <span className="text-emerald-400">{roleMeta.effectHint}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Actions Footer */}
      {(onTrainPlayer || onSellPlayer) && (
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onTrainPlayer && (
              <button
                type="button"
                disabled={trainingUsedThisWeek >= 3 || club.budget < 400_000 || player.ovr >= 92}
                onClick={() => onTrainPlayer(player.id)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer"
              >
                <Dumbbell className="h-4 w-4" aria-hidden="true" />
                <span>Latih +1 OVR (€400K · {3 - trainingUsedThisWeek} sisa)</span>
              </button>
            )}

            {onSellPlayer && (
              <button
                type="button"
                disabled={club.players.length <= 14}
                onClick={() => {
                  onSellPlayer(player.id);
                  onClose();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-45 cursor-pointer"
              >
                <Coins className="h-4 w-4" aria-hidden="true" />
                <span>Jual ({formatCurrency(Math.round(player.value * 0.85))})</span>
              </button>
            )}
          </div>

          {club.players.length <= 14 && (
            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <UserCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Minimal 14 pemain harus tetap berada di skuad klub.</span>
            </p>
          )}
        </div>
      )}
    </BottomSheetModal>
  );
}

export function StatMetricMini({
  label,
  value,
  valueClass = 'text-white',
}: {
  label: string;
  value: string | number;
  valueClass?: string;
}) {
  return (
    <div className="py-1">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`text-base sm:text-lg font-bold tabular-nums mt-0.5 ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

export function ActivityIconTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
      <div className="min-w-0">
        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </h2>
        {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
