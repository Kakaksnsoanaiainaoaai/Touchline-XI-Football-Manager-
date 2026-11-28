import { calculateTeamStrength, getPlayerMatchCondition } from './tactics';
import type { Club, Fixture, LeagueStandingRow, Player, Position } from './types';

export interface ClubFinanceSummary {
  balance: number;
  transferBudget: number;
  weeklyWage: number;
  weeklyMatchdayIncome: number;
  weeklyBroadcastIncome: number;
  weeklyTotalIncome: number;
  netWeeklyCashflow: number;
  topEarners: Array<{ id: string; name: string; position: Position; wage: number; ovr: number }>;
  expiringContracts: Array<{ id: string; name: string; position: Position; contractYears: number; wage: number }>;
}

export function computeClubFinanceSummary(
  club: Club,
  standingsRank: number,
  isHomeNext: boolean
): ClubFinanceSummary {
  const weeklyWage = club.players.reduce((sum, p) => sum + (p.wage ?? 0), 0);
  const rankFactor = Math.max(0.75, 1.25 - Math.max(0, standingsRank - 1) * 0.025);
  const repFactor = club.reputation / 75;
  const weeklyBroadcastIncome = Math.round(950_000 * repFactor * rankFactor);
  const weeklyMatchdayIncome = isHomeNext
    ? Math.round(620_000 * repFactor)
    : Math.round(180_000 * repFactor);
  const weeklyTotalIncome = weeklyBroadcastIncome + weeklyMatchdayIncome;
  const netWeeklyCashflow = weeklyTotalIncome - weeklyWage;

  const topEarners = [...club.players]
    .sort((a, b) => b.wage - a.wage || b.ovr - a.ovr)
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      wage: p.wage,
      ovr: p.ovr,
    }));

  const expiringContracts = club.players
    .filter((p) => p.contractYears <= 1)
    .sort((a, b) => b.ovr - a.ovr)
    .map((p) => ({
      id: p.id,
      name: p.name,
      position: p.position,
      contractYears: p.contractYears,
      wage: p.wage,
    }));

  return {
    balance: club.budget,
    transferBudget: club.budget,
    weeklyWage,
    weeklyMatchdayIncome,
    weeklyBroadcastIncome,
    weeklyTotalIncome,
    netWeeklyCashflow,
    topEarners,
    expiringContracts,
  };
}

export interface ClubStatisticsSummary {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsScored: number;
  goalsConceded: number;
  goalDifference: number;
  assists: number;
  cleanSheets: number;
  avgPossession: number;
  winRate: number;
  points: number;
  rank: number;
  topScorer: Player | null;
  topAssister: Player | null;
  topKeeper: Player | null;
}

export function computeClubStatisticsSummary(
  club: Club,
  fixtures: Fixture[],
  standings: LeagueStandingRow[]
): ClubStatisticsSummary {
  const rankIdx = standings.findIndex((r) => r.clubId === club.id);
  const row = rankIdx >= 0 ? standings[rankIdx] : undefined;

  const teamStrength = calculateTeamStrength(club);
  const playedUserFixtures = fixtures.filter(
    (fx) => fx.played && (fx.homeClubId === club.id || fx.awayClubId === club.id)
  );

  // Clean sheets across fixtures played by the club
  let fixtureCleanSheets = 0;
  for (const fx of playedUserFixtures) {
    const conceded = fx.homeClubId === club.id ? fx.awayGoals : fx.homeGoals;
    if (conceded === 0) fixtureCleanSheets += 1;
  }

  const totalPlayerGoals = club.players.reduce((s, p) => s + p.goals, 0);
  const totalAssists = club.players.reduce((s, p) => s + p.assists, 0);
  const keeperCleanSheets = club.players
    .filter((p) => p.position === 'GK')
    .reduce((s, p) => s + p.cleanSheets, 0);

  const goalsScored = row?.gf ?? totalPlayerGoals;
  const goalsConceded = row?.ga ?? 0;
  const cleanSheets = playedUserFixtures.length > 0 ? fixtureCleanSheets : keeperCleanSheets;

  // Compute realistic possession estimate anchored by midfield control & tactical passing/approach
  const approachOffset =
    club.tactics.approach === 'possession'
      ? 6
      : club.tactics.approach === 'counter'
      ? -5
      : 0;
  const passingOffset =
    club.tactics.passing === 'short' ? 3 : club.tactics.passing === 'direct' ? -3 : 0;
  const avgPossession = Math.max(
    36,
    Math.min(68, Math.round(48 + (teamStrength.midfield - 75) * 0.55 + approachOffset + passingOffset))
  );

  const played = row?.played ?? playedUserFixtures.length;
  const won = row?.won ?? 0;
  const winRate = played > 0 ? Math.round((won / played) * 100) : 0;

  const topScorer =
    [...club.players].sort((a, b) => b.goals - a.goals || b.ovr - a.ovr)[0] ?? null;
  const topAssister =
    [...club.players].sort((a, b) => b.assists - a.assists || b.ovr - a.ovr)[0] ?? null;
  const topKeeper =
    [...club.players]
      .filter((p) => p.position === 'GK')
      .sort((a, b) => b.cleanSheets - a.cleanSheets || b.ovr - a.ovr)[0] ?? null;

  return {
    played,
    won,
    drawn: row?.drawn ?? 0,
    lost: row?.lost ?? 0,
    goalsScored,
    goalsConceded,
    goalDifference: row?.gd ?? goalsScored - goalsConceded,
    assists: totalAssists,
    cleanSheets,
    avgPossession,
    winRate,
    points: row?.points ?? 0,
    rank: rankIdx >= 0 ? rankIdx + 1 : 1,
    topScorer,
    topAssister,
    topKeeper,
  };
}

