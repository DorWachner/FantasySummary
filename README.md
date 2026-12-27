# FantasySummary

A live summary site for the ESPN fantasy basketball league
[450062970](https://fantasy.espn.com/basketball/league/standings?leagueId=450062970),
published at https://dorwachner.github.io/FantasySummary/.

The page fetches the league from ESPN's public API in the browser on every open. The league is
public and ESPN allows cross-origin requests, so no login and no server are needed.

## Views

**טבלה** (`#table`)

- One row per team: rank change since yesterday and days at the current rank, photo, team, manager,
  games played, points, average per game, and the gap from first place.
- Pace (קצב): games played against the league average. 5% or more below is slow, 5% or more above is
  rushing, within 1% is on pace, and in between is slightly behind or ahead.
- Sort by points or by average; click again to flip the direction.
- Click a team to open its roster: lineup slot, season points, average and last-7-days average.
- A season chart of cumulative points or rank per day.
- Below 1060px the table turns into cards.

**המנג'ר של הלילה** (`#night`)

- A drum roll plays during the intro and ends in a cymbal crash as the two winners appear. It is
  synthesized with the Web Audio API (`js/drumroll.js`), and the 🔊 button turns it off on this device.
  Browsers block sound until the visitor interacts with the page, so the automatic first-visit intro
  may be silent; opening the tab or pressing replay plays it.
- After the winners, a full table of the night: every team's games, points and average, sortable
  by points or by average.

**הבכיין היומי** (`#crybaby`)

- The manager whose players fell furthest below expectations last night. Expectation is the sum of
  the season averages (before that night) of the active-lineup players who played; 60 points from
  two players who average 40 and 50 is −30. Bench and IR players do not count.
- The loser's photo turns wintry grey, rain falls, tears run from the eyes and a tissue arrives,
  with a synthesized sad trombone (`js/sadTrombone.js`, same 🔊 setting as the drum roll).
- Where the eyes are in each team photo is set by hand in `js/faces.js`; a new photo needs an entry there.
- Below it: the culprits, and a table of every team against its expectation.

**דירוג שחקנים** (`#ranking`)

- Every player on a roster in the league, sorted by season average per game.
- Each row shows the draft round and pick (ESPN's `mDraftDetail`) and the player's current team. When
  another team drafted the player, its name appears next to the pick.

**30 הימים האחרונים** (`#last30`)

- The league table over the last 30 days only: games, total points and average per game, sortable by points
  or by average like the main table. Games and points are summed from ESPN's nightly lineups, live.
- Every rostered player who played in the last 30 days, sorted by average per game over ESPN's last-30-days split.
- Each row shows the games played in that time, the season average, and the difference between the two.
- Team buttons above the players show only the chosen teams, one or more; the rank stays league-wide.
- Beside it, a table of the teams: average points per night over the season and over the last 30 days.
  A third column sums the last-30-days averages of the team's 10 best players who are not out, as if they
  all played on one night (lineup positions are not checked). Days without NBA games and the night in progress do not count.

**השוואת שחקנים** (`#compare`)

- One player against another player, a draft round, a fantasy team, or any set of players.
- The result is a table with every ESPN season stat, sortable by each column, with the best value of
  each column in green and the group's average (without the chosen player) at the bottom.
- The search covers the season's top 500 players by fantasy points, plus everyone rostered or drafted.

The menu is a drawer (`js/menu.js`), closed by default, that slides in from the right.

## Daily history

Rank changes and the chart need every team's points for every day of the season. ESPN serves that
one day per request, so the `Update league history` GitHub Action saves completed days to
`data/history.json` every day at 06:30 UTC (08:30 in Israel in winter). The page reads that file and
fetches only the newer days live, so it still works if the Action has not run yet.

Run it by hand:

```bash
node scripts/updateHistory.mjs
```

## Layout

| File | Role |
| --- | --- |
| `index.html`, `css/styles.css` | Page shell and styles |
| `js/config.js` | League id, ESPN URLs, team photos, lookup tables |
| `js/espnApi.js` | Every ESPN request |
| `js/history.js` | Daily points from `data/history.json` plus missing days from ESPN |
| `js/standings.js` | Team rows, daily ranks, rank movement |
| `js/tableView.js`, `js/chartView.js`, `js/rosterView.js` | The table view |
| `js/pace.js` | Games pace of each team against the league average |
| `js/compare.js`, `js/compareView.js` | The player comparison view |
| `js/menu.js` | The navigation drawer |
| `js/ranking.js`, `js/rankingView.js` | The player ranking view |
| `js/last30.js`, `js/last30View.js` | The last-30-days view |
| `scripts/updateHistory.mjs`, `.github/workflows/update-history.yml` | Daily history job |

## Team photos

`photos/<teamId>.jpg` is the 200px square shown in the table, and `photos/<teamId>-full.jpg` opens on
click. Photos are keyed by ESPN team id, listed in `TEAMS_WITH_PHOTOS` in `js/config.js`. A team
without a photo falls back to its public ESPN logo, then to the first letter of its name.

## Notes

- "Games played" is ESPN stat 42: games played by the players on each roster.
- ESPN keys seasons by the year they end (2026-27 is `2027`) and the page switches in October.
- The chart colors are a categorical palette checked for color-blind separation in both themes.
- If the league is ever made private, the API needs the `espn_s2` and `SWID` cookies of a logged-in
  ESPN user, and a static page can no longer fetch it directly.
- The modules load over HTTP only. To test locally, run `python3 -m http.server` in this folder.
