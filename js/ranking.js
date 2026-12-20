import { INJURY_LABELS, POSITION_NAMES, PRO_TEAM_ABBREVIATIONS, getLeagueUrl } from "./config.js";

export const fetchDraftPicks = (seasonId) =>
  fetch(getLeagueUrl(seasonId, ["mDraftDetail"]), { headers: { accept: "application/json" } }).then((response) => {
    if (!response.ok) {
      throw new Error(`ESPN החזיר ${response.status}`);
    }
    return response.json().then((league) => league.draftDetail?.picks ?? []);
  });

const getSeasonStat = (player, seasonId) =>
  (player.stats ?? []).find((stat) => stat.seasonId === seasonId && stat.statSourceId === 0 && stat.statSplitTypeId === 0);

// Every rostered player, best season average first; players without a game come last.
export const buildRanking = (playerCards, picks, seasonId) => {
  const picksByPlayer = new Map(picks.map((pick) => [pick.playerId, pick]));
  return playerCards
    .map(({ player, onTeamId }) => {
      const stat = getSeasonStat(player, seasonId);
      const gamesPlayed = stat?.stats?.["42"] ?? 0;
      const pick = picksByPlayer.get(player.id);
      return {
        playerId: player.id,
        name: player.fullName,
        position: POSITION_NAMES[player.defaultPositionId] ?? "—",
        proTeam: PRO_TEAM_ABBREVIATIONS[player.proTeamId] ?? "—",
        injuryLabel: INJURY_LABELS[player.injuryStatus],
        teamId: onTeamId,
        gamesPlayed,
        averagePoints: gamesPlayed > 0 ? stat.appliedAverage ?? stat.appliedTotal / gamesPlayed : null,
        draft: pick
          ? { round: pick.roundId, pick: pick.roundPickNumber, overall: pick.overallPickNumber, teamId: pick.teamId }
          : null
      };
    })
    .sort((first, second) =>
      (second.averagePoints ?? -Infinity) - (first.averagePoints ?? -Infinity) || first.name.localeCompare(second.name));
};
