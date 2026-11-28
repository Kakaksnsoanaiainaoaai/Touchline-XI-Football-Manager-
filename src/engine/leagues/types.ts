import type { EmblemShape, FormationId, LeagueId, Position } from '../types';

export type RealPlayerSeed = readonly [
  name: string,
  position: Position,
  ovr: number,
  age: number,
  nationality: string,
];

export interface RealClubSeed {
  id: string;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  primaryColor: string;
  secondaryColor: string;
  emblemShape: EmblemShape;
  budget: number;
  reputation: number;
  targetRank: number;
  formation: FormationId;
  description: string;
  roster: readonly RealPlayerSeed[];
}

export interface LeagueConfig {
  id: LeagueId;
  name: string;
  country: string;
  subtitle: string;
  clubs: readonly RealClubSeed[];
}
