import { createScoutedListing, formatCurrency } from './data';
import { simulateQuickMatch } from './matchEngine';
import {
  applyWeeklyPlayerDevelopment,
  evolveSquadRelationships,
  MATCH_PREPARATION_OPTIONS,
} from './squadIntel';
import {
  calculateTeamStrength,
  getTacticalApproachLabel,
  pickBestLineup,
  resolveClubLeadershipAndSetPieces,
} from './tactics';
import type {
  CareerState,
  Club,
  Fixture,
  InjurySeverity,
  LeagueStandingRow,
  LiveMatchState,
  MatchPreparationFocus,
  Player,
  Position,
  PressConferenceState,
  ScoutRequest,
  ScoutTier,
  TrainingFocusArea,
  TransferListing,
  TransferNotification,
} from './types';

/**
 * Generates a balanced double round-robin schedule using the circle/Berger method.
 * For 12 clubs -> 22 weeks, 6 fixtures per week (132 total fixtures).
 */
export function generateSchedule(clubs: Club[]): Fixture[] {
  const n = clubs.length;
  if (n < 2 || n % 2 !== 0) return [];

  const clubIds = clubs.map((c) => c.id);
  const fixed = clubIds[0];
  const rotating = clubIds.slice(1);
  const halfRounds = n - 1;
  const firstHalf: Fixture[] = [];

  for (let round = 0; round < halfRounds; round++) {
    const week = round + 1;
    const roundOrder = [fixed, ...rotating];

    for (let i = 0; i < n / 2; i++) {
      const a = roundOrder[i];
      const b = roundOrder[n - 1 - i];
      const flipHome = (i === 0 && round % 2 === 1) || (i > 0 && (round + i) % 2 === 1);
      const homeClubId = flipHome ? b : a;
      const awayClubId = flipHome ? a : b;

      firstHalf.push({
        id: `fx-w${week}-${i + 1}`,
        week,
        homeClubId,
        awayClubId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
      });
    }

    // Rotate array clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  // Second half reverses home/away
  const secondHalf: Fixture[] = firstHalf.map((fx, idx) => ({
    id: `fx-w${fx.week + halfRounds}-${(idx % (n / 2)) + 1}`,
    week: fx.week + halfRounds,
    homeClubId: fx.awayClubId,
    awayClubId: fx.homeClubId,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  }));

  return [...firstHalf, ...secondHalf];
}

export function computeStandings(clubs: Club[], fixtures: Fixture[]): LeagueStandingRow[] {
  const rows = new Map<string, LeagueStandingRow>();

  for (const club of clubs) {
    rows.set(club.id, {
      clubId: club.id,
      clubName: club.name,
      shortName: club.shortName,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      emblemShape: club.emblemShape,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    });
  }

  const playedFixtures = fixtures
    .filter((f) => f.played)
    .sort((a, b) => a.week - b.week);

  for (const fx of playedFixtures) {
    const home = rows.get(fx.homeClubId);
    const away = rows.get(fx.awayClubId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.gf += fx.homeGoals;
    home.ga += fx.awayGoals;
    away.gf += fx.awayGoals;
    away.ga += fx.homeGoals;

    if (fx.homeGoals > fx.awayGoals) {
      home.won += 1;
      home.points += 3;
      home.form.push('W');
      away.lost += 1;
      away.form.push('L');
    } else if (fx.homeGoals < fx.awayGoals) {
      away.won += 1;
      away.points += 3;
      away.form.push('W');
      home.lost += 1;
      home.form.push('L');
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form.push('D');
      away.form.push('D');
    }
  }

  const result = Array.from(rows.values()).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    form: r.form.slice(-5),
  }));

  result.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });

  return result;
}

export interface LeagueLeader {
  player: Player;
  club: Club;
}

export function getLeagueLeaders(clubs: Club[]): {
  topScorers: LeagueLeader[];
  topAssists: LeagueLeader[];
  topKeepers: LeagueLeader[];
} {
  const all: LeagueLeader[] = [];
  for (const club of clubs) {
    for (const player of club.players) {
      all.push({ player, club });
    }
  }

  return {
    topScorers: [...all]
      .sort((a, b) => b.player.goals - a.player.goals || b.player.ovr - a.player.ovr)
      .slice(0, 8),
    topAssists: [...all]
      .sort((a, b) => b.player.assists - a.player.assists || b.player.ovr - a.player.ovr)
      .slice(0, 8),
    topKeepers: [...all]
      .filter((x) => x.player.position === 'GK')
      .sort((a, b) => b.player.cleanSheets - a.player.cleanSheets || b.player.ovr - a.player.ovr)
      .slice(0, 8),
  };
}

export interface TransferEvaluation {
  accepted: boolean;
  message: string;
  counterOffer?: number;
}

export function evaluateTransferOffer(
  listing: TransferListing,
  offerAmount: number,
  userClub: Club
): TransferEvaluation {
  if (offerAmount > userClub.budget) {
    return {
      accepted: false,
      message: 'Anggaran transfer klub tidak mencukupi untuk tawaran ini.',
    };
  }

  if (userClub.players.length >= 26) {
    return {
      accepted: false,
      message: 'Skuad penuh (maksimal 26 pemain). Jual pemain terlebih dahulu.',
    };
  }

  const ratio = offerAmount / Math.max(1, listing.askingPrice);
  const repBonus = userClub.reputation >= 80 ? 0.05 : 0;

  if (ratio + repBonus >= 0.96) {
    return {
      accepted: true,
      message: listing.isFreeAgent
        ? `${listing.player.name} menyetujui kontrak dan resmi bergabung dengan ${userClub.name}!`
        : `${listing.sellerClubName} menerima tawaran Anda! ${listing.player.name} resmi bergabung.`,
    };
  }

  if (ratio + repBonus >= 0.82) {
    const counterOffer = Math.round((listing.askingPrice * 0.96) / 50_000) * 50_000;
    return {
      accepted: false,
      counterOffer,
      message: `${listing.sellerClubName} merasa tawaran masih terlalu rendah dan meminta negosiasi ulang.`,
    };
  }

  return {
    accepted: false,
    message: `Tawaran ditolak mentah-mentah. Naikkan nominal mendekati nilai permintaan pasar.`,
  };
}

