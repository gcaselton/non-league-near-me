import type { Ground } from "@/lib/types";
import { fetchClubGround } from "@/lib/external/nonLeagueGrounds";

export const teamAliases: Record<string, { clubName: string; clubId?: string }> = {
  alfreton: { clubName: "Alfreton Town", clubId: "alfreton-town" },
  aldershot: { clubName: "Aldershot Town", clubId: "aldershot-town" },
  "ashton utd": { clubName: "Ashton United", clubId: "ashton-united" },
  barnet: { clubName: "Barnet", clubId: "barnet" },
  barrow: { clubName: "Barrow", clubId: "barrow-afc" },
  billericay: { clubName: "Billericay Town", clubId: "billericay-town" },
  "boreham wood": { clubName: "Boreham Wood", clubId: "boreham-wood" },
  "boston utd": { clubName: "Boston United", clubId: "boston-united" },
  braintree: { clubName: "Braintree Town", clubId: "braintree-town" },
  brentwood: { clubName: "Brentwood Town", clubId: "brentwood-town" },
  carlisle: { clubName: "Carlisle United", clubId: "carlisle-united" },
  chichester: { clubName: "Chichester City", clubId: "chichester-city" },
  dagenham: { clubName: "Dagenham and Redbridge", clubId: "dagenham-and-redbridge" },
  dorking: { clubName: "Dorking Wanderers", clubId: "dorking-wanderers" },
  dover: { clubName: "Dover Athletic", clubId: "dover-athletic" },
  ebbsfleet: { clubName: "Ebbsfleet United", clubId: "ebbsfleet-united" },
  "fc halifax": { clubName: "FC Halifax Town", clubId: "fc-halifax-town" },
  "forest green": { clubName: "Forest Green Rovers", clubId: "forest-green-rovers" },
  gainsborough: { clubName: "Gainsborough Trinity", clubId: "gainsborough-trinity" },
  gloucester: { clubName: "Gloucester City", clubId: "gloucester-city" },
  halesowen: { clubName: "Halesowen Town", clubId: "halesowen-town" },
  hartlepool: { clubName: "Hartlepool United", clubId: "hartlepool-united" },
  kidderminster: { clubName: "Kidderminster Harriers", clubId: "kidderminster-harriers" },
  maidenhead: { clubName: "Maidenhead United", clubId: "maidenhead-united" },
  maidstone: { clubName: "Maidstone United", clubId: "maidstone-united" },
  kettering: { clubName: "Kettering Town", clubId: "kettering-town" },
  "st albans": { clubName: "St Albans City", clubId: "st-albans-city" },
  southend: { clubName: "Southend United", clubId: "southend-united" },
  sutton: { clubName: "Sutton United", clubId: "sutton-united" },
  torquay: { clubName: "Torquay United", clubId: "torquay-united" },
  york: { clubName: "York City", clubId: "york-city" },
};

export function normalizeTeamName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function matchTeamToGround(
  teamName: string,
  catalogue: Ground[],
): Ground | null {
  const normalizedTeam = normalizeTeamName(teamName);
  const alias = teamAliases[normalizedTeam];
  const byAliasName = alias
    ? normalizeTeamName(alias.clubName)
    : undefined;

  if (alias?.clubId) {
    const aliasedGround = catalogue.find(
      (ground) => ground.clubId === alias.clubId,
    );
    if (aliasedGround) return aliasedGround;
  }

  return (
    catalogue.find((ground) =>
      normalizeTeamName(ground.clubName) === normalizedTeam ||
      (byAliasName !== undefined &&
        normalizeTeamName(ground.clubName) === byAliasName),
    ) ?? null
  );
}

export async function enrichGround(
  ground: Ground,
  fetchImpl: typeof fetch = fetch,
): Promise<Ground> {
  const clubGround = await fetchClubGround(ground.clubId, fetchImpl);
  return clubGround ?? ground;
}
