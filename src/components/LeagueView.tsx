import { useMemo, useState } from 'react';
import { Award, Calendar, ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { computeStandings, getLeagueLeaders } from '../engine/league';
import type { Club, Fixture } from '../engine/types';
import { ClubCrest } from './ClubCrest';

interface LeagueViewProps {
  leagueName: string;
  clubs: Club[];
  fixtures: Fixture[];
  currentWeek: number;
  totalWeeks: number;
  userClubId: string;
}

type LeagueSubTab = 'standings' | 'fixtures' | 'leaders';

export function LeagueView({
  leagueName,
  clubs,
  fixtures,
  currentWeek,
  totalWeeks,
  userClubId,
}: LeagueViewProps) {
  const [subTab, setSubTab] = useState<LeagueSubTab>('standings');
  const [selectedWeek, setSelectedWeek] = useState<number>(Math.min(currentWeek, totalWeeks));

  const standings = useMemo(() => computeStandings(clubs, fixtures), [clubs, fixtures]);
  const leaders = useMemo(() => getLeagueLeaders(clubs), [clubs]);
  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  const weekFixtures = useMemo(
    () => fixtures.filter((fx) => fx.week === selectedWeek),
    [fixtures, selectedWeek]
  );

  return (
    <div className="space-y-4 pb-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Navigasi Liga dan Klasemen"
          className="inline-flex items-center gap-1 rounded-xl bg-[#111A24] p-1 border border-slate-800"
        >
          {(
            [
              { id: 'standings', label: 'Klasemen', icon: Trophy },
              { id: 'fixtures', label: 'Jadwal & Hasil', icon: Calendar },
              { id: 'leaders', label: 'Statistik Pemain', icon: Award },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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

        <div className="text-xs text-slate-400 tabular-nums">
          {leagueName} · Pekan {Math.min(currentWeek, totalWeeks)}/{totalWeeks}
        </div>
      </div>

      {/* TAB 1: KLASEMEN */}
      {subTab === 'standings' && (
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-[#0B1117]/60">
                  <th className="py-3 pl-4 pr-2 w-10">#</th>
                  <th className="py-3 px-2">Klub</th>
                  <th className="py-3 px-2 text-center">Main</th>
                  <th className="py-3 px-2 text-center hidden sm:table-cell">M</th>
                  <th className="py-3 px-2 text-center hidden sm:table-cell">S</th>
                  <th className="py-3 px-2 text-center hidden sm:table-cell">K</th>
                  <th className="py-3 px-2 text-center">SG</th>
                  <th className="py-3 px-2 text-center">Poin</th>
                  <th className="py-3 pl-2 pr-4 text-right hidden md:table-cell">Form</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {standings.map((row, idx) => {
                  const pos = idx + 1;
                  const isUser = row.clubId === userClubId;
                  const zoneTag =
                    pos <= 4
                      ? 'text-emerald-400'
                      : pos <= 6
                      ? 'text-sky-400'
                      : pos >= 18
                      ? 'text-rose-400'
                      : 'text-slate-400';

                  return (
                    <tr
                      key={row.clubId}
                      className={`${
                        isUser ? 'bg-emerald-500/12 font-semibold' : 'hover:bg-[#182330]/60'
                      }`}
                    >
                      <td className={`py-3 pl-4 pr-2 tabular-nums font-bold ${zoneTag}`}>
                        {pos}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest
                            shortName={row.shortName}
                            primaryColor={row.primaryColor}
                            secondaryColor={row.secondaryColor}
                            shape={row.emblemShape}
                            size={26}
                          />
                          <span className="truncate text-white">{row.clubName}</span>
                          {isUser && (
                            <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                              (Anda)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-300">
                        {row.played}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-300 hidden sm:table-cell">
                        {row.won}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-300 hidden sm:table-cell">
                        {row.drawn}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-300 hidden sm:table-cell">
                        {row.lost}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-300">
                        {row.gd > 0 ? `+${row.gd}` : row.gd}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums font-bold text-white">
                        {row.points}
                      </td>
                      <td className="py-3 pl-2 pr-4 hidden md:table-cell">
                        <div className="flex items-center justify-end gap-1">
                          {row.form.length > 0 ? (
                            row.form.map((f, fIdx) => (
                              <span
                                key={fIdx}
                                className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                                  f === 'W'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : f === 'D'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-rose-500/20 text-rose-300'
                                }`}
                              >
                                {f === 'W' ? 'M' : f === 'D' ? 'S' : 'K'}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-500">-</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-800 bg-[#0B1117]/50 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-400">
            <span className="text-emerald-400 font-semibold">1–4: Liga Champions</span>
            <span className="text-sky-400 font-semibold">5–6: Liga Europa</span>
            <span className="text-rose-400 font-semibold">18–20: Zona Degradasi</span>
          </div>
        </section>
      )}

      {/* TAB 2: JADWAL & HASIL */}
      {subTab === 'fixtures' && (
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Pekan sebelumnya"
              disabled={selectedWeek <= 1}
              onClick={() => setSelectedWeek((w) => Math.max(1, w - 1))}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0B1117] text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="text-center">
              <div className="text-sm font-bold text-white tabular-nums">
                Pekan {selectedWeek} dari {totalWeeks}
              </div>
              <div className="text-[11px] text-slate-400">
                {selectedWeek < currentWeek ? 'Hasil Resmi' : selectedWeek === currentWeek ? 'Pekan Berjalan' : 'Mendatang'}
              </div>
            </div>

            <button
              type="button"
              aria-label="Pekan berikutnya"
              disabled={selectedWeek >= totalWeeks}
              onClick={() => setSelectedWeek((w) => Math.min(totalWeeks, w + 1))}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 bg-[#0B1117] text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="divide-y divide-slate-800/80">
            {weekFixtures.map((fx) => {
              const home = clubMap.get(fx.homeClubId);
              const away = clubMap.get(fx.awayClubId);
              if (!home || !away) return null;
              const involvesUser = home.id === userClubId || away.id === userClubId;

              return (
                <div
                  key={fx.id}
                  className={`py-3 px-2 grid grid-cols-11 items-center gap-2 rounded-xl ${
                    involvesUser ? 'bg-emerald-500/10' : ''
                  }`}
                >
                  <div className="col-span-4 flex items-center justify-end gap-2 text-right min-w-0">
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {home.name}
                    </span>
                    <ClubCrest
                      shortName={home.shortName}
                      primaryColor={home.primaryColor}
                      secondaryColor={home.secondaryColor}
                      shape={home.emblemShape}
                      size={26}
                    />
                  </div>

                  <div className="col-span-3 text-center tabular-nums">
                    {fx.played ? (
                      <span className="inline-block rounded-lg bg-[#0B1117] border border-slate-700 px-2.5 py-1 text-xs sm:text-sm font-bold text-white">
                        {fx.homeGoals} - {fx.awayGoals}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">vs</span>
                    )}
                  </div>

                  <div className="col-span-4 flex items-center gap-2 min-w-0">
                    <ClubCrest
                      shortName={away.shortName}
                      primaryColor={away.primaryColor}
                      secondaryColor={away.secondaryColor}
                      shape={away.emblemShape}
                      size={26}
                    />
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {away.name}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: STATISTIK PEMAIN */}
      {subTab === 'leaders' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Pencetak Gol Terbanyak',
              rows: leaders.topScorers,
              metric: (p: { goals: number }) => `${p.goals} Gol`,
            },
            {
              title: 'Raja Assist',
              rows: leaders.topAssists,
              metric: (p: { assists: number }) => `${p.assists} Assist`,
            },
            {
              title: 'Kiper Nirbobol (Clean Sheet)',
              rows: leaders.topKeepers,
              metric: (p: { cleanSheets: number }) => `${p.cleanSheets} CS`,
            },
          ].map((board) => (
            <section
              key={board.title}
              className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-white">{board.title}</h3>
              <div className="divide-y divide-slate-800/80">
                {board.rows.map((item, idx) => (
                  <div
                    key={item.player.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-4 text-slate-400 font-bold tabular-nums">{idx + 1}</span>
                      <ClubCrest
                        shortName={item.club.shortName}
                        primaryColor={item.club.primaryColor}
                        secondaryColor={item.club.secondaryColor}
                        shape={item.club.emblemShape}
                        size={22}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{item.player.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {item.club.shortName} · OVR {item.player.ovr}
                        </div>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-400 tabular-nums shrink-0">
                      {board.metric(item.player)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