function applyMatchResultsToClub(
  club: Club,
  goalsFor: number,
  goalsAgainst: number,
  lineupIds: string[],
  events: Fixture['events'],
  staminaOverrides?: Record<string, number>,
  ratingOverrides?: Record<string, number>,
  prepFocus?: MatchPreparationFocus | null,
  rankDelta?: number
): Club {
  const won = goalsFor > goalsAgainst;
  const drawn = goalsFor === goalsAgainst;
  const lost = goalsFor < goalsAgainst;
  const moraleDelta = won ? 5 : drawn ? 1 : -4;
  const cleanSheet = goalsAgainst === 0;

  const goalCounts = new Map<string, number>();
  const assistCounts = new Map<string, number>();
  const yellowCounts = new Map<string, number>();
  const redIds = new Set<string>();
  const injuryMap = new Map<string, InjurySeverity>();

  for (const ev of events) {
    if (ev.type === 'goal' && ev.playerId) {
      goalCounts.set(ev.playerId, (goalCounts.get(ev.playerId) ?? 0) + 1);
      if (ev.assistPlayerId) {
        assistCounts.set(ev.assistPlayerId, (assistCounts.get(ev.assistPlayerId) ?? 0) + 1);
      }
    } else if (ev.type === 'yellow' && ev.playerId) {
      yellowCounts.set(ev.playerId, (yellowCounts.get(ev.playerId) ?? 0) + 1);
    } else if (ev.type === 'red' && ev.playerId) {
      redIds.add(ev.playerId);
    } else if (ev.type === 'injury' && ev.playerId) {
      const sev = ev.severity ?? 'minor';
      const prev = injuryMap.get(ev.playerId);
      if (
        !prev ||
        sev === 'serious' ||
        (sev === 'moderate' && prev === 'minor')
      ) {
        injuryMap.set(ev.playerId, sev);
      }
    }
  }

  const updatedPlayers = club.players.map((p) => {
    const played = lineupIds.includes(p.id);
    const prevSuspended = p.suspendedMatches;
    const prevInjured = p.injuredMatches ?? 0;
    const recRate = (p.recovery ?? Math.round(70 + (p.attributes.phy - 70) * 0.4)) / 100;

    // 5-dimension condition update: stamina, fitness, fatigue, matchSharpness, recovery
    const matchStamina = staminaOverrides?.[p.id] ?? (played ? Math.max(45, p.stamina - 22) : p.stamina);
    const fatigueLoad = played
      ? Math.round(Math.max(6, (100 - matchStamina) * 0.42 * (1.16 - recRate * 0.24)))
      : 0;
    const prevFatigue = p.fatigue ?? Math.max(0, 100 - p.stamina);
    const nextFatigue = played
      ? Math.min(92, Math.max(6, Math.round(prevFatigue * 0.55 + fatigueLoad - recRate * 6)))
      : Math.max(0, Math.round(prevFatigue - (14 + recRate * 8)));
    const prevFitness = p.fitness ?? Math.min(100, p.stamina + 4);
    const nextFitness = played
      ? Math.max(50, Math.min(100, Math.round(prevFitness - fatigueLoad * 0.14 + 4)))
      : Math.min(100, Math.round(prevFitness + 6));
    const prevSharpness = p.matchSharpness ?? 78;
    const nextSharpness = played
      ? Math.min(100, prevSharpness + 4)
      : Math.max(45, prevSharpness - 2);
    const nextMissed = played ? 0 : (p.matchesMissedInRow ?? 0) + 1;

    const recoveredStamina = Math.min(
      100,
      Math.round(matchStamina + (played ? 12 + recRate * 4 : 18 + recRate * 6))
    );

    const newYellows = p.yellowCards + (yellowCounts.get(p.id) ?? 0);
    let suspendedMatches = Math.max(0, prevSuspended - 1);
    let carriedYellows = newYellows;
    if (redIds.has(p.id)) {
      suspendedMatches = 1;
    } else if (newYellows >= 3) {
      suspendedMatches = 1;
      carriedYellows = 0;
    }

    let injuredMatches = Math.max(0, prevInjured - 1);
    let injuryType = injuredMatches > 0 ? p.injuryType : undefined;
    const newInjury = injuryMap.get(p.id);
    if (newInjury === 'serious') {
      injuredMatches = 2;
      injuryType = 'Cedera Otot Paha';
    } else if (newInjury === 'moderate') {
      injuredMatches = Math.max(injuredMatches, 1);
      injuryType = 'Gangguan Engkel';
    }

    const matchRating = ratingOverrides?.[p.id] ?? (played ? (won ? 7.2 : drawn ? 6.6 : 6.1) : 0);
    const formHistory = played ? [...p.formHistory, Number(matchRating.toFixed(1))].slice(-5) : p.formHistory;

    let rawDelta = played ? moraleDelta : Math.round(moraleDelta * 0.4);
    if (!played && nextMissed >= 2 && p.ovr >= 75 && injuredMatches === 0 && suspendedMatches === 0) {
      rawDelta -= 2; // Playing time frustration
    }
    if (p.contractYears <= 1) {
      rawDelta -= 1; // Contract uncertainty
    }
    if (newInjury) {
      rawDelta -= 3;
    }
    if (typeof rankDelta === 'number') {
      if (rankDelta >= 2) rawDelta += 1;
      else if (rankDelta <= -3) rawDelta -= 1;
    }
    const nextMorale = Math.max(30, Math.min(100, p.morale + rawDelta));

    const updatedBase: Player = {
      ...p,
      stamina: recoveredStamina,
      fitness: nextFitness,
      fatigue: nextFatigue,
      matchSharpness: nextSharpness,
      matchesMissedInRow: nextMissed,
      morale: nextMorale,
      lastMoraleDelta: nextMorale - p.morale,
      lastMoraleSource: 'match' as const,
      appearances: p.appearances + (played ? 1 : 0),
      goals: p.goals + (goalCounts.get(p.id) ?? 0),
      assists: p.assists + (assistCounts.get(p.id) ?? 0),
      cleanSheets: p.cleanSheets + (played && cleanSheet && p.position === 'GK' ? 1 : 0),
      yellowCards: carriedYellows,
      suspendedMatches,
      injuredMatches,
      injuryType,
      formHistory,
    };

    return applyWeeklyPlayerDevelopment(updatedBase, played, matchRating, prepFocus);
  });

  const prevSet = new Set((club.lastLineupIds && club.lastLineupIds.length === 11 ? club.lastLineupIds : club.lineupIds));
  const keptStarters = lineupIds.filter((id) => prevSet.has(id)).length;
  const matchContinuity = Math.round((keptStarters / 11) * 100);
  const lineupStability = Math.max(
    45,
    Math.min(99, Math.round((club.lineupStability ?? 84) * 0.45 + matchContinuity * 0.55))
  );

  const evolvedClubBase: Club = {
    ...club,
    players: updatedPlayers,
    lastLineupIds: [...lineupIds],
    lineupStability,
  };
  const nextRelationships = evolveSquadRelationships(evolvedClubBase, lineupIds, won, lost);

  return {
    ...evolvedClubBase,
    relationships: nextRelationships,
  };
}

