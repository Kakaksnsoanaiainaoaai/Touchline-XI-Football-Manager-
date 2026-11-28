import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Binoculars,
  Bookmark,
  Check,
  Globe,
  Handshake,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { formatCurrency } from '../engine/data';
import { evaluateTransferOffer, SCOUT_TIERS } from '../engine/league';
import type {
  Club,
  Position,
  ScoutAttributeFocus,
  ScoutRequest,
  ScoutTier,
  TransferListing,
  TransferNotification,
} from '../engine/types';

export type TransferSubTab = 'market' | 'scouting' | 'shortlist' | 'inbox' | 'scout';

interface TransfersViewProps {
  userClub: Club;
  market: TransferListing[];
  scoutedListings: TransferListing[];
  shortlistIds: string[];
  notifications: TransferNotification[];
  requestedSubTab?: TransferSubTab | null;
  onClearRequestedSubTab?: () => void;
  onToggleShortlist: (playerId: string) => void;
  onCompleteTransfer: (listingId: string, finalPrice: number) => void;
  onRunScouting: (request: ScoutRequest) => void;
  onRespondOffer: (notificationId: string, decision: 'accept' | 'reject') => void;
  onMarkNotificationsRead: () => void;
}

type PosFilter = 'ALL' | Position;

interface ScoutSearchResponse {
  answer: string;
  sources: Array<{ title: string; uri: string }>;
}

