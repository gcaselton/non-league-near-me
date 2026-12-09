export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface Ground {
  clubId: string;
  clubName: string;
  groundId: string;
  groundName: string;
  groundUrl: string;
  coordinates: Coordinates;
}

export interface FixtureTeam {
  id: string;
  name: string;
}

export interface FixtureRecord {
  id: string;
  competition: string;
  kickoffUtc: string;
  status: string;
  homeTeam: FixtureTeam;
  awayTeam: FixtureTeam;
}

export interface Fixture extends FixtureRecord {
  ground: Ground | null;
  distanceMiles: number | null;
}

export interface FixtureSearchResult {
  search: {
    postcode: string;
    origin: Coordinates;
    from: string;
    to: string;
    radiusMiles: number;
  };
  fixtures: Fixture[];
  unmatchedTeams: string[];
}