export function completeMatchweek(
  state: CareerState,
  userLiveMatch: LiveMatchState,
  rng: () => number = Math.random
): CareerState {
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  const updatedFixtures = state.fixtures.map((fx) => {
    if (fx.week !== state.currentWeek) return fx;
    if (fx.id === userLiveMatch.fixtureId) {
      return {
        ...fx,
        played: true,
        homeGoals: userLiveMatch.homeGoals,
        awayGoals: userLiveMatch.awayGoals,
        events: userLiveMatch.events,
      };
    }
    const home = clubMap.get(fx.homeClubId);
    const away = clubMap.get(fx.awayClubId);
    if (!home || !away) return fx;
    return simulateQuickMatch(fx, home, away, rng);
  });

  // Update clubs with match stats & weekly gate receipts
  const weekFixtures = updatedFixtures.filter((fx) => fx.week === state.currentWeek);
  const standingsNow = computeStandings(state.clubs, updatedFixtures);
  const rankMap = new Map(standingsNow.map((row, idx) => [row.clubId, idx + 1]));
  const activeUserPrep =
    state.matchPreparationWeek === state.currentWeek ? state.matchPreparation : null;

  const updatedClubs = state.clubs.map((club) => {
    const fx = weekFixtures.find((f) => f.homeClubId === club.id || f.awayClubId === club.id);
    if (!fx) return club;

    const isHome = fx.homeClubId === club.id;
    const isUserMatch = fx.id === userLiveMatch.fixtureId;
    const goalsFor = isHome ? fx.homeGoals : fx.awayGoals;
    const goalsAgainst = isHome ? fx.awayGoals : fx.homeGoals;

    const lineupIds = isUserMatch
      ? isHome
        ? userLiveMatch.homeLineupIds
        : userLiveMatch.awayLineupIds
      : club.lineupIds;

    const currentRank = rankMap.get(club.id) ?? club.targetRank;
    const rankDelta = club.targetRank - currentRank;

    const nextClub = applyMatchResultsToClub(
      club,
      goalsFor,
      goalsAgainst,
      lineupIds,
      fx.events,
      isUserMatch ? userLiveMatch.playerStamina : undefined,
      isUserMatch ? userLiveMatch.playerRatings : undefined,
      club.id === state.userClubId ? activeUserPrep : null,
      rankDelta
    );

    // Matchday gate receipts, broadcast share & weekly wage bill
    const totalWages = nextClub.players.reduce((sum, p) => sum + p.wage, 0);
    const matchIncome = isHome
      ? 900_000 + nextClub.reputation * 18_000
      : 480_000 + nextClub.reputation * 10_000;
    const winBonus = goalsFor > goalsAgainst ? 450_000 : goalsFor === goalsAgainst ? 180_000 : 0;
    const netCash = matchIncome + winBonus - totalWages;

    // Ensure AI clubs automatically keep best fit lineup if someone got suspended
    const refreshedLineup =
      club.id === state.userClubId
        ? nextClub.lineupIds
        : pickBestLineup(nextClub.players, nextClub.tactics.formation);

    const { captainId, setPieces } = resolveClubLeadershipAndSetPieces(nextClub, refreshedLineup);

    return {
      ...nextClub,
      budget: Math.max(0, nextClub.budget + netCash),
      lineupIds: refreshedLineup,
      tactics: {
        ...nextClub.tactics,
        captainId,
        setPieces,
      },
    };
  });

  const userFx = weekFixtures.find((f) => f.id === userLiveMatch.fixtureId);
  const userHome = userFx?.homeClubId === state.userClubId;
  const userGoals = userFx ? (userHome ? userFx.homeGoals : userFx.awayGoals) : 0;
  const oppGoals = userFx ? (userHome ? userFx.awayGoals : userFx.homeGoals) : 0;
  const oppClub = updatedClubs.find(
    (c) => c.id === (userHome ? userFx?.awayClubId : userFx?.homeClubId)
  );

  const outcomeWord =
    userGoals > oppGoals ? 'Kemenangan Penting' : userGoals === oppGoals ? 'Hasil Imbang' : 'Evaluasi Laga';

  const newNewsItem = {
    id: `news-w${state.currentWeek}`,
    week: state.currentWeek,
    category: 'Laga' as const,
    headline: `${outcomeWord} vs ${oppClub?.name ?? 'Lawan'} (${userGoals}-${oppGoals})`,
    detail: `Pekan ${state.currentWeek} tuntas. Keuangan klub dan kebugaran pemain telah diperbarui untuk persiapan pekan depan.`,
  };

  const userClubAfter = updatedClubs.find((c) => c.id === state.userClubId);
  const pressConference =
    userClubAfter && oppClub
      ? generatePostMatchPressConference(
          state.currentWeek,
          userClubAfter,
          oppClub,
          userGoals,
          oppGoals
        )
      : null;

  const baseNextState: CareerState = {
    ...state,
    currentWeek: state.currentWeek + 1,
    clubs: updatedClubs,
    fixtures: updatedFixtures,
    news: [newNewsItem, ...state.news].slice(0, 12),
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    weeklyTrainingFocus: null,
    matchPreparation: null,
    matchPreparationWeek: undefined,
    activeMatch: null,
    pendingPressConference: pressConference,
  };

  if (baseNextState.currentWeek > baseNextState.totalWeeks) {
    return baseNextState;
  }

  const incomingNotifs = generateWeeklyTransferActivity(baseNextState, rng);
  return {
    ...baseNextState,
    transferNotifications: [...incomingNotifs, ...(state.transferNotifications ?? [])].slice(0, 14),
  };
}

