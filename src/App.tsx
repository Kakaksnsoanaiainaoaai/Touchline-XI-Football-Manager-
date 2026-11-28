import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Home,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ClubCrest, TrophyCupIcon } from './components/ClubCrest';
import { DashboardView } from './components/DashboardView';
import { LeagueView } from './components/LeagueView';
import { MatchdayView } from './components/MatchdayView';
import { SquadTacticsView } from './components/SquadTacticsView';
import { TitleScreen } from './components/TitleScreen';
import { TransfersView, type TransferSubTab } from './components/TransfersView';
import { soundEngine } from './engine/audio';
import { formatCurrency, generateInitialClubs, LEAGUES } from './engine/data';
import {
  answerPressConference,
  applyMatchPreparation,
  applyWeeklyTrainingSchedule,
  buildOpponentAnalysis,
  completeMatchweek,
  computeStandings,
  generateSchedule,
  generateWeeklyTransferActivity,
  respondToIncomingOffer,
  runScoutingMission,
} from './engine/league';
import {
  applySubstitution,
  createLiveMatch,
  resolveVarReview,
  stepMatchMinute,
} from './engine/matchEngine';
import { generateInitialRelationships } from './engine/squadIntel';
import {
  applyPresetToTactics,
  DEFAULT_TACTICAL_SLIDERS,
  FORMATIONS,
  getDefaultRoleForSlot,
  pickBestLineup,
  resolveClubLeadershipAndSetPieces,
  swapLineupPlayers,
} from './engine/tactics';
import type {
  CareerState,
  DetailedPlayerRole,
  FormationId,
  GameScreenState,
  LeagueId,
  MainTab,
  MatchPreparationFocus,
  Mentality,
  PlayerInstructions,
  ScoutRequest,
  SetPieceTactics,
  TacticalSliders,
  Tactics,
  TeamTacticPreset,
  TrainingFocusArea,
  TransferNotification,
} from './engine/types';

const STORAGE_KEY = 'touchline-xi-career-v2';

function createFreshCareer(
  leagueId: LeagueId,
  userClubId: string,
  seed = 202611
): CareerState {
  const { clubs, market } = generateInitialClubs(seed, leagueId);
  const fixtures = generateSchedule(clubs);
  const club = clubs.find((c) => c.id === userClubId) ?? clubs[0];
  const leagueMeta = LEAGUES[leagueId];

  const baseState: CareerState = {
    season: 1,
    leagueId,
    leagueName: leagueMeta.name,
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: club.id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [
      {
        id: 'news-welcome',
        week: 1,
        category: 'Liga',
        headline: `Selamat datang di ${club.name}!`,
        detail: `Dewan klub menargetkan finis di posisi #${club.targetRank} atau lebih baik di ${leagueMeta.name} musim ini. Susun XI terbaik Anda sebelum pekan pembuka.`,
      },
    ],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: null,
  };

  const initialNotifs = generateWeeklyTransferActivity(baseState);
  return {
    ...baseState,
    transferNotifications: initialNotifs,
  };
}

function loadSavedCareer(): CareerState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || !Array.isArray(parsed.clubs) || !parsed.userClubId) return null;
    return {
      ...parsed,
      leagueId: parsed.leagueId ?? 'premier-league',
      leagueName: parsed.leagueName ?? 'Premier League',
      scoutedListings: Array.isArray(parsed.scoutedListings) ? parsed.scoutedListings : [],
      transferNotifications: Array.isArray(parsed.transferNotifications)
        ? parsed.transferNotifications
        : [],
      clubs: parsed.clubs.map((c) => {
        const players = Array.isArray(c.players)
          ? c.players.map((p) => {
              const stamina = p.stamina ?? 85;
              const age = p.age ?? 25;
              return {
                ...p,
                injuredMatches: p.injuredMatches ?? 0,
                fitness: p.fitness ?? Math.min(100, stamina + 4),
                fatigue: p.fatigue ?? Math.max(4, 100 - stamina),
                matchSharpness: p.matchSharpness ?? 78,
                recovery: p.recovery ?? Math.round(70 + ((p.attributes?.phy ?? 72) - 70) * 0.4),
                leadership: p.leadership ?? Math.min(94, Math.max(48, Math.round(52 + age * 0.8 + (p.ovr - 70) * 0.6))),
                potential: p.potential ?? Math.min(94, age <= 22 ? p.ovr + 6 : age <= 26 ? p.ovr + 2 : p.ovr),
                trainingProgress: p.trainingProgress ?? 30,
                developmentTrend: p.developmentTrend ?? (age <= 23 ? 'rising' : age >= 31 ? 'declining' : 'steady'),
                attributeDeltas: p.attributeDeltas ?? {},
                matchesMissedInRow: p.matchesMissedInRow ?? 0,
              };
            })
          : [];

        const formation = c.tactics?.formation ?? '4-3-3';
        const baseTactics: Tactics = {
          ...c.tactics,
          formation,
          approach: c.tactics?.approach ?? 'balanced',
          preset: c.tactics?.preset ?? 'balanced',
          sliders: c.tactics?.sliders ?? { ...DEFAULT_TACTICAL_SLIDERS },
        };

        const playerMap = new Map(players.map((pl) => [pl.id, pl]));
        const slotRoles: Record<number, DetailedPlayerRole> = { ...(baseTactics.slotRoles ?? {}) };
        FORMATIONS[formation].forEach((slot, idx) => {
          if (!slotRoles[idx]) {
            slotRoles[idx] = getDefaultRoleForSlot(slot.roleLabel, playerMap.get(c.lineupIds?.[idx]));
          }
        });

        const hydratedClub = {
          ...c,
          players,
          tactics: {
            ...baseTactics,
            slotRoles,
            slotInstructions: baseTactics.slotInstructions ?? {},
          },
          lastLineupIds: c.lastLineupIds ?? [...(c.lineupIds ?? [])],
          lineupStability: c.lineupStability ?? 84,
          relationships:
            Array.isArray(c.relationships) && c.relationships.length > 0
              ? c.relationships
              : generateInitialRelationships(players, c.lineupIds ?? []),
        };

        const { captainId, setPieces } = resolveClubLeadershipAndSetPieces(hydratedClub);
        return {
          ...hydratedClub,
          tactics: {
            ...hydratedClub.tactics,
            captainId,
            setPieces,
          },
        };
      }),
    };
  } catch {
    return null;
  }
}