export interface RecentMatchResultSummary {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  userIsHome: boolean;
  outcome: 'win' | 'draw' | 'loss';
  manOfTheMatchName: string;
  manOfTheMatchClubShort: string;
}

export function extractRecentUserMatchResult(
  fixtures: Fixture[],
  clubs: Club[],
  userClubId: string
): RecentMatchResultSummary | null {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const played = fixtures
    .filter((fx) => fx.played && (fx.homeClubId === userClubId || fx.awayClubId === userClubId))
    .sort((a, b) => b.week - a.week);

  const latest = played[0];
  if (!latest) return null;

  const homeClub = clubMap.get(latest.homeClubId);
  const awayClub = clubMap.get(latest.awayClubId);
  if (!homeClub || !awayClub) return null;

  const userIsHome = homeClub.id === userClubId;
  const userGoals = userIsHome ? latest.homeGoals : latest.awayGoals;
  const oppGoals = userIsHome ? latest.awayGoals : latest.homeGoals;
  const outcome: 'win' | 'draw' | 'loss' =
    userGoals > oppGoals ? 'win' : userGoals < oppGoals ? 'loss' : 'draw';

  // Compute Man of the Match strictly from real match events & player ratings
  const scoreMap = new Map<string, number>();
  for (const ev of latest.events) {
    if (ev.playerId) {
      const add = ev.type === 'goal' ? 3 : ev.type === 'save' ? 1.2 : ev.type === 'key_pass' ? 1 : 0.4;
      scoreMap.set(ev.playerId, (scoreMap.get(ev.playerId) ?? 0) + add);
    }
    if (ev.assistPlayerId) {
      scoreMap.set(ev.assistPlayerId, (scoreMap.get(ev.assistPlayerId) ?? 0) + 1.8);
    }
  }

  let motmPlayer: Player | null = null;
  let motmClub: Club = userGoals >= oppGoals ? (userIsHome ? homeClub : awayClub) : homeClub;
  let bestScore = -1;

  for (const c of [homeClub, awayClub]) {
    for (const p of c.players) {
      const evScore = scoreMap.get(p.id) ?? 0;
      const lastForm = p.formHistory[p.formHistory.length - 1] ?? 6.5;
      const total = evScore + lastForm * 0.4 + p.ovr * 0.02;
      if (total > bestScore) {
        bestScore = total;
        motmPlayer = p;
        motmClub = c;
      }
    }
  }

  return {
    fixture: latest,
    homeClub,
    awayClub,
    userIsHome,
    outcome,
    manOfTheMatchName: motmPlayer?.name ?? motmClub.players[0]?.name ?? '-',
    manOfTheMatchClubShort: motmClub.shortName,
  };
}

export type PlayerFormFilter = 'all' | 'good' | 'average' | 'poor';
export type PlayerAgeFilter = 'all' | 'u23' | 'peak' | 'veteran';
export type PlayerSortKey = 'ovr' | 'fitness' | 'form' | 'age' | 'value' | 'goals' | 'morale';

export interface SquadPlayerFilterOptions {
  position: 'ALL' | Position;
  minOvr: number;
  minFitness: number;
  formTier: PlayerFormFilter;
  ageGroup: PlayerAgeFilter;
  sortBy: PlayerSortKey;
}

export const DEFAULT_SQUAD_FILTERS: SquadPlayerFilterOptions = {
  position: 'ALL',
  minOvr: 0,
  minFitness: 0,
  formTier: 'all',
  ageGroup: 'all',
  sortBy: 'ovr',
};

export function getPlayerFormLabel(player: Player): 'Baik' | 'Cukup' | 'Menurun' {
  const avg = getPlayerMatchCondition(player).recentFormAvg;
  if (avg >= 7.1) return 'Baik';
  if (avg >= 6.4) return 'Cukup';
  return 'Menurun';
}

export function filterAndSortClubPlayers(
  players: Player[],
  opts: SquadPlayerFilterOptions
): Player[] {
  return players
    .filter((p) => {
      if (opts.position !== 'ALL' && p.position !== opts.position) return false;
      if (p.ovr < opts.minOvr) return false;
      const cond = getPlayerMatchCondition(p);
      if (cond.fitness < opts.minFitness) return false;
      if (opts.formTier === 'good' && cond.recentFormAvg < 7.1) return false;
      if (opts.formTier === 'average' && (cond.recentFormAvg < 6.4 || cond.recentFormAvg >= 7.1)) {
        return false;
      }
      if (opts.formTier === 'poor' && cond.recentFormAvg >= 6.4) return false;
      if (opts.ageGroup === 'u23' && p.age > 23) return false;
      if (opts.ageGroup === 'peak' && (p.age < 24 || p.age > 29)) return false;
      if (opts.ageGroup === 'veteran' && p.age < 30) return false;
      return true;
    })
    .sort((a, b) => {
      if (opts.sortBy === 'fitness') {
        return getPlayerMatchCondition(b).fitness - getPlayerMatchCondition(a).fitness || b.ovr - a.ovr;
      }
      if (opts.sortBy === 'form') {
        return (
          getPlayerMatchCondition(b).recentFormAvg - getPlayerMatchCondition(a).recentFormAvg ||
          b.ovr - a.ovr
        );
      }
      if (opts.sortBy === 'age') return a.age - b.age || b.ovr - a.ovr;
      if (opts.sortBy === 'value') return b.value - a.value;
      if (opts.sortBy === 'goals') return b.goals - a.goals || b.ovr - a.ovr;
      if (opts.sortBy === 'morale') return b.morale - a.morale || b.ovr - a.ovr;
      return b.ovr - a.ovr;
    });
}