export function generateWeeklyTransferActivity(
  state: CareerState,
  rng: () => number = Math.random
): TransferNotification[] {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub || userClub.players.length === 0) return [];

  const otherClubs = state.clubs.filter((c) => c.id !== state.userClubId);
  if (otherClubs.length === 0) return [];

  // Prevent transfer popup/notification spam after every matchweek
  if (state.currentWeek > 1) {
    const hadPreviousWeekActivity = (state.transferNotifications ?? []).some(
      (n) => n.week === state.currentWeek - 1
    );
    if (hadPreviousWeekActivity) return [];
    if (rng() > 0.38) return [];
  }

  // Prefer players not currently having a pending offer
  const pendingPlayerIds = new Set(
    (state.transferNotifications ?? [])
      .filter((n) => n.status === 'pending')
      .map((n) => n.playerId)
  );
  const candidates = userClub.players.filter((p) => !pendingPlayerIds.has(p.id));
  const pool = candidates.length > 0 ? candidates : userClub.players;

  const sortedByInterest = [...pool].sort(
    (a, b) => b.ovr + b.goals * 2 - (a.ovr + a.goals * 2)
  );
  const topSlice = sortedByInterest.slice(0, Math.min(8, sortedByInterest.length));
  const targetPlayer = topSlice[Math.floor(rng() * topSlice.length)] ?? pool[0];
  const suitor = otherClubs[Math.floor(rng() * otherClubs.length)];

  const isOffer = userClub.players.length > 14 && (state.currentWeek === 1 || rng() < 0.65);

  if (isOffer) {
    const multiplier = 0.96 + rng() * 0.24;
    const offerAmount = Math.max(
      400_000,
      Math.round((targetPlayer.value * multiplier) / 50_000) * 50_000
    );

    return [
      {
        id: `tn-offer-w${state.currentWeek}-${targetPlayer.id}`,
        week: state.currentWeek,
        type: 'offer',
        playerId: targetPlayer.id,
        playerName: targetPlayer.name,
        playerPos: targetPlayer.position,
        playerOvr: targetPlayer.ovr,
        interestedClubId: suitor.id,
        interestedClubName: suitor.name,
        offerAmount,
        message: `${suitor.name} mengajukan tawaran resmi sebesar ${formatCurrency(offerAmount)} untuk merekrut ${targetPlayer.name}.`,
        read: false,
        status: 'pending',
      },
    ];
  }

  return [
    {
      id: `tn-rumor-w${state.currentWeek}-${targetPlayer.id}`,
      week: state.currentWeek,
      type: 'rumor',
      playerId: targetPlayer.id,
      playerName: targetPlayer.name,
      playerPos: targetPlayer.position,
      playerOvr: targetPlayer.ovr,
      interestedClubId: suitor.id,
      interestedClubName: suitor.name,
      message: `Rumor Bursa: Pemandu bakat ${suitor.name} terlihat memantau performa ${targetPlayer.name} (${targetPlayer.position}, OVR ${targetPlayer.ovr}).`,
      read: false,
      status: 'info',
    },
  ];
}

export function respondToIncomingOffer(
  state: CareerState,
  notificationId: string,
  decision: 'accept' | 'reject'
): { nextState: CareerState; feedback: string; accepted: boolean } {
  const notif = state.transferNotifications.find((n) => n.id === notificationId);
  if (!notif || notif.type !== 'offer' || notif.status !== 'pending') {
    return {
      nextState: state,
      feedback: 'Tawaran ini sudah tidak aktif.',
      accepted: false,
    };
  }

  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) {
    return { nextState: state, feedback: 'Klub tidak ditemukan.', accepted: false };
  }

  if (decision === 'reject') {
    return {
      accepted: false,
      feedback: `Tawaran ${notif.interestedClubName} untuk ${notif.playerName} ditolak.`,
      nextState: {
        ...state,
        transferNotifications: state.transferNotifications.map((n) =>
          n.id === notificationId ? { ...n, read: true, status: 'rejected' } : n
        ),
      },
    };
  }

  if (userClub.players.length <= 14) {
    return {
      accepted: false,
      feedback: 'Skuad minimal harus memiliki 14 pemain. Tidak dapat melepas pemain saat ini.',
      nextState: state,
    };
  }

  const playerObj = userClub.players.find((p) => p.id === notif.playerId);
  if (!playerObj) {
    return {
      accepted: false,
      feedback: `${notif.playerName} sudah tidak berada di skuad.`,
      nextState: {
        ...state,
        transferNotifications: state.transferNotifications.map((n) =>
          n.id === notificationId ? { ...n, read: true, status: 'rejected' } : n
        ),
      },
    };
  }

  const fee = notif.offerAmount ?? playerObj.value;
  const remainingPlayers = userClub.players.filter((p) => p.id !== playerObj.id);
  const refreshedLineup = userClub.lineupIds.includes(playerObj.id)
    ? pickBestLineup(remainingPlayers, userClub.tactics.formation)
    : userClub.lineupIds;

  const updatedClubs = state.clubs.map((c) => {
    if (c.id === state.userClubId) {
      return {
        ...c,
        budget: c.budget + fee,
        players: remainingPlayers,
        lineupIds: refreshedLineup,
      };
    }
    if (c.id === notif.interestedClubId) {
      return {
        ...c,
        players: [...c.players, { ...playerObj, morale: 85 }],
      };
    }
    return c;
  });

  const newsEntry = {
    id: `news-sold-${notif.id}`,
    week: state.currentWeek,
    category: 'Transfer' as const,
    headline: `Penjualan: ${playerObj.name} ke ${notif.interestedClubName}`,
    detail: `${userClub.name} menerima tawaran ${formatCurrency(fee)} dari ${notif.interestedClubName} untuk melepas ${playerObj.name}.`,
  };

  return {
    accepted: true,
    feedback: `${playerObj.name} resmi dilepas ke ${notif.interestedClubName} (+${formatCurrency(fee)})!`,
    nextState: {
      ...state,
      clubs: updatedClubs,
      transferNotifications: state.transferNotifications.map((n) =>
        n.id === notificationId ? { ...n, read: true, status: 'accepted' } : n
      ),
      news: [newsEntry, ...state.news].slice(0, 12),
    },
  };
}

export const SCOUT_TIERS: Record<
  ScoutTier,
  { label: string; cost: number; count: number; minOvr: number; maxOvr: number; desc: string }
> = {
  regional: {
    label: 'Scouting Standar',
    cost: 500_000,
    count: 2,
    minOvr: 72,
    maxOvr: 79,
    desc: 'Temukan 2 kandidat baru (OVR 72–79) di luar bursa aktif',
  },
  elite: {
    label: 'Scouting Elit',
    cost: 1_200_000,
    count: 3,
    minOvr: 77,
    maxOvr: 85,
    desc: 'Temukan 3 talenta unggulan (OVR 77–85) dengan atribut menonjol',
  },
};

export interface ScoutingResult {
  ok: boolean;
  cost: number;
  discovered: TransferListing[];
  feedback: string;
  nextState: CareerState;
}

