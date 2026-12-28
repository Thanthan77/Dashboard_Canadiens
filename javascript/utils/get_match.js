const SCHEDULE_CACHE_KEY = "mtl_schedule_cache_v1";
const SCHEDULE_TTL_MS = 30 * 60 * 1000; // 30 minutes

async function getJson(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (e) {
    console.error("Erreur fetch :", e);
    return null;
  }
}

function readScheduleCache(seasonId, allowExpired = false) {
  try {
    const raw = localStorage.getItem(SCHEDULE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.seasonId !== seasonId || !parsed?.data) return null;
    const isFresh = Date.now() - parsed.timestamp < SCHEDULE_TTL_MS;
    return isFresh || allowExpired ? parsed.data : null;
  } catch {
    return null;
  }
}

function saveScheduleCache(seasonId, data) {
  try {
    localStorage.setItem(
      SCHEDULE_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), seasonId, data })
    );
  } catch (e) {
    console.warn("Impossible de sauvegarder le cache calendrier :", e);
  }
}

export async function getMatchsCanadiens({ forceRefresh = false } = {}) {
  const team = "MTL";

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  const seasonStart = month >= 9 ? year : year - 1;
  const seasonEnd = seasonStart + 1;
  const seasonId = `${seasonStart}${seasonEnd}`;

  if (!forceRefresh) {
    const cached = readScheduleCache(seasonId, false);
    if (cached) return cached;
  }

  const proxy = "https://proxy12.ethanqc-chea.workers.dev/?url=";
  const targetUrl = encodeURIComponent(
    `https://api-web.nhle.com/v1/club-schedule-season/${team}/${seasonId}`
  );
  const url = `${proxy}${targetUrl}`;
  const data = await getJson(url);

  if (!data?.games) {
    const stale = readScheduleCache(seasonId, true);
    if (stale) return stale;
    return { error: "Données introuvables pour les Canadiens" };
  }

  const frenchMonths = {
    "09": "Septembre",
    "10": "Octobre",
    "11": "Novembre",
    "12": "Décembre",
    "01": "Janvier",
    "02": "Février",
    "03": "Mars",
    "04": "Avril",
    "05": "Mai",
    "06": "Juin",
  };

  const result = {
    matchs_par_mois: {},
    futurs_par_mois: {},
  };

  let totalMatches = 0;

  for (const match of data.games) {
    const date = match.gameDate;
    if (!date) continue;

    const monthNum = date.substring(5, 7);
    const monthName = frenchMonths[monthNum] || `Mois ${monthNum}`;

    const home = match.homeTeam?.abbrev;
    const away = match.awayTeam?.abbrev;
    const scoreHome = match.homeTeam?.score;
    const scoreAway = match.awayTeam?.score;
    const state = match.gameState;

    const isHome = home === team;

    // FUTURS MATCHS
    if (state === "FUT") {
      const localDate = new Date(match.startTimeUTC);
      const options = {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Montreal",
      };
      const heureLocale = localDate.toLocaleTimeString("fr-CA", options);

      const formattedFuture = {
        Date: date,
        Heure: heureLocale,
        Adversaire: isHome ? away : home,
        Domicile: isHome,
        Etat: "FUTURE",
      };

      if (!result.futurs_par_mois[monthName]) {
        result.futurs_par_mois[monthName] = [];
      }

      result.futurs_par_mois[monthName].push(formattedFuture);
      continue;
    }

    // MATCHS TERMINÉS
    const isFinished =
      state === "FINAL" ||
      (state === "OFF" && scoreHome != null && scoreAway != null);

    if (!isFinished) continue;

    const resultat = isHome
      ? scoreHome > scoreAway
        ? "Victoire"
        : "Défaite"
      : scoreAway > scoreHome
        ? "Victoire"
        : "Défaite";

    const formatted = {
      Date: date,
      Adversaire: isHome ? away : home,
      Score: `${scoreHome}-${scoreAway}`,
      Résultat: resultat,
      Domicile: isHome,
      Etat: state === "OFF" ? "TERMINE" : state,
    };

    if (!result.matchs_par_mois[monthName]) {
      result.matchs_par_mois[monthName] = [];
    }

    result.matchs_par_mois[monthName].push(formatted);
    totalMatches++;
  }

  result.equipe = "Canadiens de Montréal";
  result.saison = seasonId;
  result.total_mois = Object.keys(result.matchs_par_mois).length;
  result.total_matchs = totalMatches;

  saveScheduleCache(seasonId, result);
  return result;
}