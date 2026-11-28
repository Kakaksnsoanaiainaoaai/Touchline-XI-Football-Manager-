import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInitialClubs, LEAGUES } from './data';
import {
  answerPressConference,
  applyMatchPreparation,
  applyWeeklyTrainingSchedule,
  buildOpponentAnalysis,
  completeMatchweek,
  computeStandings,
  evaluateTransferOffer,
  generateSchedule,
  generateWeeklyTransferActivity,
  respondToIncomingOffer,
  runScoutingMission,
  SCOUT_TIERS,
} from './league';
import {
  applySubstitution,
  buildMatchHighlights,
  createLiveMatch,
  extractLatestGoalCelebration,
  resolveVarReview,
  simulateQuickMatch,
  stepMatchMinute,
} from './matchEngine';
import {
  applyWeeklyPlayerDevelopment,
  buildPostMatchTacticalAnalysis,
  buildPreMatchTacticalSummary,
  buildSquadSelectionWarnings,
  evolveSquadRelationships,
} from './squadIntel';
import {
  applyPresetToTactics,
  calculateTeamChemistry,
  calculateTeamStrength,
  computeSquadDepthByPosition,
  FORMATIONS,
  getAvailableRolesForSlot,
  getFormationProfile,
  getPlayerMatchCondition,
  getPlayerMoraleIndicator,
  getPositionFit,
  getSlotRole,
  pickBestLineup,
  resolveClubLeadershipAndSetPieces,
  swapLineupPlayers,
} from './tactics';
import type { CareerState, LeagueId } from './types';

test('both Premier League and LaLiga load 20 real clubs with 18 unique players each and build 38-week schedules', () => {
  for (const leagueId of ['premier-league', 'laliga'] as LeagueId[]) {
    const { clubs, market } = generateInitialClubs(101, leagueId);
    const fixtures = generateSchedule(clubs);

    assert.equal(clubs.length, 20, `${leagueId} should have 20 clubs`);
    assert.ok(market.length >= 20, `${leagueId} should have rich transfer market`);
    assert.equal(fixtures.length, 380); // 38 weeks * 10 matches

    const allNames: string[] = [];
    for (const club of clubs) {
      assert.equal(club.players.length, 18, `${club.name} should have 18 players`);
      for (const p of club.players) {
        allNames.push(p.name);
      }
    }
    assert.equal(
      new Set(allNames).size,
      allNames.length,
      `${leagueId} should not contain duplicate player names across clubs`
    );

    const matchCounts = new Map<string, number>();
    for (const fx of fixtures) {
      assert.notEqual(fx.homeClubId, fx.awayClubId);
      matchCounts.set(fx.homeClubId, (matchCounts.get(fx.homeClubId) ?? 0) + 1);
      matchCounts.set(fx.awayClubId, (matchCounts.get(fx.awayClubId) ?? 0) + 1);
    }

    for (const club of clubs) {
      assert.equal(matchCounts.get(club.id), 38);
    }
  }

  assert.equal(LEAGUES['premier-league'].name, 'Premier League');
  assert.equal(LEAGUES.laliga.name, 'LaLiga');
});

test('tactics position fit, lineup selection, and swapping work accurately', () => {
  const { clubs } = generateInitialClubs(202, 'premier-league');
  const club = clubs[0];

  assert.equal(getPositionFit('FWD', 'FWD'), 'natural');
  assert.equal(getPositionFit('MID', 'FWD'), 'adjacent');
  assert.equal(getPositionFit('GK', 'FWD'), 'out');

  const best442 = pickBestLineup(club.players, '4-4-2');
  assert.equal(best442.length, 11);
  assert.equal(new Set(best442).size, 11);

  const benchPlayer = club.players.find((p) => !best442.includes(p.id));
  assert.ok(benchPlayer);

  const swapped = swapLineupPlayers(best442, 10, benchPlayer.id);
  assert.equal(swapped[10], benchPlayer.id);
  assert.equal(new Set(swapped).size, 11);

  const attackStrength = calculateTeamStrength(club, best442, {
    ...club.tactics,
    formation: '4-4-2',
    mentality: 'attacking',
  });
  const defStrength = calculateTeamStrength(club, best442, {
    ...club.tactics,
    formation: '4-4-2',
    mentality: 'defensive',
  });

  assert.ok(attackStrength.attack > defStrength.attack);
  assert.ok(defStrength.defense > attackStrength.defense);
  assert.equal(FORMATIONS['4-2-3-1'].length, 11);
});

test('live match engine steps from 0 to 90 minutes, supports substitutions, and advances league week', () => {
  const { clubs, market } = generateInitialClubs(303, 'laliga');
  const fixtures = generateSchedule(clubs);
  const week1UserFx = fixtures.find(
    (fx) => fx.week === 1 && (fx.homeClubId === clubs[0].id || fx.awayClubId === clubs[0].id)
  );
  assert.ok(week1UserFx);

  const home = clubs.find((c) => c.id === week1UserFx.homeClubId)!;
  const away = clubs.find((c) => c.id === week1UserFx.awayClubId)!;

  let sim = createLiveMatch(week1UserFx, home, away);
  assert.equal(sim.minute, 0);

  for (let m = 0; m < 45; m++) {
    sim = stepMatchMinute(sim, home, away, () => 0.42);
  }
  assert.equal(sim.minute, 45);
  assert.equal(sim.isHalfTime, true);

  const benchSub = home.players.find((p) => !sim.homeLineupIds.includes(p.id))!;
  const starterOut = sim.homeLineupIds[9];
  sim = applySubstitution(sim, 'home', starterOut, benchSub.id, home);
  assert.equal(sim.homeSubsUsed, 1);
  assert.equal(sim.homeLineupIds[9], benchSub.id);

  for (let m = 45; m < 90; m++) {
    sim = stepMatchMinute(sim, home, away, () => 0.42);
  }
  assert.equal(sim.minute, 90);
  assert.equal(sim.isFullTime, true);

  const state: CareerState = {
    season: 1,
    leagueId: 'laliga',
    leagueName: 'LaLiga',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: clubs[0].id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: sim,
  };

  const nextState = completeMatchweek(state, sim, () => 0.5);
  assert.equal(nextState.currentWeek, 2);
  const standings = computeStandings(nextState.clubs, nextState.fixtures);
  assert.equal(standings.length, 20);
  for (const row of standings) {
    assert.equal(row.played, 1);
  }
});