export function runScoutingMission(
  state: CareerState,
  request: ScoutRequest,
  rng: () => number = Math.random
): ScoutingResult {
  const tierSpec = SCOUT_TIERS[request.tier];
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  if (!userClub) {
    return {
      ok: false,
      cost: 0,
      discovered: [],
      feedback: 'Klub pengguna tidak ditemukan.',
      nextState: state,
    };
  }

  if (userClub.budget < tierSpec.cost) {
    return {
      ok: false,
      cost: tierSpec.cost,
      discovered: [],
      feedback: `Anggaran tidak mencukupi. Butuh ${formatCurrency(tierSpec.cost)} untuk ${tierSpec.label}.`,
      nextState: state,
    };
  }

  // Ensure scouted players do not duplicate any existing club player, market listing, or prior scout result
  const usedNames = new Set<string>();
  for (const club of state.clubs) {
    for (const p of club.players) {
      usedNames.add(p.name);
    }
  }
  for (const item of state.market) {
    usedNames.add(item.player.name);
  }
  for (const item of state.scoutedListings ?? []) {
    usedNames.add(item.player.name);
  }

  const allPositions: Position[] = ['FWD', 'MID', 'DEF', 'GK'];
  const existingCount = (state.scoutedListings ?? []).length;
  const discovered: TransferListing[] = [];

  for (let i = 0; i < tierSpec.count; i++) {
    const pos =
      request.position === 'ANY'
        ? allPositions[(existingCount + i) % allPositions.length]
        : request.position;
    const targetOvr =
      tierSpec.minOvr + Math.round(rng() * (tierSpec.maxOvr - tierSpec.minOvr));
    const uniqueSuffix = `${state.currentWeek}-${existingCount + i + 1}-${Math.floor(rng() * 9000 + 1000)}`;

    const listing = createScoutedListing({
      id: uniqueSuffix,
      position: pos,
      targetOvr,
      attributeFocus: request.attributeFocus,
      usedNames,
      rng,
    });
    discovered.push(listing);
  }

  const posLabel = request.position === 'ANY' ? 'Semua Posisi' : request.position;
  const attrLabels: Record<ScoutRequest['attributeFocus'], string> = {
    ANY: 'Seimbang',
    pac: 'Kecepatan (PAC)',
    sho: 'Tembakan (SHO)',
    pas: 'Umpan (PAS)',
    dri: 'Dribel (DRI)',
    def: 'Bertahan (DEF)',
    phy: 'Fisik (PHY)',
  };

  const nextClubs = state.clubs.map((c) =>
    c.id === state.userClubId ? { ...c, budget: c.budget - tierSpec.cost } : c
  );

  const newsEntry = {
    id: `news-scout-${Date.now()}-${existingCount}`,
    week: state.currentWeek,
    category: 'Transfer' as const,
    headline: `Laporan Scout: ${discovered.length} Kandidat ${posLabel}`,
    detail: `${userClub.name} menginvestasikan ${formatCurrency(tierSpec.cost)} untuk mencari pemain ${posLabel} dengan fokus ${attrLabels[request.attributeFocus]} di luar bursa transfer aktif.`,
  };

  return {
    ok: true,
    cost: tierSpec.cost,
    discovered,
    feedback: `${discovered.length} pemain baru (${posLabel}) ditemukan dengan biaya ${formatCurrency(tierSpec.cost)}!`,
    nextState: {
      ...state,
      clubs: nextClubs,
      scoutedListings: [...discovered, ...(state.scoutedListings ?? [])].slice(0, 8),
      news: [newsEntry, ...state.news].slice(0, 12),
    },
  };
}

export interface OpponentKeyPlayer {
  player: Player;
  roleTag: string;
  avgRating: number | null;
  statSummary: string;
}

export interface OpponentAnalysis {
  opponentClub: Club;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  goalsPerMatch: number;
  concededPerMatch: number;
  tactics: {
    formation: Club['tactics']['formation'];
    mentalityLabel: string;
    pressingLabel: string;
    passingLabel: string;
    approachLabel: string;
    overall: number;
    attack: number;
    midfield: number;
    defense: number;
  };
  tacticalSummary: string;
  counterAdvice: string;
  keyPlayers: OpponentKeyPlayer[];
  suspendedPlayers: Player[];
  injuredPlayers: Player[];
}

function computeAvgRating(player: Player): number | null {
  if (!player.formHistory || player.formHistory.length === 0) return null;
  const total = player.formHistory.reduce((acc, r) => acc + r, 0);
  return Number((total / player.formHistory.length).toFixed(1));
}

