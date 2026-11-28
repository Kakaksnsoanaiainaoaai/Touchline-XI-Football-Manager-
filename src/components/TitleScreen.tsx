import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, RotateCcw, Search } from 'lucide-react';
import { formatCurrency, LEAGUES } from '../engine/data';
import { calculateTeamStrength } from '../engine/tactics';
import type { Club, LeagueId } from '../engine/types';
import { ClubCrest } from './ClubCrest';

interface TitleScreenProps {
  selectedLeagueId: LeagueId;
  onSelectLeague: (leagueId: LeagueId) => void;
  clubsForLeague: Club[];
  selectedClubId: string;
  onSelectClub: (clubId: string) => void;
  onStartNewCareer: () => void;
  hasSavedCareer: boolean;
  onContinueCareer: () => void;
}

export function TitleScreen({
  selectedLeagueId,
  onSelectLeague,
  clubsForLeague,
  selectedClubId,
  onSelectClub,
  onStartNewCareer,
  hasSavedCareer,
  onContinueCareer,
}: TitleScreenProps) {
  const [clubQuery, setClubQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT') return;
        e.preventDefault();
        onStartNewCareer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartNewCareer]);

  const selectedClub =
    clubsForLeague.find((c) => c.id === selectedClubId) ?? clubsForLeague[0];

  const filteredClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    if (!q) return clubsForLeague;
    return clubsForLeague.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q)
    );
  }, [clubsForLeague, clubQuery]);

  const leagueInfo = LEAGUES[selectedLeagueId];

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#0B1117] text-slate-100 flex flex-col justify-between">
      {/* Atmospheric Stadium Backdrop */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <img
          src="/src/assets/images/title_stadium_backdrop_1795812065702.jpg"
          alt="Stadion sepak bola saat senja"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1117] via-[#0B1117]/88 to-[#0B1117]/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1117] via-transparent to-[#0B1117]/75" />
      </div>

      {/* Main Content Split */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10">
        {/* Left/Top Negative-Space Brand Lockup */}
        <section className="lg:col-span-5 space-y-5 mb-7 lg:mb-0">
          <div className="inline-flex items-center gap-3">
            <svg
              width="44"
              height="44"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="4"
                y="4"
                width="40"
                height="40"
                rx="10"
                fill="#10B981"
                fillOpacity="0.16"
                stroke="#10B981"
                strokeWidth="2"
              />
              <path
                d="M13 32L24 12L35 32H13Z"
                stroke="#10B981"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <circle cx="24" cy="25" r="3.5" fill="#F59E0B" />
            </svg>
            <div>
              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                TOUCHLINE XI
              </h1>
              <p className="text-xs font-medium tracking-widest uppercase text-emerald-400 mt-1">
                Premier League &amp; LaLiga Edition
              </p>
            </div>
          </div>

          <h2
            className="text-2xl sm:text-3xl font-bold text-slate-100 leading-tight max-w-md"
            style={{ textWrap: 'balance', fontFamily: 'var(--font-display)' }}
          >
            Atur formasi, kendalikan taktik laga langsung, dan bawa klubmu ke puncak klasemen.
          </h2>

          <p className="text-sm sm:text-base text-slate-300 max-w-md leading-relaxed">
            Pilih Liga Inggris atau Liga Spanyol, kelola 18 pemain nyata di setiap klub, lakukan negosiasi transfer, dan pimpin 38 pekan liga penuh tantangan.
          </p>

          {/* Selected Club Compact Summary */}
          {selectedClub && (
            <div className="rounded-2xl border border-slate-800 bg-[#111A24]/90 p-3.5 flex items-center justify-between gap-3 max-w-md">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest
                  shortName={selectedClub.shortName}
                  primaryColor={selectedClub.primaryColor}
                  secondaryColor={selectedClub.secondaryColor}
                  shape={selectedClub.emblemShape}
                  size={40}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{selectedClub.name}</div>
                  <div className="text-xs text-slate-400 truncate">
                    {leagueInfo.name} · {selectedClub.stadium}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-base font-bold text-emerald-400">
                  OVR {calculateTeamStrength(selectedClub).overall}
                </div>
                <div className="text-[11px] text-amber-400 font-semibold">
                  {formatCurrency(selectedClub.budget)}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStartNewCareer}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 cursor-pointer"
            >
              <span>Mulai Karier ({selectedClub?.shortName})</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {hasSavedCareer && (
              <button
                type="button"
                onClick={onContinueCareer}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#111A24]/90 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-emerald-500/60 hover:bg-[#182330] active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Lanjutkan Karier</span>
              </button>
            )}
          </div>
        </section>

        {/* Right League & Club Selector Panel */}
        <section className="lg:col-span-7 space-y-3" aria-label="Pilih Liga dan Klub">
          {/* League Tabs + Club Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Pilih Kompetisi Liga"
              className="inline-flex items-center gap-1 rounded-xl bg-[#111A24]/95 p-1 border border-slate-800 self-start"
            >
              {(['premier-league', 'laliga'] as LeagueId[]).map((lid) => {
                const cfg = LEAGUES[lid];
                const active = selectedLeagueId === lid;
                return (
                  <button
                    key={lid}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setClubQuery('');
                      onSelectLeague(lid);
                    }}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {cfg.name} ({cfg.country})
                  </button>
                );
              })}
            </div>

            <div className="relative sm:w-56">
              <label htmlFor="title-club-search" className="sr-only">
                Cari klub
              </label>
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="title-club-search"
                type="text"
                value={clubQuery}
                onChange={(e) => setClubQuery(e.target.value)}
                placeholder="Cari klub atau kota..."
                className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-[#111A24]/95 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span>{leagueInfo.subtitle}</span>
            <span className="tabular-nums">{filteredClubs.length} Klub</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[390px] overflow-y-auto pr-1">
            {filteredClubs.map((club) => {
              const strength = calculateTeamStrength(club);
              const isSelected = club.id === selectedClub?.id;
              return (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => onSelectClub(club.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-colors cursor-pointer min-h-[44px] ${
                    isSelected
                      ? 'border-emerald-500 bg-[#162432]/95'
                      : 'border-slate-800 bg-[#111A24]/85 hover:border-slate-700 hover:bg-[#16202C]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClubCrest
                        shortName={club.shortName}
                        primaryColor={club.primaryColor}
                        secondaryColor={club.secondaryColor}
                        shape={club.emblemShape}
                        size={38}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {club.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {club.city} · {club.tactics.formation} · Target #{club.targetRank}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-emerald-400 tabular-nums leading-none">
                        {strength.overall}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                        {formatCurrency(club.budget)}
                      </div>
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-300 leading-relaxed line-clamp-2">
                    {club.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Single flat borderless control hint line */}
      <footer className="relative z-10 w-full px-4 pb-4 pt-2 text-center">
        <p className="text-xs text-slate-400">
          Ketuk / Klik Navigasi · Enter Mulai Karier · Esc Jeda Permainan
        </p>
      </footer>
    </div>
  );
}
