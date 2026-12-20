// How a team's games played compare with the league average. A team this far (or more) from
// the average is rushing or slow; within ON_PACE_PERCENT it is simply on pace.
const FAR_PERCENT = 5;
const ON_PACE_PERCENT = 1;

const getLevel = (percent) => {
  if (percent >= FAR_PERCENT) return { level: "fast", label: "ממהר" };
  if (percent <= -FAR_PERCENT) return { level: "slow", label: "איטי" };
  if (percent > ON_PACE_PERCENT) return { level: "bit-fast", label: "קצת מקדים" };
  if (percent < -ON_PACE_PERCENT) return { level: "bit-slow", label: "קצת בפיגור" };
  return { level: "good", label: "בקצב טוב" };
};

export const getAverageGames = (teams) =>
  teams.length ? teams.reduce((total, team) => total + team.gamesPlayed, 0) / teams.length : 0;

// null before the season's first game, when there is no average to compare with.
export const getPace = (gamesPlayed, averageGames) => {
  if (!averageGames) return null;
  const difference = gamesPlayed - averageGames;
  const percent = (difference * 100) / averageGames;
  return { ...getLevel(percent), percent, gamesDifference: Math.round(difference) };
};