export function buildOpponentAnalysis(
  opponent: Club,
  standings: LeagueStandingRow[]
): OpponentAnalysis {
  const rankIdx = standings.findIndex((r) => r.clubId === opponent.id);
  const standing = rankIdx >= 0 ? standings[rankIdx] : undefined;
  const rank = rankIdx >= 0 ? rankIdx + 1 : 1;

  const played = standing?.played ?? 0;
  const won = standing?.won ?? 0;
  const drawn = standing?.drawn ?? 0;
  const lost = standing?.lost ?? 0;
  const goalsFor = standing?.gf ?? 0;
  const goalsAgainst = standing?.ga ?? 0;
  const goalDifference = standing?.gd ?? 0;
  const points = standing?.points ?? 0;
  const form = standing?.form ?? [];

  const goalsPerMatch = played > 0 ? Number((goalsFor / played).toFixed(2)) : 0;
  const concededPerMatch = played > 0 ? Number((goalsAgainst / played).toFixed(2)) : 0;

  const strength = calculateTeamStrength(opponent);
  const mentalityLabel =
    opponent.tactics.mentality === 'attacking'
      ? 'Menyerang'
      : opponent.tactics.mentality === 'defensive'
      ? 'Bertahan'
      : 'Seimbang';
  const pressingLabel =
    opponent.tactics.pressing === 'high'
      ? 'Tinggi'
      : opponent.tactics.pressing === 'low'
      ? 'Rendah'
      : 'Sedang';
  const passingLabel =
    opponent.tactics.passing === 'short'
      ? 'Umpan Pendek'
      : opponent.tactics.passing === 'direct'
      ? 'Umpan Langsung'
      : 'Campuran';
  const approachLabel = getTacticalApproachLabel(opponent.tactics.approach);

  let tacticalSummary: string;
  if (played === 0) {
    tacticalSummary = `Menjelang laga pembuka musim, ${opponent.name} menyiapkan formasi ${opponent.tactics.formation} dengan pendekatan ${approachLabel.toLowerCase()} (${mentalityLabel.toLowerCase()}, ${passingLabel.toLowerCase()}).`;
  } else if (goalsPerMatch >= 1.75) {
    tacticalSummary = `Produktivitas tinggi musim ini (${goalsPerMatch.toFixed(1)} gol/laga dari ${played} laga) dengan formasi ${opponent.tactics.formation} bermentalitas ${mentalityLabel.toLowerCase()} dan pressing ${pressingLabel.toLowerCase()}.`;
  } else if (concededPerMatch <= 0.9) {
    tacticalSummary = `Pertahanan sangat disiplin (hanya kebobolan ${concededPerMatch.toFixed(1)} gol/laga dalam ${played} laga) melalui struktur ${opponent.tactics.formation} dan pressing ${pressingLabel.toLowerCase()}.`;
  } else if (concededPerMatch >= 1.55) {
    tacticalSummary = `Lini belakang ${opponent.name} cukup rapuh musim ini (${concededPerMatch.toFixed(1)} kebobolan/laga dari ${played} laga) meski mengandalkan skema ${opponent.tactics.formation}.`;
  } else {
    tacticalSummary = `Bermain konsisten dengan ${opponent.tactics.formation} (${approachLabel.toLowerCase()}, ${passingLabel.toLowerCase()}), mencatat rata-rata ${goalsPerMatch.toFixed(1)} gol dan ${concededPerMatch.toFixed(1)} kebobolan per laga.`;
  }

  let counterAdvice: string;
  if (opponent.tactics.pressing === 'high') {
    counterAdvice =
      'Manfaatkan umpan langsung (Direct) atau Serangan Balik untuk menembus pressing tinggi lawan serta lakukan substitusi segar di babak kedua.';
  } else if (opponent.tactics.formation === '3-5-2') {
    counterAdvice =
      'Gunakan Eksploitasi Sayap (4-3-3 atau 4-2-3-1) untuk menyerang ruang kosong di belakang bek sayap lawan.';
  } else if (opponent.tactics.mentality === 'defensive' || (played > 0 && concededPerMatch <= 0.95)) {
    counterAdvice =
      'Terapkan mentalitas Menyerang dengan Penguasaan Bola & umpan pendek untuk membongkar blok pertahanan rapat lawan.';
  } else if (played > 0 && goalsPerMatch >= 1.8 && strength.attack > strength.defense) {
    counterAdvice =
      'Jaga keseimbangan lini belakang dengan Serangan Balik cepat ke area yang ditinggalkan bek lawan.';
  } else {
    counterAdvice =
      'Kuasai lini tengah dengan tempo seimbang dan arahkan bola kepada penyerang paling tajam Anda.';
  }

  const available = opponent.players.filter(
    (p) => p.suspendedMatches === 0 && (p.injuredMatches ?? 0) === 0
  );
  const pool = available.length >= 3 ? available : opponent.players;
  const pickedIds = new Set<string>();

  const scorerCandidate = [...pool].sort(
    (a, b) =>
      b.goals - a.goals ||
      b.goals + b.assists - (a.goals + a.assists) ||
      (b.position === 'FWD' ? 1 : 0) - (a.position === 'FWD' ? 1 : 0) ||
      b.attributes.sho - a.attributes.sho ||
      b.ovr - a.ovr
  )[0];
  if (scorerCandidate) pickedIds.add(scorerCandidate.id);

  const creatorCandidate = [...pool]
    .filter((p) => !pickedIds.has(p.id))
    .sort(
      (a, b) =>
        b.assists - a.assists ||
        (computeAvgRating(b) ?? 0) - (computeAvgRating(a) ?? 0) ||
        (b.position === 'MID' ? 1 : 0) - (a.position === 'MID' ? 1 : 0) ||
        b.attributes.pas - a.attributes.pas ||
        b.ovr - a.ovr
    )[0];
  if (creatorCandidate) pickedIds.add(creatorCandidate.id);

  const defensePool = pool.filter(
    (p) => !pickedIds.has(p.id) && (p.position === 'GK' || p.position === 'DEF')
  );
  const anchorPool = defensePool.length > 0 ? defensePool : pool.filter((p) => !pickedIds.has(p.id));
  const anchorCandidate = [...anchorPool].sort(
    (a, b) =>
      b.cleanSheets - a.cleanSheets ||
      (computeAvgRating(b) ?? 0) - (computeAvgRating(a) ?? 0) ||
      b.attributes.def - a.attributes.def ||
      b.ovr - a.ovr
  )[0];

  const keyPlayers: OpponentKeyPlayer[] = [];
  if (scorerCandidate) {
    const avg = computeAvgRating(scorerCandidate);
    keyPlayers.push({
      player: scorerCandidate,
      roleTag: 'Mesin Gol',
      avgRating: avg,
      statSummary:
        scorerCandidate.appearances > 0
          ? `${scorerCandidate.goals} Gol · ${scorerCandidate.assists} Umpan · ${scorerCandidate.appearances} Main`
          : `SHO ${scorerCandidate.attributes.sho} · PAC ${scorerCandidate.attributes.pac}`,
    });
  }
  if (creatorCandidate) {
    const avg = computeAvgRating(creatorCandidate);
    keyPlayers.push({
      player: creatorCandidate,
      roleTag: 'Kreator Serangan',
      avgRating: avg,
      statSummary:
        creatorCandidate.appearances > 0
          ? `${creatorCandidate.assists} Umpan · ${creatorCandidate.goals} Gol · ${creatorCandidate.appearances} Main`
          : `PAS ${creatorCandidate.attributes.pas} · DRI ${creatorCandidate.attributes.dri}`,
    });
  }
  if (anchorCandidate) {
    const avg = computeAvgRating(anchorCandidate);
    keyPlayers.push({
      player: anchorCandidate,
      roleTag: anchorCandidate.position === 'GK' ? 'Penjaga Gawang' : 'Tembok Belakang',
      avgRating: avg,
      statSummary:
        anchorCandidate.appearances > 0
          ? anchorCandidate.position === 'GK'
            ? `${anchorCandidate.cleanSheets} Nirbobol · ${anchorCandidate.appearances} Main`
            : `${anchorCandidate.cleanSheets} Nirbobol · ${anchorCandidate.appearances} Main`
          : `DEF ${anchorCandidate.attributes.def} · PHY ${anchorCandidate.attributes.phy}`,
    });
  }

  return {
    opponentClub: opponent,
    rank,
    played,
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    goalDifference,
    points,
    form,
    goalsPerMatch,
    concededPerMatch,
    tactics: {
      formation: opponent.tactics.formation,
      mentalityLabel,
      pressingLabel,
      passingLabel,
      approachLabel,
      overall: strength.overall,
      attack: strength.attack,
      midfield: strength.midfield,
      defense: strength.defense,
    },
    tacticalSummary,
    counterAdvice,
    keyPlayers,
    suspendedPlayers: opponent.players.filter((p) => p.suspendedMatches > 0),
    injuredPlayers: opponent.players.filter((p) => (p.injuredMatches ?? 0) > 0),
  };
}