export default function App() {
  const leagueBundles = useMemo(
    () => ({
      'premier-league': generateInitialClubs(202611, 'premier-league').clubs,
      laliga: generateInitialClubs(202611, 'laliga').clubs,
    }),
    []
  );

  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>('premier-league');
  const clubsForSelectedLeague = leagueBundles[selectedLeagueId];
  const [selectedStarterId, setSelectedStarterId] = useState<string>(
    leagueBundles['premier-league'][0].id
  );
  const [savedCareer, setSavedCareer] = useState<CareerState | null>(() => loadSavedCareer());

  const initialAutoStart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const initialCareer = useMemo(
    () =>
      initialAutoStart
        ? createFreshCareer('premier-league', leagueBundles['premier-league'][0].id)
        : savedCareer ?? createFreshCareer('premier-league', leagueBundles['premier-league'][0].id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [screenState, setScreenState] = useState<GameScreenState>(
    initialAutoStart ? 'playing' : 'title'
  );
  const [career, setCareer] = useState<CareerState>(initialCareer);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [requestedTransferSubTab, setRequestedTransferSubTab] = useState<TransferSubTab | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [transferAlert, setTransferAlert] = useState<TransferNotification | null>(() =>
    initialAutoStart ? initialCareer.transferNotifications[0] ?? null : null
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Mirror state machine to body[data-state]
  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  // Persist career state while playing
  useEffect(() => {
    if (screenState === 'playing' || screenState === 'paused') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
        setSavedCareer(career);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [career, screenState]);

  // Keyboard Escape / P for Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.key.toLowerCase() === 'p' && screenState !== 'title')) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (screenState === 'playing') {
          setScreenState('paused');
        } else if (screenState === 'paused') {
          setScreenState('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screenState]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleStartNewCareer = useCallback(() => {
    soundEngine.playWhistle();
    const fresh = createFreshCareer(
      selectedLeagueId,
      selectedStarterId,
      202611 + Math.floor(Math.random() * 500)
    );
    setCareer(fresh);
    setActiveTab('home');
    setScreenState('playing');
    if (
      fresh.transferNotifications.length > 0 &&
      fresh.transferNotifications[0].type === 'offer'
    ) {
      setTransferAlert(fresh.transferNotifications[0]);
    } else {
      setTransferAlert(null);
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [selectedLeagueId, selectedStarterId]);

  const handleContinueCareer = useCallback(() => {
    if (!savedCareer) return;
    soundEngine.playTap();
    setCareer(savedCareer);
    setTransferAlert(null);
    setActiveTab('home');
    setScreenState(savedCareer.currentWeek > savedCareer.totalWeeks ? 'gameover' : 'playing');
  }, [savedCareer]);

  const userClub = useMemo(
    () => career.clubs.find((c) => c.id === career.userClubId) ?? career.clubs[0],
    [career]
  );

  const currentFixture = useMemo(
    () =>
      career.fixtures.find(
        (fx) =>
          fx.week === career.currentWeek &&
          (fx.homeClubId === userClub.id || fx.awayClubId === userClub.id)
      ),
    [career.fixtures, career.currentWeek, userClub.id]
  );

  const updateUserClub = useCallback((updater: (club: typeof userClub) => typeof userClub) => {
    setCareer((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) => (c.id === prev.userClubId ? updater(c) : c)),
    }));
  }, []);

  const handleChangeMentality = useCallback(
    (mentality: Mentality) => {
      soundEngine.playTap();
      updateUserClub((c) => {
        const currentSliders = c.tactics.sliders ?? DEFAULT_TACTICAL_SLIDERS;
        const nextMentalityVal = mentality === 'attacking' ? 78 : mentality === 'defensive' ? 30 : 54;
        return {
          ...c,
          tactics: {
            ...c.tactics,
            mentality,
            sliders: { ...currentSliders, mentality: nextMentalityVal },
          },
        };
      });
    },
    [updateUserClub]
  );

  const handleChangeFormation = useCallback(
    (formation: FormationId) => {
      soundEngine.playTap();
      updateUserClub((c) => {
        const nextLineup = pickBestLineup(c.players, formation);
        const pMap = new Map(c.players.map((p) => [p.id, p]));
        const nextSlotRoles: Record<number, DetailedPlayerRole> = {};
        FORMATIONS[formation].forEach((slot, idx) => {
          nextSlotRoles[idx] = getDefaultRoleForSlot(slot.roleLabel, pMap.get(nextLineup[idx]));
        });
        const nextClub = {
          ...c,
          tactics: { ...c.tactics, formation, slotRoles: nextSlotRoles },
          lineupIds: nextLineup,
        };
        const { captainId, setPieces } = resolveClubLeadershipAndSetPieces(nextClub, nextLineup);
        return {
          ...nextClub,
          tactics: { ...nextClub.tactics, captainId, setPieces },
        };
      });
      showToast(`Formasi diubah ke ${formation} dengan XI terbaik.`);
    },
    [updateUserClub, showToast]
  );

  const handleUpdateTactics = useCallback(
    (tactics: Tactics) => {
      soundEngine.playTap();
      updateUserClub((c) => ({ ...c, tactics }));
    },
    [updateUserClub]
  );

  const handleSelectTacticPreset = useCallback(
    (preset: TeamTacticPreset) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        tactics: applyPresetToTactics(c.tactics, preset),
      }));
      showToast('Preset taktik dan slider diperbarui.');
    },
    [updateUserClub, showToast]
  );

  const handleUpdateSliders = useCallback(
    (sliders: TacticalSliders) => {
      updateUserClub((c) => ({
        ...c,
        tactics: {
          ...c.tactics,
          sliders,
          mentality:
            sliders.mentality >= 68
              ? 'attacking'
              : sliders.mentality <= 38
              ? 'defensive'
              : 'balanced',
          pressing:
            sliders.pressingIntensity >= 74
              ? 'high'
              : sliders.pressingIntensity <= 38
              ? 'low'
              : 'medium',
          passing:
            sliders.passingDirectness >= 70
              ? 'direct'
              : sliders.passingDirectness <= 35
              ? 'short'
              : 'mixed',
        },
      }));
    },
    [updateUserClub]
  );

  const handleUpdateSlotRole = useCallback(
    (slotIndex: number, role: DetailedPlayerRole) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        tactics: {
          ...c.tactics,
          slotRoles: { ...(c.tactics.slotRoles ?? {}), [slotIndex]: role },
        },
      }));
    },
    [updateUserClub]
  );

  const handleUpdateSlotInstructions = useCallback(
    (slotIndex: number, instructions: PlayerInstructions) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        tactics: {
          ...c.tactics,
          slotInstructions: { ...(c.tactics.slotInstructions ?? {}), [slotIndex]: instructions },
        },
      }));
    },
    [updateUserClub]
  );

  const handleSetCaptain = useCallback(
    (playerId: string) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        tactics: { ...c.tactics, captainId: playerId },
      }));
      const pName = userClub.players.find((p) => p.id === playerId)?.name ?? 'Kapten';
      showToast(`${pName} ditunjuk sebagai kapten tim.`);
    },
    [updateUserClub, userClub.players, showToast]
  );

  const handleSetSetPieces = useCallback(
    (setPieces: SetPieceTactics) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        tactics: { ...c.tactics, setPieces },
      }));
    },
    [updateUserClub]
  );

  const handleSelectMatchPreparation = useCallback(
    (focus: MatchPreparationFocus) => {
      const result = applyMatchPreparation(career, focus);
      if (result.ok) {
        soundEngine.playDeal();
        setCareer(result.nextState);
      } else {
        soundEngine.playTap();
      }
      showToast(result.feedback);
    },
    [career, showToast]
  );

  const handleSwapSlot = useCallback(
    (slotIndex: number, playerId: string) => {
      soundEngine.playTap();
      updateUserClub((c) => ({
        ...c,
        lineupIds: swapLineupPlayers(c.lineupIds, slotIndex, playerId),
      }));
    },
    [updateUserClub]
  );

  const handleAutoPickLineup = useCallback(() => {
    soundEngine.playTap();
    updateUserClub((c) => ({
      ...c,
      lineupIds: pickBestLineup(c.players, c.tactics.formation),
    }));
    showToast('Susunan 11 pemain terbaik otomatis diterapkan.');
  }, [updateUserClub, showToast]);

  const handleRunRecovery = useCallback(() => {
    if (career.recoveryUsedThisWeek) return;
    soundEngine.playDeal();
    setCareer((prev) => ({
      ...prev,
      recoveryUsedThisWeek: true,
      clubs: prev.clubs.map((c) =>
        c.id !== prev.userClubId
          ? c
          : {
              ...c,
              players: c.players.map((p) => ({
                ...p,
                stamina: Math.min(100, p.stamina + 12),
              })),
            }
      ),
    }));
    showToast('Sesi pemulihan selesai: Stamina seluruh skuad +12%.');
  }, [career.recoveryUsedThisWeek, showToast]);

  const handleTrainPlayer = useCallback(
    (playerId: string) => {
      if (career.trainingUsedThisWeek >= 3 || userClub.budget < 400_000) return;
      soundEngine.playDeal();
      setCareer((prev) => ({
        ...prev,
        trainingUsedThisWeek: prev.trainingUsedThisWeek + 1,
        clubs: prev.clubs.map((c) =>
          c.id !== prev.userClubId
            ? c
            : {
                ...c,
                budget: c.budget - 400_000,
                players: c.players.map((p) =>
                  p.id !== playerId
                    ? p
                    : {
                        ...p,
                        ovr: Math.min(92, p.ovr + 1),
                        value: Math.round(p.value * 1.08),
                        attributes: {
                          pac: Math.min(96, p.attributes.pac + 1),
                          sho: Math.min(96, p.attributes.sho + 1),
                          pas: Math.min(96, p.attributes.pas + 1),
                          dri: Math.min(96, p.attributes.dri + 1),
                          def: Math.min(96, p.attributes.def + 1),
                          phy: Math.min(96, p.attributes.phy + 1),
                        },
                      }
                ),
              }
        ),
      }));
      showToast('Latihan individu berhasil: +1 OVR!');
    },
    [career.trainingUsedThisWeek, userClub.budget, showToast]
  );

  const handleSellPlayer = useCallback(
    (playerId: string) => {
      if (userClub.players.length <= 14) return;
      const target = userClub.players.find((p) => p.id === playerId);
      if (!target) return;
      const salePrice = Math.round(target.value * 0.85);
      soundEngine.playDeal();
      updateUserClub((c) => {
        const remaining = c.players.filter((p) => p.id !== playerId);
        const needsRepick = c.lineupIds.includes(playerId);
        return {
          ...c,
          budget: c.budget + salePrice,
          players: remaining,
          lineupIds: needsRepick ? pickBestLineup(remaining, c.tactics.formation) : c.lineupIds,
        };
      });
      showToast(`${target.name} terjual seharga ${formatCurrency(salePrice)}.`);
    },
    [userClub.players, updateUserClub, showToast]
  );

  const handleToggleShortlist = useCallback((playerId: string) => {
    soundEngine.playTap();
    setCareer((prev) => {
      const exists = prev.shortlistIds.includes(playerId);
      return {
        ...prev,
        shortlistIds: exists
          ? prev.shortlistIds.filter((id) => id !== playerId)
          : [...prev.shortlistIds, playerId],
      };
    });
  }, []);

  const handleCompleteTransfer = useCallback(
    (listingId: string, finalPrice: number) => {
      const allListings = [...career.market, ...(career.scoutedListings ?? [])];
      const listing = allListings.find((m) => m.id === listingId);
      if (!listing) return;
      soundEngine.playDeal();

      setCareer((prev) => ({
        ...prev,
        market: prev.market.filter((m) => m.id !== listingId),
        scoutedListings: (prev.scoutedListings ?? []).filter((m) => m.id !== listingId),
        shortlistIds: prev.shortlistIds.filter((id) => id !== listing.player.id),
        clubs: prev.clubs.map((c) =>
          c.id !== prev.userClubId
            ? c
            : {
                ...c,
                budget: Math.max(0, c.budget - finalPrice),
                players: [
                  ...c.players,
                  { ...listing.player, stamina: 95, morale: 85, contractYears: 3 },
                ],
              }
        ),
        news: [
          {
            id: `news-tr-${listing.player.id}`,
            week: prev.currentWeek,
            category: 'Transfer' as const,
            headline: `Rekrutan Baru: ${listing.player.name}`,
            detail: `${userClub.name} meresmikan transfer ${listing.player.name} (${listing.player.position}, OVR ${listing.player.ovr}) senilai ${formatCurrency(finalPrice)}.`,
          },
          ...prev.news,
        ].slice(0, 12),
      }));
      showToast(`${listing.player.name} resmi bergabung ke skuad!`);
    },
    [career.market, career.scoutedListings, userClub.name, showToast]
  );

  const handleRunScouting = useCallback(
    (request: ScoutRequest) => {
      const result = runScoutingMission(career, request);
      if (result.ok) {
        soundEngine.playDeal();
        setCareer(result.nextState);
      } else {
        soundEngine.playTap();
      }
      showToast(result.feedback);
    },
    [career, showToast]
  );

  // Matchday Controls
  const handleStartNextMatch = useCallback(() => {
    soundEngine.playTap();
    setActiveTab('match');
  }, []);

  const handleKickOffMatch = useCallback(() => {
    if (!currentFixture) return;
    const home = career.clubs.find((c) => c.id === currentFixture.homeClubId);
    const away = career.clubs.find((c) => c.id === currentFixture.awayClubId);
    if (!home || !away) return;

    const activePrep =
      career.matchPreparationWeek === career.currentWeek ? career.matchPreparation ?? null : null;
    const homePrep = home.id === career.userClubId ? activePrep : null;
    const awayPrep = away.id === career.userClubId ? activePrep : null;

    soundEngine.playWhistle();
    const live = createLiveMatch(
      currentFixture,
      home,
      away,
      Math.random,
      career.userClubId,
      homePrep,
      awayPrep
    );
    setCareer((prev) => ({ ...prev, activeMatch: live }));
  }, [
    currentFixture,
    career.clubs,
    career.userClubId,
    career.matchPreparation,
    career.matchPreparationWeek,
    career.currentWeek,
  ]);

  const handleTickMinute = useCallback(() => {
    setCareer((prev) => {
      if (
        !prev.activeMatch ||
        prev.activeMatch.isFullTime ||
        prev.activeMatch.isHalfTime ||
        prev.activeMatch.pendingVar
      ) {
        return prev;
      }
      const home = prev.clubs.find((c) => c.id === prev.activeMatch!.homeClubId);
      const away = prev.clubs.find((c) => c.id === prev.activeMatch!.awayClubId);
      if (!home || !away) return prev;

      const prevGoals = prev.activeMatch.homeGoals + prev.activeMatch.awayGoals;
      const nextMatch = stepMatchMinute(prev.activeMatch, home, away);
      const newGoals = nextMatch.homeGoals + nextMatch.awayGoals;
      if (newGoals > prevGoals) {
        soundEngine.playGoal();
      } else if (nextMatch.pendingVar) {
        soundEngine.playVarAlert();
      } else if (nextMatch.isFullTime || nextMatch.isHalfTime) {
        soundEngine.playWhistle();
      }
      return { ...prev, activeMatch: nextMatch };
    });
  }, []);

  const handleResolveVar = useCallback(() => {
    setCareer((prev) => {
      if (!prev.activeMatch || !prev.activeMatch.pendingVar) return prev;
      const home = prev.clubs.find((c) => c.id === prev.activeMatch!.homeClubId);
      const away = prev.clubs.find((c) => c.id === prev.activeMatch!.awayClubId);
      if (!home || !away) return prev;

      const prevGoals = prev.activeMatch.homeGoals + prev.activeMatch.awayGoals;
      const nextMatch = resolveVarReview(prev.activeMatch, home, away);
      const newGoals = nextMatch.homeGoals + nextMatch.awayGoals;

      if (newGoals > prevGoals) {
        soundEngine.playGoal();
      } else if (nextMatch.isFullTime || nextMatch.isHalfTime) {
        soundEngine.playWhistle();
      } else {
        soundEngine.playTap();
      }
      return { ...prev, activeMatch: nextMatch };
    });
  }, []);

  const handleResumeSecondHalf = useCallback(() => {
    soundEngine.playWhistle();
    setCareer((prev) =>
      prev.activeMatch
        ? { ...prev, activeMatch: { ...prev.activeMatch, isHalfTime: false } }
        : prev
    );
  }, []);

  const handleSubstitute = useCallback((outId: string, inId: string) => {
    soundEngine.playTap();
    setCareer((prev) => {
      if (!prev.activeMatch) return prev;
      const side = prev.activeMatch.homeClubId === prev.userClubId ? 'home' : 'away';
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club) return prev;
      const nextMatch = applySubstitution(prev.activeMatch, side, outId, inId, club);
      return { ...prev, activeMatch: nextMatch };
    });
  }, []);

  const handleFinishMatchweek = useCallback(() => {
    if (!career.activeMatch) return;
    soundEngine.playTap();
    const nextState = completeMatchweek(career, career.activeMatch);
    setCareer(nextState);
    if (nextState.currentWeek > nextState.totalWeeks) {
      setTransferAlert(null);
      setScreenState('gameover');
    } else {
      setActiveTab('home');
      showToast(`Pekan ${career.currentWeek} selesai! Klasemen diperbarui.`);
      const latestNotif = nextState.transferNotifications[0];
      if (
        latestNotif &&
        latestNotif.week === nextState.currentWeek &&
        latestNotif.type === 'offer'
      ) {
        setTransferAlert(latestNotif);
      } else {
        setTransferAlert(null);
      }
    }
  }, [career, showToast]);

  const handleRespondOffer = useCallback(
    (notificationId: string, decision: 'accept' | 'reject') => {
      const result = respondToIncomingOffer(career, notificationId, decision);
      if (result.accepted) {
        soundEngine.playDeal();
      } else {
        soundEngine.playTap();
      }
      setCareer(result.nextState);
      showToast(result.feedback);
      if (transferAlert?.id === notificationId) {
        setTransferAlert(null);
      }
    },
    [career, showToast, transferAlert]
  );

  const handleMarkTransferNotificationsRead = useCallback(() => {
    soundEngine.playTap();
    setCareer((prev) => ({
      ...prev,
      transferNotifications: prev.transferNotifications.map((n) =>
        n.type === 'rumor' ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const handleAnswerPressConference = useCallback(
    (optionId: string) => {
      const result = answerPressConference(career, optionId);
      if (result.ok) {
        if (result.moraleDelta >= 0) {
          soundEngine.playDeal();
        } else {
          soundEngine.playTap();
        }
        setCareer(result.nextState);
        showToast(result.feedback);
      }
    },
    [career, showToast]
  );

  const handleSelectTrainingSchedule = useCallback(
    (focus: TrainingFocusArea) => {
      const result = applyWeeklyTrainingSchedule(career, focus);
      if (result.ok) {
        soundEngine.playDeal();
        setCareer(result.nextState);
      } else {
        soundEngine.playTap();
      }
      showToast(result.feedback);
    },
    [career, showToast]
  );

  const transferBadgeCount = useMemo(
    () =>
      (career.transferNotifications ?? []).filter((n) => !n.read || n.status === 'pending')
        .length,
    [career.transferNotifications]
  );

  // TITLE SCREEN
  if (screenState === 'title') {
    return (
      <TitleScreen
        selectedLeagueId={selectedLeagueId}
        onSelectLeague={(lid) => {
          soundEngine.playTap();
          setSelectedLeagueId(lid);
          setSelectedStarterId(leagueBundles[lid][0].id);
        }}
        clubsForLeague={clubsForSelectedLeague}
        selectedClubId={selectedStarterId}
        onSelectClub={(id) => {
          soundEngine.playTap();
          setSelectedStarterId(id);
        }}
        onStartNewCareer={handleStartNewCareer}
        hasSavedCareer={Boolean(savedCareer && savedCareer.currentWeek <= savedCareer.totalWeeks)}
        onContinueCareer={handleContinueCareer}
      />
    );
  }

  const navItems: Array<{ id: MainTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Beranda', icon: Home },
    { id: 'squad', label: 'Skuad', icon: Users },
    { id: 'match', label: 'Laga', icon: Play },
    { id: 'transfers', label: 'Transfer', icon: ArrowLeftRight },
    { id: 'league', label: 'Liga', icon: Trophy },
  ];

  const homeClubForMatch = currentFixture
    ? career.clubs.find((c) => c.id === currentFixture.homeClubId)
    : undefined;
  const awayClubForMatch = currentFixture
    ? career.clubs.find((c) => c.id === currentFixture.awayClubId)
    : undefined;

  const standings = computeStandings(career.clubs, career.fixtures);
  const finalRank = standings.findIndex((r) => r.clubId === userClub.id) + 1;
  const finalRow = standings[finalRank - 1];

  const opponentForMatch =
    homeClubForMatch && awayClubForMatch
      ? homeClubForMatch.id === userClub.id
        ? awayClubForMatch
        : homeClubForMatch
      : undefined;
  const opponentAnalysis = opponentForMatch
    ? buildOpponentAnalysis(opponentForMatch, standings)
    : null;

  return (
    <div className="min-h-dvh w-full bg-[#0B1117] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop & Mobile-Landscape Left Navigation Rail */}
      <aside className="hidden md:flex md:w-16 lg:w-60 shrink-0 flex-col justify-between border-r border-slate-800 bg-[#0E161F] sticky top-0 h-dvh overflow-y-auto p-2 lg:p-4">
        <div className="space-y-2 lg:space-y-5">
          {/* Club Identity */}
          <div className="flex items-center justify-center lg:justify-start gap-3 px-1">
            <ClubCrest
              shortName={userClub.shortName}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              shape={userClub.emblemShape}
              size={34}
            />
            <div className="hidden lg:block min-w-0">
              <div className="text-sm font-bold text-white truncate">{userClub.name}</div>
              <div className="text-[11px] text-emerald-400 font-semibold tabular-nums">
                {formatCurrency(userClub.budget)} · P{Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
              </div>
            </div>
          </div>

          <nav aria-label="Navigasi Utama" className="space-y-1 lg:space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badge = item.id === 'transfers' ? transferBadgeCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setActiveTab(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  aria-label={badge > 0 ? `${item.label} (${badge} pembaruan)` : item.label}
                  className={`relative w-full min-h-[38px] lg:min-h-[44px] flex items-center justify-center lg:justify-between gap-2 rounded-xl px-2 lg:px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:bg-[#16202C] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="hidden lg:inline">{item.label}</span>
                  </span>
                  {badge > 0 && (
                    <span
                      data-testid="transfer-badge-desktop"
                      className={`absolute top-1 right-1 lg:static inline-flex h-4 min-w-[16px] lg:h-5 lg:min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-slate-950 text-emerald-400'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 lg:space-y-2 pt-2 lg:pt-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
            className="w-full min-h-[38px] lg:min-h-[42px] flex items-center justify-center lg:justify-start gap-3 rounded-xl border border-slate-800 bg-[#111A24] px-2 lg:px-3 py-1.5 lg:py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            <span className="hidden lg:inline">{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
          </button>

          <button
            type="button"
            onClick={() => setScreenState('paused')}
            aria-label="Jeda permainan"
            className="w-full min-h-[38px] lg:min-h-[42px] flex items-center justify-center lg:justify-start gap-3 rounded-xl border border-slate-800 bg-[#111A24] px-2 lg:px-3 py-1.5 lg:py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            <Pause className="h-4 w-4" />
            <span className="hidden lg:inline">Jeda (Esc)</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Portrait Compact Sticky Top Bar (52px) */}
        <header className="md:hidden sticky top-0 z-40 h-[52px] flex items-center justify-between gap-2 px-3 bg-[#0E161F] border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest
              shortName={userClub.shortName}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              shape={userClub.emblemShape}
              size={30}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{userClub.name}</div>
              <div className="text-[10px] text-emerald-400 font-semibold tabular-nums">
                {formatCurrency(userClub.budget)} · Pekan {Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>
            <button
              type="button"
              onClick={() => setScreenState('paused')}
              aria-label="Jeda permainan"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white cursor-pointer"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Desktop Sub-header strip */}
        <div className="hidden md:flex items-center justify-between px-6 py-3.5 border-b border-slate-800/80 bg-[#0B1117]">
          <div>
            <h1
              className="text-xl font-bold text-white tracking-wide uppercase leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeTab === 'home'
                ? 'Pusat Manajer'
                : activeTab === 'squad'
                ? 'Skuad & Formasi'
                : activeTab === 'match'
                ? `Hari Pertandingan · Pekan ${Math.min(career.currentWeek, career.totalWeeks)}`
                : activeTab === 'transfers'
                ? 'Bursa Transfer & Pemandu Bakat'
                : 'Klasemen & Statistik Liga'}
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400 tabular-nums">
            <span className="text-slate-200 font-semibold">{career.leagueName}</span>
            <span aria-hidden="true">·</span>
            <span>Musim {career.season}</span>
            <span aria-hidden="true">·</span>
            <span>Pekan {Math.min(career.currentWeek, career.totalWeeks)} dari {career.totalWeeks}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400 font-semibold">{formatCurrency(userClub.budget)}</span>
          </div>
        </div>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-20 md:pb-6">
          {activeTab === 'home' && (
            <DashboardView
              state={career}
              onNavigate={(t) => {
                soundEngine.playTap();
                setActiveTab(t);
              }}
              onStartNextMatch={handleStartNextMatch}
              onChangeMentality={handleChangeMentality}
              onRunRecovery={handleRunRecovery}
              onAutoPickLineup={handleAutoPickLineup}
              onAnswerPressConference={handleAnswerPressConference}
              onSelectTrainingSchedule={handleSelectTrainingSchedule}
            />
          )}

          {activeTab === 'squad' && (
            <SquadTacticsView
              club={userClub}
              currentWeek={career.currentWeek}
              trainingUsedThisWeek={career.trainingUsedThisWeek}
              matchPreparation={
                career.matchPreparationWeek === career.currentWeek
                  ? career.matchPreparation ?? null
                  : null
              }
              matchPreparationLocked={career.matchPreparationWeek === career.currentWeek}
              onChangeFormation={handleChangeFormation}
              onUpdateTactics={handleUpdateTactics}
              onSelectPreset={handleSelectTacticPreset}
              onUpdateSliders={handleUpdateSliders}
              onUpdateSlotRole={handleUpdateSlotRole}
              onUpdateSlotInstructions={handleUpdateSlotInstructions}
              onSetCaptain={handleSetCaptain}
              onSetSetPieces={handleSetSetPieces}
              onSelectMatchPreparation={handleSelectMatchPreparation}
              onSwapSlot={handleSwapSlot}
              onAutoPickLineup={handleAutoPickLineup}
              onTrainPlayer={handleTrainPlayer}
              onSellPlayer={handleSellPlayer}
            />
          )}

          {activeTab === 'match' && (
            <MatchdayView
              week={career.currentWeek}
              totalWeeks={career.totalWeeks}
              userClubId={career.userClubId}
              fixture={currentFixture}
              homeClub={homeClubForMatch}
              awayClub={awayClubForMatch}
              opponentAnalysis={opponentAnalysis}
              matchPreparation={
                career.matchPreparationWeek === career.currentWeek
                  ? career.matchPreparation ?? null
                  : null
              }
              liveMatch={career.activeMatch}
              onStartMatch={handleKickOffMatch}
              onTickMinute={handleTickMinute}
              onResolveVar={handleResolveVar}
              onResumeSecondHalf={handleResumeSecondHalf}
              onChangeMentality={handleChangeMentality}
              onUpdateTactics={handleUpdateTactics}
              onSubstitute={handleSubstitute}
              onFinishMatchweek={handleFinishMatchweek}
            />
          )}

          {activeTab === 'transfers' && (
            <TransfersView
              userClub={userClub}
              market={career.market}
              scoutedListings={career.scoutedListings ?? []}
              shortlistIds={career.shortlistIds}
              notifications={career.transferNotifications ?? []}
              requestedSubTab={requestedTransferSubTab}
              onClearRequestedSubTab={() => setRequestedTransferSubTab(null)}
              onToggleShortlist={handleToggleShortlist}
              onCompleteTransfer={handleCompleteTransfer}
              onRunScouting={handleRunScouting}
              onRespondOffer={handleRespondOffer}
              onMarkNotificationsRead={handleMarkTransferNotificationsRead}
            />
          )}

          {activeTab === 'league' && (
            <LeagueView
              leagueName={career.leagueName}
              clubs={career.clubs}
              fixtures={career.fixtures}
              currentWeek={career.currentWeek}
              totalWeeks={career.totalWeeks}
              userClubId={career.userClubId}
            />
          )}
        </main>
      </div>

      {/* Mobile Portrait Fixed Bottom Tab Bar (60px, total sticky <= 112px / 13.2% of 844px) */}
      <nav
        aria-label="Menu Bawah Mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] grid grid-cols-5 items-center bg-[#0E161F] border-t border-slate-800"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badge = item.id === 'transfers' ? transferBadgeCount : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setActiveTab(item.id);
              }}
              aria-current={active ? 'page' : undefined}
              aria-label={badge > 0 ? `${item.label} (${badge} pembaruan)` : item.label}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                {badge > 0 && (
                  <span
                    data-testid="transfer-badge-mobile"
                    className="absolute -top-1.5 -right-2.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-slate-950 tabular-nums"
                  >
                    {badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Dedicated Transfer Rumor / Incoming Offer Toast Panel */}
      {transferAlert && activeTab !== 'match' && (
        <aside
          role="region"
          aria-label="Notifikasi Bursa Transfer"
          data-testid="transfer-toast-panel"
          className="fixed bottom-[68px] md:bottom-5 right-3 left-3 sm:left-auto sm:w-[360px] z-40 rounded-2xl border border-amber-400/50 bg-[#131E2A] p-3.5 shadow-xl space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
              <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {transferAlert.type === 'offer' ? 'Tawaran Klub Lain Masuk' : 'Rumor Bursa Transfer'}
              </span>
            </div>
            <button
              type="button"
              aria-label="Tutup notifikasi transfer"
              onClick={() => setTransferAlert(null)}
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer -mt-1 -mr-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed">{transferAlert.message}</p>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setRequestedTransferSubTab('inbox');
                setActiveTab('transfers');
                setTransferAlert(null);
              }}
              className="min-h-[36px] rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
            >
              {transferAlert.type === 'offer' ? 'Tinjau Tawaran' : 'Lihat Rumor'}
            </button>
          </div>
        </aside>
      )}

      {/* Non-blocking Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-14 md:top-4 right-4 left-4 sm:left-auto sm:max-w-sm z-40 rounded-xl border border-emerald-500/40 bg-[#111A24]/95 px-4 py-2.5 text-xs font-semibold text-emerald-200 shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* PAUSE MODAL */}
      {screenState === 'paused' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#111A24] p-5 space-y-4">
            <div className="flex items-center gap-3">
              <Shield className="h-6 w-6 text-emerald-400" aria-hidden="true" />
              <div>
                <h2 id="pause-modal-title" className="text-lg font-bold text-white">
                  Permainan Dijeda
                </h2>
                <p className="text-xs text-slate-400">
                  {userClub.name} · Pekan {Math.min(career.currentWeek, career.totalWeeks)}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setScreenState('playing')}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Lanjutkan Permainan</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#182330] px-4 py-2 text-xs font-semibold text-slate-100 hover:border-emerald-500/60 cursor-pointer"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                <span>{muted ? 'Aktifkan Efek Suara' : 'Bisukan Efek Suara'}</span>
              </button>

              <button
                type="button"
                onClick={handleStartNewCareer}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0B1117] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/60 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Ulangi Musim dari Pekan 1</span>
              </button>

              <button
                type="button"
                onClick={() => setScreenState('title')}
                className="w-full min-h-[44px] rounded-xl border border-slate-800 px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Kembali ke Layar Judul
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SEASON COMPLETE / GAMEOVER MODAL */}
      {screenState === 'gameover' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="season-end-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111A24] p-6 text-center space-y-4">
            <div className="flex justify-center">
              <TrophyCupIcon size={64} />
            </div>

            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Akhir Musim {career.season}
              </div>
              <h2
                id="season-end-title"
                className="text-3xl font-bold text-white mt-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {finalRank === 1
                  ? 'JUARA LIGA UTAMA!'
                  : finalRank <= userClub.targetRank
                  ? 'TARGET KLUB TERCAPAI!'
                  : `FINIS PERINGKAT #${finalRank}`}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {userClub.name} menutup musim dengan catatan {finalRow?.won ?? 0} Menang, {finalRow?.drawn ?? 0} Seri, {finalRow?.lost ?? 0} Kalah.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">Peringkat</div>
                <div className="text-xl font-bold text-amber-400 tabular-nums">#{finalRank}</div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">Total Poin</div>
                <div className="text-xl font-bold text-emerald-400 tabular-nums">{finalRow?.points ?? 0}</div>
              </div>
              <div className="rounded-xl bg-[#0B1117] p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">Selisih Gol</div>
                <div className="text-xl font-bold text-white tabular-nums">
                  {(finalRow?.gd ?? 0) > 0 ? `+${finalRow?.gd}` : finalRow?.gd ?? 0}
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleStartNewCareer}
                className="flex-1 min-h-[46px] rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
              >
                Main Lagi (Musim Baru)
              </button>
              <button
                type="button"
                onClick={() => setScreenState('title')}
                className="min-h-[46px] rounded-xl border border-slate-700 bg-[#182330] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                Pilih Klub Lain
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