export function TransfersView({
  userClub,
  market,
  scoutedListings,
  shortlistIds,
  notifications,
  requestedSubTab,
  onClearRequestedSubTab,
  onToggleShortlist,
  onCompleteTransfer,
  onRunScouting,
  onRespondOffer,
  onMarkNotificationsRead,
}: TransfersViewProps) {
  const [subTab, setSubTab] = useState<TransferSubTab>('market');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [affordableOnly, setAffordableOnly] = useState(false);

  // Scouting state
  const [scoutPos, setScoutPos] = useState<Position | 'ANY'>('ANY');
  const [scoutAttr, setScoutAttr] = useState<ScoutAttributeFocus>('ANY');
  const [scoutTier, setScoutTier] = useState<ScoutTier>('regional');

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab);
      onClearRequestedSubTab?.();
    }
  }, [requestedSubTab, onClearRequestedSubTab]);

  const unreadOrPendingCount = useMemo(
    () => notifications.filter((n) => !n.read || n.status === 'pending').length,
    [notifications]
  );

  const [negotiating, setNegotiating] = useState<TransferListing | null>(null);
  const [offerAmount, setOfferAmount] = useState<number>(0);
  const [negFeedback, setNegFeedback] = useState<{
    accepted: boolean;
    message: string;
  } | null>(null);

  // Real-world Google Search Grounded Scout
  const [scoutQuery, setScoutQuery] = useState('');
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutResult, setScoutResult] = useState<ScoutSearchResponse | null>(null);
  const [scoutError, setScoutError] = useState<string | null>(null);

  const shortlistSet = useMemo(() => new Set(shortlistIds), [shortlistIds]);

  const filteredListings = useMemo(() => {
    const base =
      subTab === 'shortlist'
        ? [...market, ...scoutedListings].filter((m) => shortlistSet.has(m.player.id))
        : market;

    return base
      .filter((item) => {
        if (posFilter !== 'ALL' && item.player.position !== posFilter) return false;
        if (affordableOnly && item.askingPrice > userClub.budget) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            item.player.name.toLowerCase().includes(q) ||
            item.sellerClubName.toLowerCase().includes(q) ||
            item.player.nationality.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.player.ovr - a.player.ovr);
  }, [market, scoutedListings, subTab, shortlistSet, posFilter, affordableOnly, searchQuery, userClub.budget]);

  const openNegotiation = (listing: TransferListing) => {
    setNegotiating(listing);
    setOfferAmount(listing.askingPrice);
    setNegFeedback(null);
  };

  const handleSubmitOffer = () => {
    if (!negotiating) return;
    const evaluation = evaluateTransferOffer(negotiating, offerAmount, userClub);
    if (evaluation.accepted) {
      setNegFeedback({ accepted: true, message: evaluation.message });
      onCompleteTransfer(negotiating.id, offerAmount);
    } else {
      if (evaluation.counterOffer) {
        setOfferAmount(evaluation.counterOffer);
      }
      setNegFeedback({ accepted: false, message: evaluation.message });
    }
  };

  const handleRunScoutSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? scoutQuery).trim();
    if (!q) return;
    if (queryOverride) setScoutQuery(queryOverride);

    setScoutLoading(true);
    setScoutError(null);
    try {
      const resp = await fetch('/api/scout-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'scout', query: q }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Gagal menjalankan pemandu bakat.');
      }
      setScoutResult(data);
    } catch (err) {
      setScoutError(err instanceof Error ? err.message : 'Gagal memuat hasil pemandu bakat.');
    } finally {
      setScoutLoading(false);
    }
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Sub-tabs + Budget summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Menu Transfer dan Scouting"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#111A24] p-1 border border-slate-800 self-start"
        >
          {(
            [
              { id: 'market', label: `Bursa (${market.length})`, count: 0 },
              {
                id: 'scouting',
                label: scoutedListings.length > 0 ? `Scouting (${scoutedListings.length})` : 'Scouting',
                count: 0,
              },
              { id: 'inbox', label: 'Rumor & Tawaran', count: unreadOrPendingCount },
              { id: 'shortlist', label: `Pantauan (${shortlistIds.length})`, count: 0 },
              { id: 'scout', label: 'Scout Dunia Nyata', count: 0 },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === tab.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    subTab === tab.id
                      ? 'bg-slate-950 text-emerald-400'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-300 tabular-nums">
          Anggaran: <strong className="text-amber-400 text-sm">{formatCurrency(userClub.budget)}</strong>
          <span className="mx-2 text-slate-600">·</span>
          <span>Skuad {userClub.players.length}/26</span>
        </div>
      </div>

      {/* MARKET & SHORTLIST VIEW */}
      {(subTab === 'market' || subTab === 'shortlist') && (
        <div className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['ALL', 'GK', 'DEF', 'MID', 'FWD'] as PosFilter[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    posFilter === pos
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-[#0B1117] text-slate-300 border border-slate-800 hover:text-white'
                  }`}
                >
                  {pos === 'ALL' ? 'Semua' : pos}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[190px]">
                <label htmlFor="transfer-search" className="sr-only">
                  Cari nama pemain atau klub
                </label>
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="transfer-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, klub, negara..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#0B1117] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={affordableOnly}
                  onChange={(e) => setAffordableOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 accent-emerald-500"
                />
                <span>Sesuai Anggaran</span>
              </label>
            </div>
          </div>

          {filteredListings.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400 space-y-3">
              <p>
                {subTab === 'shortlist'
                  ? 'Belum ada pemain di daftar pantauan Anda. Tandai pemain dari Bursa Transfer atau hasil Scouting.'
                  : 'Tidak ada pemain yang cocok dengan filter pencarian Anda.'}
              </p>
              {subTab === 'market' && (
                <button
                  type="button"
                  onClick={() => setSubTab('scouting')}
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Binoculars className="h-4 w-4" aria-hidden="true" />
                  <span>Cari Pemain via Scouting</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {filteredListings.map((item) => {
                const isSaved = shortlistSet.has(item.player.id);
                const canAfford = item.askingPrice <= userClub.budget;

                return (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex h-10 w-11 items-center justify-center rounded-xl bg-[#0B1117] border border-slate-800 text-xs font-bold text-emerald-400 shrink-0">
                        {item.player.position}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {item.player.name}
                          </span>
                          <span className="text-xs font-bold text-amber-400 tabular-nums shrink-0">
                            OVR {item.player.ovr}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 tabular-nums mt-0.5 truncate">
                          {item.player.nationality} · {item.player.age} thn · {item.sellerClubName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <div className="text-left sm:text-right mr-1">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            canAfford ? 'text-white' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(item.askingPrice)}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {item.isFreeAgent ? 'Biaya Kontrak' : `Gaji ${formatCurrency(item.player.wage)}/wk`}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={isSaved ? `Hapus ${item.player.name} dari pantauan` : `Simpan ${item.player.name} ke pantauan`}
                        onClick={() => onToggleShortlist(item.player.id)}
                        className={`min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                          isSaved
                            ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                            : 'border-slate-700 bg-[#0B1117] text-slate-400 hover:text-white'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => openNegotiation(item)}
                        className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                      >
                        <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tawar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {subTab === 'market' && (
            <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-400">
              <span>Butuh posisi atau atribut khusus yang tidak tersedia di bursa?</span>
              <button
                type="button"
                onClick={() => setSubTab('scouting')}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B1117] px-3.5 py-1.5 font-semibold text-emerald-400 hover:border-emerald-500 cursor-pointer self-start sm:self-auto whitespace-nowrap"
              >
                <Binoculars className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gunakan Scouting</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* IN-GAME BUDGET SCOUTING FOR NON-MARKET PLAYERS */}
      {subTab === 'scouting' && (
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Binoculars className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>Pemandu Bakat Klub (Scouting)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Keluarkan anggaran untuk mencari pemain dengan posisi atau atribut spesifik di luar bursa transfer saat ini.
              </p>
            </div>
          </div>

          {/* Filter Form */}
          <div className="space-y-4 pb-4 border-b border-slate-800/80">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">1. Target Posisi</div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Target posisi scouting">
                {(
                  [
                    { id: 'ANY', label: 'Semua Posisi' },
                    { id: 'GK', label: 'GK' },
                    { id: 'DEF', label: 'DEF' },
                    { id: 'MID', label: 'MID' },
                    { id: 'FWD', label: 'FWD' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScoutPos(opt.id)}
                    aria-pressed={scoutPos === opt.id}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      scoutPos === opt.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#0B1117] text-slate-300 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">2. Fokus Atribut Spesifik</div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fokus atribut scouting">
                {(
                  [
                    { id: 'ANY', label: 'Seimbang' },
                    { id: 'pac', label: 'Kecepatan (PAC)' },
                    { id: 'sho', label: 'Tembakan (SHO)' },
                    { id: 'pas', label: 'Umpan (PAS)' },
                    { id: 'dri', label: 'Dribel (DRI)' },
                    { id: 'def', label: 'Bertahan (DEF)' },
                    { id: 'phy', label: 'Fisik (PHY)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScoutAttr(opt.id)}
                    aria-pressed={scoutAttr === opt.id}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      scoutAttr === opt.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-[#0B1117] text-slate-300 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">3. Cakupan & Biaya Anggaran</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(['regional', 'elite'] as ScoutTier[]).map((tierKey) => {
                  const spec = SCOUT_TIERS[tierKey];
                  const active = scoutTier === tierKey;
                  const affordable = userClub.budget >= spec.cost;
                  return (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => setScoutTier(tierKey)}
                      aria-pressed={active}
                      className={`min-h-[64px] text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-slate-800 bg-[#0B1117] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{spec.label}</span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            affordable ? 'text-amber-400' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(spec.cost)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">{spec.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-400 tabular-nums">
                {userClub.budget < SCOUT_TIERS[scoutTier].cost ? (
                  <span className="text-rose-400 font-semibold">
                    Anggaran tidak mencukupi untuk {SCOUT_TIERS[scoutTier].label}.
                  </span>
                ) : (
                  <span>
                    Biaya <strong className="text-amber-400">{formatCurrency(SCOUT_TIERS[scoutTier].cost)}</strong> akan langsung dipotong dari anggaran transfer.
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={userClub.budget < SCOUT_TIERS[scoutTier].cost}
                onClick={() =>
                  onRunScouting({
                    position: scoutPos,
                    attributeFocus: scoutAttr,
                    tier: scoutTier,
                  })
                }
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Binoculars className="h-4 w-4" aria-hidden="true" />
                <span>Mulai Scouting ({formatCurrency(SCOUT_TIERS[scoutTier].cost)})</span>
              </button>
            </div>
          </div>

          {/* Scouted Results */}
          <div className="space-y-3" data-testid="scouted-results-section">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-white">
                Hasil Pencarian Pemandu Bakat ({scoutedListings.length})
              </h4>
              {scoutedListings.length > 0 && (
                <span className="text-[11px] text-slate-400">
                  Eksklusif di luar bursa reguler
                </span>
              )}
            </div>

            {scoutedListings.length === 0 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-400">
                Belum ada laporan scouting aktif. Pilih posisi atau atribut di atas lalu klik Mulai Scouting.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {scoutedListings.map((item) => {
                  const isSaved = shortlistSet.has(item.player.id);
                  const canAfford = item.askingPrice <= userClub.budget;
                  const attrs = item.player.attributes;
                  const statPairs: Array<{ key: keyof typeof attrs; label: string; val: number }> = [
                    { key: 'pac', label: 'PAC', val: attrs.pac },
                    { key: 'sho', label: 'SHO', val: attrs.sho },
                    { key: 'pas', label: 'PAS', val: attrs.pas },
                    { key: 'dri', label: 'DRI', val: attrs.dri },
                    { key: 'def', label: 'DEF', val: attrs.def },
                    { key: 'phy', label: 'PHY', val: attrs.phy },
                  ];

                  return (
                    <div
                      key={item.id}
                      className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="inline-flex h-10 w-11 items-center justify-center rounded-xl bg-[#0B1117] border border-slate-800 text-xs font-bold text-emerald-400 shrink-0 mt-0.5">
                          {item.player.position}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {item.player.name}
                            </span>
                            <span className="text-xs font-bold text-amber-400 tabular-nums">
                              OVR {item.player.ovr}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {item.player.nationality} · {item.player.age} thn · {item.sellerClubName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums pt-0.5">
                            {statPairs.map((s) => {
                              const isHighlighted = scoutAttr === s.key || s.val >= 82;
                              return (
                                <span
                                  key={s.key}
                                  className={
                                    isHighlighted
                                      ? 'font-bold text-emerald-400'
                                      : 'text-slate-400'
                                  }
                                >
                                  {s.label} {s.val}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        <div className="text-left sm:text-right mr-1">
                          <div
                            className={`text-sm font-bold tabular-nums ${
                              canAfford ? 'text-white' : 'text-rose-400'
                            }`}
                          >
                            {formatCurrency(item.askingPrice)}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {item.isFreeAgent
                              ? 'Biaya Kontrak'
                              : `Gaji ${formatCurrency(item.player.wage)}/wk`}
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={
                            isSaved
                              ? `Hapus ${item.player.name} dari pantauan`
                              : `Simpan ${item.player.name} ke pantauan`
                          }
                          onClick={() => onToggleShortlist(item.player.id)}
                          className={`min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                            isSaved
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                              : 'border-slate-700 bg-[#0B1117] text-slate-400 hover:text-white'
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                        </button>

                        <button
                          type="button"
                          onClick={() => openNegotiation(item)}
                          className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                        >
                          <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tawar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* INBOX: INCOMING OFFERS & TRANSFER RUMORS */}
      {subTab === 'inbox' && (
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Rumor & Tawaran Masuk</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pantau minat klub lain dan putuskan tawaran resmi untuk pemain skuad Anda.
              </p>
            </div>

            {notifications.some((n) => !n.read && n.type === 'rumor') && (
              <button
                type="button"
                onClick={onMarkNotificationsRead}
                className="min-h-[38px] rounded-xl border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500 cursor-pointer"
              >
                Tandai Rumor Dibaca
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Belum ada rumor atau tawaran transfer masuk untuk pemain Anda pekan ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {notifications.map((notif) => {
                const isOffer = notif.type === 'offer';
                const isPending = notif.status === 'pending';
                const statusLabel =
                  notif.status === 'accepted'
                    ? 'DITERIMA'
                    : notif.status === 'rejected'
                    ? 'DITOLAK'
                    : isOffer
                    ? 'TAWARAN MASUK'
                    : 'RUMOR PASAR';

                const statusClass =
                  notif.status === 'accepted'
                    ? 'text-emerald-400'
                    : notif.status === 'rejected'
                    ? 'text-slate-400'
                    : isOffer
                    ? 'text-amber-400'
                    : 'text-sky-400';

                return (
                  <div
                    key={notif.id}
                    className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !notif.read || isPending ? '' : 'opacity-75'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className={`font-bold tracking-wider ${statusClass}`}>
                          {statusLabel}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-slate-400">Pekan {notif.week}</span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-slate-300 font-semibold">
                          {notif.playerPos} · OVR {notif.playerOvr}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-white">
                        {notif.playerName} &rarr; {notif.interestedClubName}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{notif.message}</p>
                    </div>

                    {isOffer && isPending && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRespondOffer(notif.id, 'reject')}
                          className="min-h-[42px] rounded-xl border border-slate-700 bg-[#0B1117] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-rose-500/60 hover:text-rose-200 cursor-pointer"
                        >
                          Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondOffer(notif.id, 'accept')}
                          className="min-h-[42px] rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
                        >
                          Terima ({formatCurrency(notif.offerAmount ?? 0)})
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* REAL-WORLD GOOGLE SEARCH SCOUT TAB */}
      {subTab === 'scout' && (
        <section className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Globe className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Laporan Pemandu Bakat Dunia Nyata</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Cari profil pemain sepak bola asli, talenta muda, atau referensi taktik dari web melalui Google Search Grounding.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRunScoutSearch();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <label htmlFor="scout-query-input" className="sr-only">
              Kueri pemandu bakat
            </label>
            <input
              id="scout-query-input"
              type="text"
              value={scoutQuery}
              onChange={(e) => setScoutQuery(e.target.value)}
              placeholder="Contoh: Profil Lamine Yamal atau gelandang box-to-box terbaik..."
              className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#0B1117] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={scoutLoading || !scoutQuery.trim()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{scoutLoading ? 'Mencari...' : 'Cari Laporan'}</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {[
              'Gelandang bertahan muda potensial Eropa',
              'Bek sayap modern dengan umpan silang terbaik',
              'Striker muda Indonesia paling menjanjikan',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleRunScoutSearch(preset)}
                className="min-h-[36px] rounded-lg border border-slate-800 bg-[#0B1117] px-3 py-1.5 text-xs text-slate-300 hover:border-emerald-500/60 hover:text-white cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          {scoutError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {scoutError}
            </div>
          )}

          {scoutResult && (
            <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-4 space-y-3">
              <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                Ringkasan Chief Scout
              </div>
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                {scoutResult.answer}
              </p>
              {scoutResult.sources.length > 0 && (
                <div className="pt-2 border-t border-slate-800/80 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-400">Referensi Google Search:</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {scoutResult.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-emerald-400 hover:underline truncate max-w-[260px]"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Transfer Negotiation Modal */}
      {negotiating && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="neg-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-700 bg-[#111A24] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-emerald-400">
                  {negotiating.player.position} · OVR {negotiating.player.ovr} · {negotiating.sellerClubName}
                </div>
                <h3 id="neg-modal-title" className="text-lg font-bold text-white mt-0.5">
                  Negosiasi: {negotiating.player.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup negosiasi"
                onClick={() => setNegotiating(null)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">Permintaan Klub</div>
                <div className="text-base font-bold text-white tabular-nums mt-0.5">
                  {formatCurrency(negotiating.askingPrice)}
                </div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">Anggaran Anda</div>
                <div className="text-base font-bold text-amber-400 tabular-nums mt-0.5">
                  {formatCurrency(userClub.budget)}
                </div>
              </div>
            </div>

            {!negFeedback?.accepted && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="offer-slider" className="text-slate-300 font-medium">
                    Nilai Tawaran Anda
                  </label>
                  <span className="text-base font-bold text-emerald-400 tabular-nums">
                    {formatCurrency(offerAmount)}
                  </span>
                </div>
                <input
                  id="offer-slider"
                  type="range"
                  min={Math.round(negotiating.askingPrice * 0.7)}
                  max={Math.round(negotiating.askingPrice * 1.25)}
                  step={50_000}
                  value={offerAmount}
                  onChange={(e) => setOfferAmount(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{formatCurrency(Math.round(negotiating.askingPrice * 0.7))}</span>
                  <span>{formatCurrency(Math.round(negotiating.askingPrice * 1.25))}</span>
                </div>
              </div>
            )}

            {negFeedback && (
              <div
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  negFeedback.accepted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                }`}
              >
                {negFeedback.message}
              </div>
            )}

            <div className="pt-1 flex gap-2.5">
              {negFeedback?.accepted ? (
                <button
                  type="button"
                  onClick={() => setNegotiating(null)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Selesai</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitOffer}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Handshake className="h-4 w-4" aria-hidden="true" />
                  <span>Kirim Tawaran ({formatCurrency(offerAmount)})</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