export function generatePostMatchPressConference(
  week: number,
  userClub: Club,
  opponentClub: Club,
  userGoals: number,
  oppGoals: number
): PressConferenceState {
  const outcome: 'win' | 'draw' | 'loss' =
    userGoals > oppGoals ? 'win' : userGoals === oppGoals ? 'draw' : 'loss';
  const scoreline = `${userGoals} - ${oppGoals}`;

  if (outcome === 'win') {
    return {
      id: `pc-w${week}-${opponentClub.id}`,
      week,
      opponentName: opponentClub.name,
      scoreline,
      outcome,
      question: `Kemenangan ${scoreline} atas ${opponentClub.name} membuat suporter ${userClub.name} bersorak. Bagaimana tanggapan Anda terhadap penampilan skuad hari ini?`,
      options: [
        {
          id: 'win-praise',
          tone: 'inspirational',
          label: 'Puji Kerja Keras Skuad',
          replyText:
            'Seluruh pemain tampil luar biasa dan layak merayakan hasil ini bersama para pendukung.',
          moraleDelta: 6,
          feedbackHeadline: 'Moral skuad melonjak (+6%)',
        },
        {
          id: 'win-focus',
          tone: 'calm',
          label: 'Tetap Rendah Hati & Fokus',
          replyText:
            'Tiga poin penting, namun perjalanan masih panjang dan kami harus menjaga konsistensi.',
          moraleDelta: 3,
          feedbackHeadline: 'Moral tim terjaga positif (+3%)',
        },
        {
          id: 'win-critique',
          tone: 'critical',
          label: 'Kritik Celah Pertahanan',
          replyText:
            'Kami menang, tetapi masih ada beberapa detail pertahanan yang harus dibenahi pekan ini.',
          moraleDelta: -2,
          feedbackHeadline: 'Pemain merasa tertekan (-2%)',
        },
      ],
    };
  }

  if (outcome === 'draw') {
    return {
      id: `pc-w${week}-${opponentClub.id}`,
      week,
      opponentName: opponentClub.name,
      scoreline,
      outcome,
      question: `Hasil imbang ${scoreline} melawan ${opponentClub.name} meninggalkan catatan penting. Apa pesan Anda untuk para pemain di ruang ganti?`,
      options: [
        {
          id: 'draw-back',
          tone: 'inspirational',
          label: 'Apresiasi Daya Juang Tim',
          replyText:
            'Saya bangga dengan semangat juang tim hingga peluit akhir; kemenangan akan segera datang.',
          moraleDelta: 4,
          feedbackHeadline: 'Kepercayaan diri skuad meningkat (+4%)',
        },
        {
          id: 'draw-analyze',
          tone: 'calm',
          label: 'Evaluasi Taktik Secara Tenang',
          replyText:
            'Satu poin yang patut dihargai. Kami akan memoles penyelesaian akhir sebelum laga berikutnya.',
          moraleDelta: 2,
          feedbackHeadline: 'Suasana ruang ganti kondusif (+2%)',
        },
        {
          id: 'draw-demand',
          tone: 'critical',
          label: 'Tuntut Standar Lebih Tinggi',
          replyText:
            'Kami seharusnya mengamankan kemenangan penuh di laga seperti ini—penampilan tadi belum cukup.',
          moraleDelta: -3,
          feedbackHeadline: 'Ketegangan di ruang ganti (-3%)',
        },
      ],
    };
  }

  return {
    id: `pc-w${week}-${opponentClub.id}`,
    week,
    opponentName: opponentClub.name,
    scoreline,
    outcome,
    question: `Kekalahan ${scoreline} dari ${opponentClub.name} memicu banyak pertanyaan dari media. Bagaimana Anda merespons hasil ini?`,
    options: [
      {
        id: 'loss-shield',
        tone: 'inspirational',
        label: 'Lindungi Pemain & Ambil Tanggung Jawab',
        replyText:
          'Kekalahan ini tanggung jawab saya sebagai pelatih. Saya yakin penuh dengan kualitas skuad ini.',
        moraleDelta: 5,
        feedbackHeadline: 'Skuad solid mendukung pelatih (+5%)',
      },
      {
        id: 'loss-rally',
        tone: 'calm',
        label: 'Ajak Tim Segera Bangkit',
        replyText:
          'Hasil yang mengecewakan, tapi kami tetap bersatu dan siap membalasnya di pekan depan.',
        moraleDelta: 2,
        feedbackHeadline: 'Moral tim mulai pulih (+2%)',
      },
      {
        id: 'loss-blast',
        tone: 'critical',
        label: 'Tegur Keras Performa Skuad',
        replyText:
          'Penampilan hari ini jauh di bawah standar klub. Beberapa pemain harus berbenah keras.',
        moraleDelta: -5,
        feedbackHeadline: 'Moral ruang ganti merosot (-5%)',
      },
    ],
  };
}

export interface PressConferenceResult {
  ok: boolean;
  nextState: CareerState;
  feedback: string;
  moraleDelta: number;
  newAvgMorale: number;
}

export function answerPressConference(
  state: CareerState,
  optionId: string
): PressConferenceResult {
  const pc = state.pendingPressConference;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  if (!pc || pc.answeredOptionId || !userClub) {
    const currentAvg = userClub
      ? Math.round(
          userClub.players.reduce((sum, p) => sum + p.morale, 0) /
            Math.max(1, userClub.players.length)
        )
      : 75;
    return {
      ok: false,
      nextState: state,
      feedback: 'Konferensi pers sudah selesai.',
      moraleDelta: 0,
      newAvgMorale: currentAvg,
    };
  }

  const chosen = pc.options.find((opt) => opt.id === optionId);
  if (!chosen) {
    const currentAvg = Math.round(
      userClub.players.reduce((sum, p) => sum + p.morale, 0) /
        Math.max(1, userClub.players.length)
    );
    return {
      ok: false,
      nextState: state,
      feedback: 'Pilihan jawaban tidak ditemukan.',
      moraleDelta: 0,
      newAvgMorale: currentAvg,
    };
  }

  const updatedPlayers = userClub.players.map((p) => {
    const nextMorale = Math.max(25, Math.min(99, p.morale + chosen.moraleDelta));
    return {
      ...p,
      morale: nextMorale,
      lastMoraleDelta: nextMorale - p.morale,
      lastMoraleSource: 'press' as const,
    };
  });
  const newAvgMorale = Math.round(
    updatedPlayers.reduce((sum, p) => sum + p.morale, 0) / Math.max(1, updatedPlayers.length)
  );

  const newsEntry = {
    id: `news-pc-${pc.id}`,
    week: state.currentWeek,
    category: 'Skuad' as const,
    headline: `Konferensi Pers: ${chosen.label}`,
    detail: `"${chosen.replyText}" (${chosen.feedbackHeadline})`,
  };

  return {
    ok: true,
    moraleDelta: chosen.moraleDelta,
    newAvgMorale,
    feedback: `${chosen.feedbackHeadline} · Rata-rata moral kini ${newAvgMorale}%.`,
    nextState: {
      ...state,
      clubs: state.clubs.map((c) =>
        c.id === state.userClubId ? { ...c, players: updatedPlayers } : c
      ),
      pendingPressConference: {
        ...pc,
        answeredOptionId: chosen.id,
      },
      news: [newsEntry, ...state.news].slice(0, 12),
    },
  };
}