test('transfer offer evaluator enforces budget and asking price thresholds', () => {
  const { clubs, market } = generateInitialClubs(404, 'premier-league');
  const richClub = { ...clubs[0], budget: 150_000_000 };
  const target = market[1];

  const lowOffer = evaluateTransferOffer(target, Math.round(target.askingPrice * 0.5), richClub);
  assert.equal(lowOffer.accepted, false);

  const fairOffer = evaluateTransferOffer(target, target.askingPrice, richClub);
  assert.equal(fairOffer.accepted, true);

  const brokeClub = { ...clubs[0], budget: 10_000 };
  const overBudget = evaluateTransferOffer(target, target.askingPrice, brokeClub);
  assert.equal(overBudget.accepted, false);
});

test('weekly transfer activity generates incoming offers and respondToIncomingOffer updates budget and squad', () => {
  const { clubs, market } = generateInitialClubs(505, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const baseState: CareerState = {
    season: 1,
    leagueId: 'premier-league',
    leagueName: 'Premier League',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: clubs[0].id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: null,
  };

  const generated = generateWeeklyTransferActivity(baseState, () => 0.1);
  assert.equal(generated.length, 1);
  assert.equal(generated[0].type, 'offer');
  assert.equal(generated[0].status, 'pending');

  const stateWithOffer: CareerState = {
    ...baseState,
    transferNotifications: generated,
  };

  const prevBudget = clubs[0].budget;
  const prevCount = clubs[0].players.length;
  const { nextState, accepted } = respondToIncomingOffer(stateWithOffer, generated[0].id, 'accept');
  assert.equal(accepted, true);

  const updatedUserClub = nextState.clubs.find((c) => c.id === clubs[0].id)!;
  assert.equal(updatedUserClub.players.length, prevCount - 1);
  assert.equal(updatedUserClub.budget, prevBudget + (generated[0].offerAmount ?? 0));
  assert.equal(nextState.transferNotifications[0].status, 'accepted');
  assert.equal(nextState.transferNotifications[0].read, true);
});

test('runScoutingMission spends budget to find unique non-market players matching position and attribute focus', () => {
  const { clubs, market } = generateInitialClubs(606, 'laliga');
  const fixtures = generateSchedule(clubs);
  const state: CareerState = {
    season: 1,
    leagueId: 'laliga',
    leagueName: 'LaLiga',
    currentWeek: 2,
    totalWeeks: 38,
    userClubId: clubs[0].id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: null,
  };

  const marketNames = new Set(market.map((m) => m.player.name));
  const clubPlayerNames = new Set(clubs.flatMap((c) => c.players.map((p) => p.name)));

  const startBudget = clubs[0].budget;
  const res = runScoutingMission(
    state,
    { position: 'FWD', attributeFocus: 'sho', tier: 'regional' },
    () => 0.55
  );

  assert.equal(res.ok, true);
  assert.equal(res.cost, SCOUT_TIERS.regional.cost);
  assert.equal(res.discovered.length, SCOUT_TIERS.regional.count);

  const updatedClub = res.nextState.clubs.find((c) => c.id === clubs[0].id)!;
  assert.equal(updatedClub.budget, startBudget - SCOUT_TIERS.regional.cost);
  assert.equal(res.nextState.scoutedListings.length, SCOUT_TIERS.regional.count);

  for (const listing of res.discovered) {
    assert.equal(listing.player.position, 'FWD');
    assert.ok(listing.player.attributes.sho >= 78);
    assert.equal(marketNames.has(listing.player.name), false);
    assert.equal(clubPlayerNames.has(listing.player.name), false);
  }

  const brokeState: CareerState = {
    ...state,
    clubs: state.clubs.map((c) => (c.id === state.userClubId ? { ...c, budget: 100_000 } : c)),
  };
  const failedRes = runScoutingMission(brokeState, {
    position: 'MID',
    attributeFocus: 'pas',
    tier: 'elite',
  });
  assert.equal(failedRes.ok, false);
  assert.equal(failedRes.discovered.length, 0);
  assert.equal(failedRes.nextState.clubs[0].budget, 100_000);
});

test('extractLatestGoalCelebration resolves scorer, assist, scoring club, and user goal flag', () => {
  const { clubs } = generateInitialClubs(707, 'premier-league');
  const home = clubs[0];
  const away = clubs[1];
  const fx = {
    id: 'fx-goal-test',
    week: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  };

  const live = createLiveMatch(fx, home, away);
  assert.equal(extractLatestGoalCelebration(live, home, away, home.id), null);

  const scorer = home.players.find((p) => p.position === 'FWD')!;
  const assister = home.players.find((p) => p.position === 'MID')!;
  const withGoal = {
    ...live,
    minute: 34,
    homeGoals: 1,
    awayGoals: 0,
    events: [
      {
        id: 'ev-34-g-1',
        minute: 34,
        team: 'home' as const,
        type: 'goal' as const,
        playerId: scorer.id,
        assistPlayerId: assister.id,
        text: `GOL! ${scorer.name} mencetak gol untuk ${home.name}!`,
      },
      ...live.events,
    ],
  };

  const userCelebration = extractLatestGoalCelebration(withGoal, home, away, home.id);
  assert.ok(userCelebration);
  assert.equal(userCelebration.eventId, 'ev-34-g-1');
  assert.equal(userCelebration.isUserGoal, true);
  assert.equal(userCelebration.scorerName, scorer.name);
  assert.equal(userCelebration.assistName, assister.name);
  assert.equal(userCelebration.homeGoals, 1);
  assert.equal(userCelebration.awayGoals, 0);

  const oppCelebration = extractLatestGoalCelebration(withGoal, home, away, away.id);
  assert.ok(oppCelebration);
  assert.equal(oppCelebration.isUserGoal, false);
  assert.equal(oppCelebration.scoringClub.id, home.id);
});

test('buildOpponentAnalysis summarizes tactics and ranks key players by current season stats', () => {
  const { clubs } = generateInitialClubs(808, 'laliga');
  const fixtures = generateSchedule(clubs);
  const opponent = {
    ...clubs[2],
    players: clubs[2].players.map((p, idx) => {
      if (idx === 15) {
        return { ...p, goals: 9, assists: 2, appearances: 6, formHistory: [8.4, 8.1, 7.9] };
      }
      if (idx === 10) {
        return { ...p, goals: 1, assists: 7, appearances: 6, formHistory: [7.8, 8.0] };
      }
      if (idx === 0) {
        return { ...p, cleanSheets: 4, appearances: 6, formHistory: [7.6, 7.7] };
      }
      return { ...p, appearances: 6, formHistory: [6.8] };
    }),
  };

  // Mark 2 played matches for this opponent in fixtures
  let updatedCount = 0;
  const playedFixtures = fixtures.map((fx) => {
    if (updatedCount < 2 && (fx.homeClubId === opponent.id || fx.awayClubId === opponent.id)) {
      updatedCount += 1;
      const isHome = fx.homeClubId === opponent.id;
      return {
        ...fx,
        played: true,
        homeGoals: isHome ? 3 : 1,
        awayGoals: isHome ? 1 : 3,
      };
    }
    return fx;
  });

  const standings = computeStandings(
    clubs.map((c) => (c.id === opponent.id ? opponent : c)),
    playedFixtures
  );

  const analysis = buildOpponentAnalysis(opponent, standings);
  assert.equal(analysis.opponentClub.id, opponent.id);
  assert.equal(analysis.played, 2);
  assert.equal(analysis.won, 2);
  assert.equal(analysis.points, 6);
  assert.equal(analysis.goalsPerMatch, 3);
  assert.equal(analysis.concededPerMatch, 1);
  assert.equal(analysis.keyPlayers.length, 3);
  assert.equal(analysis.keyPlayers[0].player.id, opponent.players[15].id);
  assert.equal(analysis.keyPlayers[0].roleTag, 'Mesin Gol');
  assert.equal(analysis.keyPlayers[1].player.id, opponent.players[10].id);
  assert.equal(analysis.keyPlayers[1].roleTag, 'Kreator Serangan');
  assert.equal(analysis.keyPlayers[2].player.id, opponent.players[0].id);
  assert.ok(analysis.tacticalSummary.includes('3.0 gol/laga'));
});

test('completeMatchweek creates post-match press conference and answerPressConference updates team morale', () => {
  const { clubs, market } = generateInitialClubs(909, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const week1Fx = fixtures.find(
    (fx) => fx.week === 1 && (fx.homeClubId === clubs[0].id || fx.awayClubId === clubs[0].id)
  )!;
  const home = clubs.find((c) => c.id === week1Fx.homeClubId)!;
  const away = clubs.find((c) => c.id === week1Fx.awayClubId)!;

  let sim = createLiveMatch(week1Fx, home, away);
  for (let m = 0; m < 90; m++) {
    sim = stepMatchMinute(sim, home, away, () => 0.45);
  }

  const state: CareerState = {
    season: 1,
    leagueId: 'premier-league',
    leagueName: 'Premier League',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: clubs[0].id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: sim,
  };

  const afterMatch = completeMatchweek(state, sim, () => 0.5);
  assert.ok(afterMatch.pendingPressConference);
  assert.equal(afterMatch.pendingPressConference.options.length, 3);

  const userBefore = afterMatch.clubs.find((c) => c.id === clubs[0].id)!;
  const avgBefore =
    userBefore.players.reduce((s, p) => s + p.morale, 0) / userBefore.players.length;

  const chosenOption = afterMatch.pendingPressConference.options[0];
  const res = answerPressConference(afterMatch, chosenOption.id);
  assert.equal(res.ok, true);
  assert.equal(res.moraleDelta, chosenOption.moraleDelta);

  const userAfter = res.nextState.clubs.find((c) => c.id === clubs[0].id)!;
  const avgAfter = userAfter.players.reduce((s, p) => s + p.morale, 0) / userAfter.players.length;
  assert.ok(avgAfter > avgBefore);
  assert.equal(res.nextState.pendingPressConference?.answeredOptionId, chosenOption.id);

  // Double-answer guard
  const repeat = answerPressConference(res.nextState, afterMatch.pendingPressConference.options[1].id);
  assert.equal(repeat.ok, false);
});

test('buildMatchHighlights creates chronological recap of goals, cards, injuries, and substitutions', () => {
  const { clubs } = generateInitialClubs(999, 'laliga');
  const home = clubs[0];
  const away = clubs[1];
  const fx = {
    id: 'fx-hl-test',
    week: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  };

  const live = {
    ...createLiveMatch(fx, home, away),
    minute: 90,
    isFullTime: true,
    homeGoals: 2,
    awayGoals: 1,
    events: [
      { id: 'ft', minute: 90, team: 'neutral' as const, type: 'fulltime' as const, text: 'FT' },
      { id: 'sub1', minute: 74, team: 'home' as const, type: 'sub' as const, text: 'Substitusi dilakukan.' },
      { id: 'inj1', minute: 58, team: 'away' as const, type: 'injury' as const, text: 'Cedera ringan dialami bek.' },
      { id: 'rc1', minute: 41, team: 'away' as const, type: 'red' as const, text: 'Kartu merah!' },
      { id: 'yc1', minute: 22, team: 'home' as const, type: 'yellow' as const, text: 'Kartu kuning.' },
      { id: 'g1', minute: 12, team: 'home' as const, type: 'goal' as const, text: 'Gol pembuka!' },
    ],
  };

  const highlights = buildMatchHighlights(live, home, away);
  assert.equal(highlights.counts.goals, 1);
  assert.equal(highlights.counts.yellowCards, 1);
  assert.equal(highlights.counts.redCards, 1);
  assert.equal(highlights.counts.injuries, 1);
  assert.equal(highlights.counts.substitutions, 1);
  assert.deepEqual(
    highlights.keyEvents.map((e) => e.minute),
    [12, 22, 41, 58, 74]
  );
  assert.ok(highlights.summaryText.includes('1 gol'));
  assert.ok(highlights.summaryText.includes('1 kartu kuning'));
  assert.ok(highlights.summaryText.includes('1 cedera ringan'));
  assert.ok(highlights.summaryText.includes('1 pergantian pemain'));
});

test('IFAB VAR protocol handles all 4 review categories, pauses ticks while pending, and resolves cleanly', () => {
  const { clubs } = generateInitialClubs(1111, 'premier-league');
  const home = clubs[0];
  const away = clubs[1];
  const fx = {
    id: 'fx-var-test',
    week: 1,
    homeClubId: home.id,
    awayClubId: away.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  };

  const base = createLiveMatch(fx, home, away);
  const attacker = home.players.find((p) => p.position === 'FWD')!;
  const defender = away.players.find((p) => p.position === 'DEF')!;
  const otherDef = away.players.find((p) => p.position === 'DEF' && p.id !== defender.id)!;

  // 1. Goal disallowed (Offside) -> minute stays paused during pendingVar, score stays 0-0 after resolve
  const pendingGoalDisallowed = {
    ...base,
    minute: 24,
    pendingVar: {
      id: 'var-1',
      minute: 24,
      category: 'goal_check' as const,
      categoryLabel: 'GOAL / NO GOAL',
      infractionLabel: 'POTENSI OFFSIDE FASE SERANGAN',
      team: 'home' as const,
      subjectPlayerId: attacker.id,
      subjectPlayerName: attacker.name,
      initialCallText: 'Goal check',
      decision: 'GOAL_DISALLOWED' as const,
      decisionHeadline: 'NO GOAL — OFFSIDE',
      decisionDetail: 'Offside dalam fase serangan.',
      requiresOnFieldReview: false,
    },
  };
  // stepMatchMinute must pause while pendingVar is active
  const pausedTick = stepMatchMinute(pendingGoalDisallowed, home, away, () => 0.5);
  assert.equal(pausedTick.minute, 24);
  assert.ok(pausedTick.pendingVar);

  const afterDisallowed = resolveVarReview(pendingGoalDisallowed, home, away, () => 0.5);
  assert.equal(afterDisallowed.pendingVar, null);
  assert.equal(afterDisallowed.homeGoals, 0);
  assert.equal(afterDisallowed.varChecksCount, 1);
  assert.ok(afterDisallowed.events.some((e) => e.type === 'var' && e.text.includes('NO GOAL')));

  // 2. Penalty Awarded -> adds 0.76 xG and scores when rng < penProb
  const pendingPenalty = {
    ...afterDisallowed,
    minute: 52,
    pendingVar: {
      id: 'var-2',
      minute: 52,
      category: 'penalty_check' as const,
      categoryLabel: 'PENALTY / NO PENALTY',
      infractionLabel: 'HANDBALL BEK DI KOTAK PENALTI',
      team: 'home' as const,
      subjectPlayerId: defender.id,
      subjectPlayerName: defender.name,
      initialCallText: 'Penalty check',
      decision: 'PENALTY_AWARDED' as const,
      decisionHeadline: 'PENALTY AWARDED',
      decisionDetail: 'Handball bek.',
      requiresOnFieldReview: true,
    },
  };
  const afterPenalty = resolveVarReview(pendingPenalty, home, away, () => 0.1);
  assert.equal(afterPenalty.homeGoals, 1);
  assert.equal(afterPenalty.stats.homeXG, 0.76);
  assert.ok(afterPenalty.events.some((e) => e.type === 'goal' && e.text.includes('PENALTI')));

  // 3. Direct Red Card -> adds defender to awayRedCardIds
  const pendingRed = {
    ...afterPenalty,
    minute: 68,
    pendingVar: {
      id: 'var-3',
      minute: 68,
      category: 'red_card_check' as const,
      categoryLabel: 'DIRECT RED CARD',
      infractionLabel: 'PELANGGARAN KERAS (SERIOUS FOUL PLAY)',
      team: 'away' as const,
      subjectPlayerId: defender.id,
      subjectPlayerName: defender.name,
      initialCallText: 'Red card check',
      decision: 'RED_CARD' as const,
      decisionHeadline: 'RED CARD GIVEN',
      decisionDetail: 'Tekel keras.',
      requiresOnFieldReview: true,
    },
  };
  const afterRed = resolveVarReview(pendingRed, home, away);
  assert.ok(afterRed.awayRedCardIds.includes(defender.id));
  assert.ok(afterRed.events.some((e) => e.type === 'red' && e.playerId === defender.id));

  // 4. Mistaken Identity -> attributes yellow card to correctPlayerId instead of subjectPlayerId
  const pendingMistaken = {
    ...afterRed,
    minute: 77,
    pendingVar: {
      id: 'var-4',
      minute: 77,
      category: 'mistaken_identity' as const,
      categoryLabel: 'MISTAKEN IDENTITY',
      infractionLabel: 'SALAH IDENTITAS PENERIMA KARTU',
      team: 'away' as const,
      subjectPlayerId: defender.id,
      subjectPlayerName: defender.name,
      correctPlayerId: otherDef.id,
      correctPlayerName: otherDef.name,
      initialCallText: 'Identity check',
      decision: 'MISTAKEN_IDENTITY_FIXED' as const,
      decisionHeadline: 'IDENTITY CORRECTED',
      decisionDetail: 'Dialihkan ke pemain yang benar.',
      requiresOnFieldReview: false,
    },
  };
  const afterMistaken = resolveVarReview(pendingMistaken, home, away);
  assert.ok(afterMistaken.events.some((e) => e.type === 'yellow' && e.playerId === otherDef.id));

  // Highlights reflect VAR reviews cleanly
  const hl = buildMatchHighlights({ ...afterMistaken, isFullTime: true }, home, away);
  assert.equal(hl.counts.varReviews, 4);
  assert.ok(hl.summaryText.includes('4 keputusan VAR'));

  // simulateQuickMatch resolves any VAR checks inline without stalling (use rng triggering VAR range ~0.885)
  let toggle = 0;
  const quickWithVar = simulateQuickMatch(fx, home, away, () => {
    toggle = (toggle + 1) % 3;
    return toggle === 0 ? 0.885 : 0.4;
  });
  assert.equal(quickWithVar.played, true);
  assert.ok(quickWithVar.events.some((e) => e.type === 'var'));
});

test('generateWeeklyTransferActivity does not trigger every matchweek (skips consecutive weeks and high rng rolls)', () => {
  const { clubs, market } = generateInitialClubs(1212, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const week1Notif = generateWeeklyTransferActivity(
    {
      season: 1,
      leagueId: 'premier-league',
      leagueName: 'Premier League',
      currentWeek: 1,
      totalWeeks: 38,
      userClubId: clubs[0].id,
      clubs,
      fixtures,
      market,
      scoutedListings: [],
      shortlistIds: [],
      transferNotifications: [],
      news: [],
      recoveryUsedThisWeek: false,
      trainingUsedThisWeek: 0,
      activeMatch: null,
    },
    () => 0.1
  );
  assert.equal(week1Notif.length, 1);

  // Consecutive week (week 2 right after week 1 notification) must return [] even with low rng
  const week2Activity = generateWeeklyTransferActivity(
    {
      season: 1,
      leagueId: 'premier-league',
      leagueName: 'Premier League',
      currentWeek: 2,
      totalWeeks: 38,
      userClubId: clubs[0].id,
      clubs,
      fixtures,
      market,
      scoutedListings: [],
      shortlistIds: [],
      transferNotifications: week1Notif,
      news: [],
      recoveryUsedThisWeek: false,
      trainingUsedThisWeek: 0,
      activeMatch: null,
    },
    () => 0.05
  );
  assert.equal(week2Activity.length, 0);

  // Non-consecutive week (week 3, no week 2 notification) skips when rng > 0.38
  const week3Skipped = generateWeeklyTransferActivity(
    {
      season: 1,
      leagueId: 'premier-league',
      leagueName: 'Premier League',
      currentWeek: 3,
      totalWeeks: 38,
      userClubId: clubs[0].id,
      clubs,
      fixtures,
      market,
      scoutedListings: [],
      shortlistIds: [],
      transferNotifications: week1Notif,
      news: [],
      recoveryUsedThisWeek: false,
      trainingUsedThisWeek: 0,
      activeMatch: null,
    },
    () => 0.85
  );
  assert.equal(week3Skipped.length, 0);

  // Non-consecutive week (week 3) triggers when rng <= 0.38
  const week3Triggered = generateWeeklyTransferActivity(
    {
      season: 1,
      leagueId: 'premier-league',
      leagueName: 'Premier League',
      currentWeek: 3,
      totalWeeks: 38,
      userClubId: clubs[0].id,
      clubs,
      fixtures,
      market,
      scoutedListings: [],
      shortlistIds: [],
      transferNotifications: week1Notif,
      news: [],
      recoveryUsedThisWeek: false,
      trainingUsedThisWeek: 0,
      activeMatch: null,
    },
    () => 0.1
  );
  assert.equal(week3Triggered.length, 1);
  assert.equal(week3Triggered[0].week, 3);
});

test('getPlayerMoraleIndicator reflects morale levels and trend deltas from match results and press conferences', () => {
  const { clubs, market } = generateInitialClubs(1313, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const week1Fx = fixtures.find(
    (fx) => fx.week === 1 && (fx.homeClubId === clubs[0].id || fx.awayClubId === clubs[0].id)
  )!;
  const home = clubs.find((c) => c.id === week1Fx.homeClubId)!;
  const away = clubs.find((c) => c.id === week1Fx.awayClubId)!;

  // Baseline before any match
  const baseline = getPlayerMoraleIndicator({ morale: 82 });
  assert.equal(baseline.level, 'high');
  assert.equal(baseline.label, 'Tinggi');
  assert.equal(baseline.trend, 'flat');
  assert.equal(baseline.delta, 0);

  const steady = getPlayerMoraleIndicator({ morale: 65, lastMoraleDelta: -4, lastMoraleSource: 'match' });
  assert.equal(steady.level, 'steady');
  assert.equal(steady.label, 'Stabil');
  assert.equal(steady.trend, 'down');
  assert.equal(steady.sourceLabel, 'Hasil laga terakhir');

  const low = getPlayerMoraleIndicator({ morale: 48, lastMoraleDelta: -5, lastMoraleSource: 'press' });
  assert.equal(low.level, 'low');
  assert.equal(low.label, 'Rendah');
  assert.equal(low.trend, 'down');
  assert.equal(low.sourceLabel, 'Konferensi pers');

  // Force a clear loss on user club then positive press conference response
  const isUserHome = week1Fx.homeClubId === clubs[0].id;
  const finishedLoss = {
    ...createLiveMatch(week1Fx, home, away),
    minute: 90,
    isFullTime: true,
    homeGoals: isUserHome ? 0 : 3,
    awayGoals: isUserHome ? 3 : 0,
  };

  const state: CareerState = {
    season: 1,
    leagueId: 'premier-league',
    leagueName: 'Premier League',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: clubs[0].id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: finishedLoss,
  };

  const afterLoss = completeMatchweek(state, finishedLoss, () => 0.5);
  const starterId = afterLoss.clubs.find((c) => c.id === clubs[0].id)!.lineupIds[0];
  const starterAfterLoss = afterLoss.clubs
    .find((c) => c.id === clubs[0].id)!
    .players.find((p) => p.id === starterId)!;
  const lossIndicator = getPlayerMoraleIndicator(starterAfterLoss);
  assert.equal(lossIndicator.trend, 'down');
  assert.ok(lossIndicator.delta < 0);
  assert.equal(lossIndicator.sourceLabel, 'Hasil laga terakhir');

  // Answer press conference with shielding/positive option (+5)
  const shieldOpt = afterLoss.pendingPressConference!.options[0];
  const afterPress = answerPressConference(afterLoss, shieldOpt.id);
  const starterAfterPress = afterPress.nextState.clubs
    .find((c) => c.id === clubs[0].id)!
    .players.find((p) => p.id === starterId)!;
  const pressIndicator = getPlayerMoraleIndicator(starterAfterPress);
  assert.equal(pressIndicator.trend, 'up');
  assert.ok(pressIndicator.delta > 0);
  assert.equal(pressIndicator.sourceLabel, 'Konferensi pers');
});

test('computeSquadDepthByPosition calculates average OVR and stamina per position and flags recruitment needs', () => {
  const { clubs } = generateInitialClubs(1414, 'premier-league');
  const club = clubs[0];

  // Create thin/fatigued FWD group (only 2 forwards with low stamina) and strong DEF group
  const customPlayers = club.players
    .filter((p) => p.position !== 'FWD')
    .map((p) => (p.position === 'DEF' ? { ...p, ovr: 84, stamina: 90 } : p));

  const twoTiredFwds = club.players
    .filter((p) => p.position === 'FWD')
    .slice(0, 2)
    .map((p, idx) => ({
      ...p,
      ovr: idx === 0 ? 78 : 74,
      stamina: 60,
    }));

  const depth = computeSquadDepthByPosition([...customPlayers, ...twoTiredFwds]);
  assert.equal(depth.length, 4);
  assert.deepEqual(
    depth.map((d) => d.position),
    ['GK', 'DEF', 'MID', 'FWD']
  );

  const defSummary = depth.find((d) => d.position === 'DEF')!;
  assert.equal(defSummary.avgOvr, 84);
  assert.equal(defSummary.avgStamina, 90);
  assert.equal(defSummary.priority, 'aman');

  const fwdSummary = depth.find((d) => d.position === 'FWD')!;
  assert.equal(fwdSummary.count, 2);
  assert.equal(fwdSummary.avgOvr, 76);
  assert.equal(fwdSummary.avgStamina, 60);
  assert.equal(fwdSummary.priority, 'prioritas');
  assert.equal(fwdSummary.statusLabel, 'Prioritas Rekrut');
});

test('applyWeeklyTrainingSchedule boosts attributes for targeted positions once per week and resets next matchweek', () => {
  const { clubs, market } = generateInitialClubs(1515, 'laliga');
  const fixtures = generateSchedule(clubs);
  const userClub = clubs[0];
  const fwdBefore = userClub.players.find((p) => p.position === 'FWD')!;
  const defBefore = userClub.players.find((p) => p.position === 'DEF')!;

  const state: CareerState = {
    season: 1,
    leagueId: 'laliga',
    leagueName: 'LaLiga',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: userClub.id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: null,
  };

  // Attack training boosts FWD shooting/pace without altering DEF attributes
  const attackRes = applyWeeklyTrainingSchedule(state, 'attack');
  assert.equal(attackRes.ok, true);
  assert.ok(attackRes.affectedCount >= 1);
  assert.equal(attackRes.nextState.weeklyTrainingFocus, 'attack');
  assert.equal(attackRes.nextState.weeklyTrainingWeek, 1);

  const updatedClub = attackRes.nextState.clubs.find((c) => c.id === userClub.id)!;
  const fwdAfter = updatedClub.players.find((p) => p.id === fwdBefore.id)!;
  const defAfter = updatedClub.players.find((p) => p.id === defBefore.id)!;
  assert.equal(fwdAfter.attributes.sho, Math.min(96, fwdBefore.attributes.sho + 1));
  assert.equal(fwdAfter.attributes.pac, Math.min(96, fwdBefore.attributes.pac + 1));
  assert.equal(defAfter.attributes.def, defBefore.attributes.def);

  // Guard prevents applying a second training focus in the same matchweek
  const secondTry = applyWeeklyTrainingSchedule(attackRes.nextState, 'defense');
  assert.equal(secondTry.ok, false);

  // Completing matchweek resets weeklyTrainingFocus for Week 2, where Stamina training works
  const fx = fixtures.find(
    (f) => f.week === 1 && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  )!;
  const home = updatedClub.id === fx.homeClubId ? updatedClub : clubs.find((c) => c.id === fx.homeClubId)!;
  const away = updatedClub.id === fx.awayClubId ? updatedClub : clubs.find((c) => c.id === fx.awayClubId)!;
  const finished = { ...createLiveMatch(fx, home, away), minute: 90, isFullTime: true };
  const week2State = completeMatchweek(attackRes.nextState, finished, () => 0.5);
  assert.equal(week2State.currentWeek, 2);
  assert.equal(week2State.weeklyTrainingFocus, null);

  const staminaRes = applyWeeklyTrainingSchedule(week2State, 'stamina');
  assert.equal(staminaRes.ok, true);
  assert.equal(staminaRes.affectedCount, userClub.players.length);
  const week2ClubBefore = week2State.clubs.find((c) => c.id === userClub.id)!;
  const week2ClubAfter = staminaRes.nextState.clubs.find((c) => c.id === userClub.id)!;
  assert.equal(
    week2ClubAfter.players[0].stamina,
    Math.min(100, week2ClubBefore.players[0].stamina + 8)
  );
});

test('formation profiles, role mapping, team chemistry, and player condition model real tactical trade-offs', () => {
  const { clubs } = generateInitialClubs(1616, 'premier-league');
  const club = clubs[0];

  const p352 = getFormationProfile('3-5-2');
  const p442 = getFormationProfile('4-4-2');
  const p433 = getFormationProfile('4-3-3');
  assert.equal(p352.vulnerableArea, 'flanks');
  assert.ok(p352.centralDensity > p442.centralDensity);
  assert.ok(p433.width > p352.width);

  assert.equal(getSlotRole('GK'), 'goalkeeper');
  assert.equal(getSlotRole('LWB'), 'fullback');
  assert.equal(getSlotRole('CDM'), 'defensive_mid');
  assert.equal(getSlotRole('CAM'), 'attacking_mid');
  assert.equal(getSlotRole('LW'), 'winger');
  assert.equal(getSlotRole('ST'), 'striker');

  // Natural fit lineup has higher chemistry than shuffled out-of-position lineup
  const naturalLineup = pickBestLineup(club.players, club.tactics.formation);
  const brokenLineup = [...naturalLineup].reverse();
  const naturalChem = calculateTeamChemistry(club, naturalLineup);
  const brokenChem = calculateTeamChemistry(club, brokenLineup);
  assert.ok(naturalChem > brokenChem);

  // Fatigued & injured player condition degrades execution & pressing while raising error/injury risk
  const samplePlayer = club.players[5];
  const freshCond = getPlayerMatchCondition({ ...samplePlayer, stamina: 92, morale: 85 }, 92, false);
  const tiredCond = getPlayerMatchCondition({ ...samplePlayer, stamina: 40, morale: 50 }, 40, true);
  assert.ok(freshCond.executionMultiplier > tiredCond.executionMultiplier);
  assert.ok(freshCond.pressingMultiplier > tiredCond.pressingMultiplier);
  assert.ok(tiredCond.errorRiskBonus > freshCond.errorRiskBonus);
  assert.ok(tiredCond.injuryRiskMultiplier > freshCond.injuryRiskMultiplier);
});

test('high pressing drains more live stamina than low block, AI adapts when trailing, and post-match stats stay event-driven', () => {
  const { clubs } = generateInitialClubs(1717, 'laliga');
  const homeHigh = {
    ...clubs[0],
    tactics: { ...clubs[0].tactics, pressing: 'high' as const, approach: 'wing_play' as const },
  };
  const awayLow = {
    ...clubs[1],
    tactics: { ...clubs[1].tactics, pressing: 'low' as const, approach: 'counter' as const },
  };
  const fx = {
    id: 'fx-tactics-drain',
    week: 1,
    homeClubId: homeHigh.id,
    awayClubId: awayLow.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  };

  let sim = createLiveMatch(fx, homeHigh, awayLow, () => 0.4, homeHigh.id);
  // Seed home ahead 0-2 at 55' so trailing AI side adapts tactics & substitutes tired starter
  sim = {
    ...sim,
    homeGoals: 2,
    awayGoals: 0,
  };
  const tiredAwayId = sim.awayLineupIds[9];
  sim.playerStamina[tiredAwayId] = 50;

  let seed = 17;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 90; i++) {
    if (sim.isHalfTime) {
      sim = { ...sim, isHalfTime: false };
    }
    sim = stepMatchMinute(sim, homeHigh, awayLow, detRng);
    if (sim.pendingVar) {
      sim = resolveVarReview(sim, homeHigh, awayLow, detRng);
    }
  }

  assert.equal(sim.isFullTime, true);
  // High-press home starters should drain more stamina on average than low-block away starters
  const homeOutfieldAvg =
    sim.homeLineupIds.slice(1).reduce((s, id) => s + (sim.playerStamina[id] ?? 70), 0) / 10;
  const awayOutfieldAvg =
    sim.awayLineupIds.slice(1).reduce((s, id) => s + (sim.playerStamina[id] ?? 70), 0) / 10;
  assert.ok(awayOutfieldAvg > homeOutfieldAvg);

  // Trailing AI adapted to attacking mentality and made at least 1 substitution
  assert.equal(sim.awayTactics?.mentality, 'attacking');
  assert.ok(sim.awaySubsUsed >= 1);

  // Event-driven stats match actual generated events
  const saveEventsCount = sim.events.filter((e) => e.type === 'save').length;
  assert.equal((sim.stats.homeSaves ?? 0) + (sim.stats.awaySaves ?? 0), saveEventsCount);
  assert.equal(sim.stats.homePossession + sim.stats.awayPossession, 100);

  const highlights = buildMatchHighlights(sim, homeHigh, awayLow);
  assert.ok(highlights.tacticalReasons.length >= 1);
});

test('moderate and serious match injuries carry over post-match and pickBestLineup excludes injured players', () => {
  const { clubs, market } = generateInitialClubs(1818, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const fx = fixtures.find((f) => f.week === 1 && f.homeClubId === clubs[0].id)!;
  const home = clubs.find((c) => c.id === fx.homeClubId)!;
  const away = clubs.find((c) => c.id === fx.awayClubId)!;

  const injuredStarterId = home.lineupIds[9];
  const sim = {
    ...createLiveMatch(fx, home, away, () => 0.4, home.id),
    minute: 90,
    isFullTime: true,
    events: [
      {
        id: 'ev-serious-inj',
        minute: 63,
        team: 'home' as const,
        type: 'injury' as const,
        playerId: injuredStarterId,
        severity: 'serious' as const,
        text: 'Cedera serius otot paha.',
      },
    ],
  };

  const state: CareerState = {
    season: 1,
    leagueId: 'premier-league',
    leagueName: 'Premier League',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: home.id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: sim,
  };

  const afterWeek = completeMatchweek(state, sim, () => 0.5);
  const userAfter = afterWeek.clubs.find((c) => c.id === home.id)!;
  const injuredPlayer = userAfter.players.find((p) => p.id === injuredStarterId)!;
  assert.equal(injuredPlayer.injuredMatches, 2);

  const autoLineup = pickBestLineup(userAfter.players, userAfter.tactics.formation);
  assert.equal(autoLineup.includes(injuredStarterId), false);
});

test('5-4-1 formation, 8 tactic presets, detailed roles, individual instructions, and set pieces shape team strength and match dynamics', () => {
  const { clubs } = generateInitialClubs(2026, 'premier-league');
  assert.equal(FORMATIONS['5-4-1'].length, 11);
  assert.equal(getAvailableRolesForSlot('ST').includes('pressing_forward'), true);
  assert.equal(getAvailableRolesForSlot('LB').includes('defensive_fullback'), true);

  const highPressClub = {
    ...clubs[0],
    lineupIds: pickBestLineup(clubs[0].players, '4-3-3'),
    tactics: {
      ...applyPresetToTactics({ ...clubs[0].tactics, formation: '4-3-3' }, 'high_press'),
      slotRoles: { 1: 'attacking_fullback' as const, 4: 'attacking_fullback' as const, 9: 'pressing_forward' as const },
      slotInstructions: {
        9: {
          attacking: 'stay_forward' as const,
          defensive: 'press_more' as const,
          passing: 'direct' as const,
          positioning: 'roam' as const,
        },
      },
    },
  };

  const lowBlockClub = {
    ...clubs[1],
    lineupIds: pickBestLineup(clubs[1].players, '5-4-1'),
    tactics: {
      ...applyPresetToTactics({ ...clubs[1].tactics, formation: '5-4-1' }, 'low_block'),
      slotRoles: { 1: 'defensive_fullback' as const, 5: 'defensive_fullback' as const, 10: 'target_man' as const },
      slotInstructions: {
        10: {
          attacking: 'balanced' as const,
          defensive: 'stay_back' as const,
          passing: 'direct' as const,
          positioning: 'hold' as const,
        },
      },
    },
  };

  const highStr = calculateTeamStrength(highPressClub);
  const lowStr = calculateTeamStrength(lowBlockClub);
  assert.ok(highStr.overall > 60 && lowStr.overall > 60);

  const fx = {
    id: 'fx-style-clash',
    week: 1,
    homeClubId: highPressClub.id,
    awayClubId: lowBlockClub.id,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
  };

  let sim = createLiveMatch(fx, highPressClub, lowBlockClub, () => 0.4, highPressClub.id, 'pressing', 'defensive');
  let seed = 99;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 90; i++) {
    if (sim.isHalfTime) sim = { ...sim, isHalfTime: false };
    sim = stepMatchMinute(sim, highPressClub, lowBlockClub, detRng);
    if (sim.pendingVar) sim = resolveVarReview(sim, highPressClub, lowBlockClub, detRng);
  }
  assert.equal(sim.isFullTime, true);

  const homeAvgStam = sim.homeLineupIds.slice(1).reduce((s, id) => s + (sim.playerStamina[id] ?? 70), 0) / 10;
  const awayAvgStam = sim.awayLineupIds.slice(1).reduce((s, id) => s + (sim.playerStamina[id] ?? 70), 0) / 10;
  assert.ok(awayAvgStam > homeAvgStam);

  const postReport = buildPostMatchTacticalAnalysis(sim, highPressClub, lowBlockClub, highPressClub.id);
  assert.ok(postReport.verdictTitle.length > 5);
  assert.ok(postReport.staminaReport.length > 10);
  assert.ok(postReport.bestPlayer !== null);
});

test('match preparation, relationships evolution, player development, warnings, depth tiers, and pre-match tactical summary work seamlessly', () => {
  const { clubs, market } = generateInitialClubs(2233, 'premier-league');
  const fixtures = generateSchedule(clubs);
  const userClub = clubs[0];
  const oppClub = clubs[1];

  // Depth tiers & ranked players
  const depth = computeSquadDepthByPosition(userClub.players);
  assert.equal(depth.length, 4);
  for (const row of depth) {
    assert.ok(['Strong', 'Adequate', 'Weak', 'Critical'].includes(row.depthTier));
    assert.equal(row.rankedPlayers.length, row.count);
  }

  // Warnings trigger when a starter is injured
  const injuredClub = {
    ...userClub,
    players: userClub.players.map((p) =>
      p.id === userClub.lineupIds[9] ? { ...p, injuredMatches: 1 } : p
    ),
  };
  const warnings = buildSquadSelectionWarnings(injuredClub);
  assert.ok(warnings.some((w) => w.severity === 'critical'));

  // Captain & set pieces resolve safely
  const { captainId, setPieces } = resolveClubLeadershipAndSetPieces(userClub);
  assert.ok(captainId.length > 0);
  assert.ok(Boolean(setPieces.penaltyTakerId));
  assert.ok(Boolean(setPieces.cornerTakerId));

  // Young player develops attributes when trainingProgress crosses 100
  const youngProspect = {
    ...userClub.players.find((p) => p.position === 'FWD')!,
    age: 20,
    ovr: 76,
    potential: 84,
    trainingProgress: 85,
  };
  const grown = applyWeeklyPlayerDevelopment(youngProspect, true, 7.6, 'attacking');
  assert.equal(grown.ovr, 77);
  assert.equal(grown.developmentTrend, 'rising');

  // Relationships evolve over shared matches
  const evolvedRels = evolveSquadRelationships(userClub, userClub.lineupIds, true, false);
  assert.ok(evolvedRels.length >= 1);

  // Match preparation locks once per matchweek and fitness prep boosts stamina/reduces fatigue
  const state: CareerState = {
    season: 1,
    leagueId: 'premier-league',
    leagueName: 'Premier League',
    currentWeek: 1,
    totalWeeks: 38,
    userClubId: userClub.id,
    clubs,
    fixtures,
    market,
    scoutedListings: [],
    shortlistIds: [],
    transferNotifications: [],
    news: [],
    recoveryUsedThisWeek: false,
    trainingUsedThisWeek: 0,
    activeMatch: null,
  };
  const prepRes = applyMatchPreparation(state, 'fitness');
  assert.equal(prepRes.ok, true);
  assert.equal(prepRes.nextState.matchPreparation, 'fitness');
  const secondPrep = applyMatchPreparation(prepRes.nextState, 'attacking');
  assert.equal(secondPrep.ok, false);

  const standings = computeStandings(clubs, fixtures);
  const oppAnalysis = buildOpponentAnalysis(oppClub, standings);
  const preSummary = buildPreMatchTacticalSummary(userClub, oppClub, oppAnalysis, 'fitness');
  assert.equal(preSummary.yourTeam.formation, userClub.tactics.formation);
  assert.ok(preSummary.matchupInsights.length >= 1);
});