export interface TrainingScheduleOption {
  focus: TrainingFocusArea;
  title: string;
  targetLabel: string;
  boostLabel: string;
  description: string;
}

export const TRAINING_SCHEDULE_OPTIONS: TrainingScheduleOption[] = [
  {
    focus: 'attack',
    title: 'Serangan (Attack)',
    targetLabel: 'Penyerang (FWD)',
    boostLabel: '+1 SHO · +1 PAC',
    description: 'Latihan penyelesaian akhir dan akselerasi sprint untuk lini depan.',
  },
  {
    focus: 'midfield',
    title: 'Lini Tengah (Midfield)',
    targetLabel: 'Gelandang (MID)',
    boostLabel: '+1 PAS · +1 DRI',
    description: 'Mengasah visi umpan progresif dan kontrol bola di ruang sempit.',
  },
  {
    focus: 'defense',
    title: 'Pertahanan (Defense)',
    targetLabel: 'Bek & Kiper (DEF/GK)',
    boostLabel: '+1 DEF · +1 PHY',
    description: 'Organisasi garis belakang, tekel bersih, dan duel udara.',
  },
  {
    focus: 'stamina',
    title: 'Stamina & Fisik',
    targetLabel: 'Seluruh Skuad',
    boostLabel: '+8% Stamina · +1 PHY',
    description: 'Pemulihan kebugaran intensif serta ketahanan fisik menjelang laga.',
  },
];

export interface TrainingScheduleResult {
  ok: boolean;
  nextState: CareerState;
  affectedCount: number;
  feedback: string;
}

export function applyWeeklyTrainingSchedule(
  state: CareerState,
  focus: TrainingFocusArea
): TrainingScheduleResult {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) {
    return {
      ok: false,
      nextState: state,
      affectedCount: 0,
      feedback: 'Klub tidak ditemukan.',
    };
  }

  if (state.weeklyTrainingWeek === state.currentWeek) {
    return {
      ok: false,
      nextState: state,
      affectedCount: 0,
      feedback: `Jadwal latihan Pekan ${state.currentWeek} sudah diterapkan.`,
    };
  }

  const meta =
    TRAINING_SCHEDULE_OPTIONS.find((opt) => opt.focus === focus) ??
    TRAINING_SCHEDULE_OPTIONS[0];

  let affectedCount = 0;
  const updatedPlayers = userClub.players.map((p) => {
    if (focus === 'attack' && p.position === 'FWD') {
      affectedCount += 1;
      return {
        ...p,
        attributes: {
          ...p.attributes,
          sho: Math.min(96, p.attributes.sho + 1),
          pac: Math.min(96, p.attributes.pac + 1),
        },
      };
    }
    if (focus === 'midfield' && p.position === 'MID') {
      affectedCount += 1;
      return {
        ...p,
        attributes: {
          ...p.attributes,
          pas: Math.min(96, p.attributes.pas + 1),
          dri: Math.min(96, p.attributes.dri + 1),
        },
      };
    }
    if (focus === 'defense' && (p.position === 'DEF' || p.position === 'GK')) {
      affectedCount += 1;
      return {
        ...p,
        attributes: {
          ...p.attributes,
          def: Math.min(96, p.attributes.def + 1),
          phy: Math.min(96, p.attributes.phy + 1),
        },
      };
    }
    if (focus === 'stamina') {
      affectedCount += 1;
      return {
        ...p,
        stamina: Math.min(100, p.stamina + 8),
        fatigue: Math.max(0, (p.fatigue ?? 15) - 6),
        fitness: Math.min(100, (p.fitness ?? 88) + 4),
        attributes: {
          ...p.attributes,
          phy: Math.min(96, p.attributes.phy + 1),
        },
      };
    }
    return p;
  });

  const newsItem = {
    id: `news-trsched-w${state.currentWeek}`,
    week: state.currentWeek,
    category: 'Skuad' as const,
    headline: `Jadwal Latihan: ${meta.title}`,
    detail: `${affectedCount} pemain (${meta.targetLabel}) menjalani sesi khusus Pekan ${state.currentWeek} dan meraih ${meta.boostLabel}.`,
  };

  return {
    ok: true,
    affectedCount,
    feedback: `Jadwal latihan ${meta.title} diterapkan (${affectedCount} pemain: ${meta.boostLabel}).`,
    nextState: {
      ...state,
      weeklyTrainingFocus: focus,
      weeklyTrainingWeek: state.currentWeek,
      clubs: state.clubs.map((c) =>
        c.id === state.userClubId ? { ...c, players: updatedPlayers } : c
      ),
      news: [newsItem, ...state.news].slice(0, 12),
    },
  };
}

export interface MatchPreparationResult {
  ok: boolean;
  nextState: CareerState;
  feedback: string;
}

export function applyMatchPreparation(
  state: CareerState,
  focus: MatchPreparationFocus
): MatchPreparationResult {
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) {
    return {
      ok: false,
      nextState: state,
      feedback: 'Klub tidak ditemukan.',
    };
  }

  if (state.matchPreparationWeek === state.currentWeek) {
    return {
      ok: false,
      nextState: state,
      feedback: `Persiapan laga Pekan ${state.currentWeek} sudah dikunci (${MATCH_PREPARATION_OPTIONS.find((o) => o.id === state.matchPreparation)?.label ?? 'Aktif'}).`,
    };
  }

  const meta =
    MATCH_PREPARATION_OPTIONS.find((opt) => opt.id === focus) ?? MATCH_PREPARATION_OPTIONS[0];

  const updatedPlayers =
    focus === 'fitness'
      ? userClub.players.map((p) => ({
          ...p,
          stamina: Math.min(100, p.stamina + 6),
          fatigue: Math.max(0, (p.fatigue ?? 15) - 8),
          fitness: Math.min(100, (p.fitness ?? 88) + 5),
        }))
      : userClub.players;

  const newsItem = {
    id: `news-prep-w${state.currentWeek}`,
    week: state.currentWeek,
    category: 'Skuad' as const,
    headline: `Persiapan Laga: ${meta.label}`,
    detail: `Fokus taktik khusus untuk laga Pekan ${state.currentWeek}: ${meta.effectSummary}.`,
  };

  return {
    ok: true,
    feedback: `Persiapan laga ${meta.label} aktif (${meta.effectSummary}).`,
    nextState: {
      ...state,
      matchPreparation: focus,
      matchPreparationWeek: state.currentWeek,
      clubs: state.clubs.map((c) =>
        c.id === state.userClubId ? { ...c, players: updatedPlayers } : c
      ),
      news: [newsItem, ...state.news].slice(0, 12),
    },
  };
}




