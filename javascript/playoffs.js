// URL du Worker Cloudflare
const WORKER_URL = "https://throbbing-base-9cf9.ethanqc-chea.workers.dev/";
const BRACKET_CACHE_KEY = "nhl_playoff_bracket_cache_v1";
const BRACKET_TTL_MS = 30 * 60 * 1000; // 30 minutes

// Détecte automatiquement l'année des playoffs
function getCurrentPlayoffYear() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  // Les playoffs commencent en avril
  return month >= 4 ? year : year - 1;
}

// fetch JSON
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

function readBracketCache(year, allowExpired = false) {
  try {
    const raw = localStorage.getItem(BRACKET_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.year !== year || !Array.isArray(parsed?.data?.series)) {
      return null;
    }
    const isFresh = Date.now() - parsed.timestamp < BRACKET_TTL_MS;
    return isFresh || allowExpired ? parsed.data : null;
  } catch {
    return null;
  }
}

function saveBracketCache(year, data) {
  try {
    localStorage.setItem(
      BRACKET_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), year, data })
    );
  } catch (e) {
    console.warn("Impossible de sauvegarder le cache des playoffs :", e);
  }
}

// Fonction pour formater une série
function formatSerie(serie) {
  if (!serie || !serie.topSeedTeam || !serie.bottomSeedTeam) return "TBD";

  const t1 = serie.topSeedTeam;
  const t2 = serie.bottomSeedTeam;

  return `
        <div class="match-team">
            <img src="${t1.logo}" class="team-logo">
            <span>${t1.abbrev} (${serie.topSeedWins})</span>
        </div>
        <div class="match-team">
            <img src="${t2.logo}" class="team-logo">
            <span>${t2.abbrev} (${serie.bottomSeedWins})</span>
        </div>
    `;
}

// Fonction principale
async function chargerBracket({ forceRefresh = false } = {}) {
  const year = getCurrentPlayoffYear();

  let data = !forceRefresh ? readBracketCache(year, false) : null;

  if (!data) {
    const freshData = await getJson(`${WORKER_URL}?year=${year}`);
    if (freshData && Array.isArray(freshData.series)) {
      data = freshData;
      saveBracketCache(year, freshData);
    } else {
      data = readBracketCache(year, true);
    }
  }

  if (!data || !Array.isArray(data.series)) return;

  const series = data.series;

  // TRI PAR ROUND ET CONFÉRENCE 

  const eastR1 = series.filter((s) =>
    ["A", "B", "C", "D"].includes(s.seriesLetter)
  );
  const westR1 = series.filter((s) =>
    ["E", "F", "G", "H"].includes(s.seriesLetter)
  );

  const eastR2 = series.filter((s) => ["I", "J"].includes(s.seriesLetter));
  const westR2 = series.filter((s) => ["K", "L"].includes(s.seriesLetter));

  const eastFinal = series.find((s) => s.seriesLetter === "M");
  const westFinal = series.find((s) => s.seriesLetter === "N");

  const stanleyCup = series.find((s) => s.seriesLetter === "O");

  // REMPLISSAGE HTML 

  // OUEST R1
  const westR1Boxes = document.querySelectorAll(
    ".west .round-col:nth-child(1) .match-box"
  );
  westR1.forEach((serie, i) => {
    if (westR1Boxes[i]) westR1Boxes[i].innerHTML = formatSerie(serie);
  });

  // OUEST R2
  const westR2Boxes = document.querySelectorAll(
    ".west .round-col:nth-child(2) .match-box"
  );
  westR2.forEach((serie, i) => {
    if (westR2Boxes[i]) westR2Boxes[i].innerHTML = formatSerie(serie);
  });

  // Finale Ouest
  const westFinalBox = document.querySelector(
    ".west .round-col:nth-child(3) .match-box"
  );
  if (westFinalBox) westFinalBox.innerHTML = formatSerie(westFinal);

  // EST — ordre spécial (Finale → R2 → R1)

  const eastFinalBox = document.querySelector(
    ".east .round-col:nth-child(1) .match-box"
  );
  if (eastFinalBox) eastFinalBox.innerHTML = formatSerie(eastFinal);

  const eastR2Boxes = document.querySelectorAll(
    ".east .round-col:nth-child(2) .match-box"
  );
  eastR2.forEach((serie, i) => {
    if (eastR2Boxes[i]) eastR2Boxes[i].innerHTML = formatSerie(serie);
  });

  const eastR1Boxes = document.querySelectorAll(
    ".east .round-col:nth-child(3) .match-box"
  );
  eastR1.forEach((serie, i) => {
    if (eastR1Boxes[i]) eastR1Boxes[i].innerHTML = formatSerie(serie);
  });

  // Finale Stanley Cup
  const scBox = document.querySelector(".stanley-final");
  if (scBox && stanleyCup) {
    scBox.innerHTML = `
            <div class="stanley-text">Finale Coupe Stanley</div>
            <div>${formatSerie(stanleyCup)}</div>
        `;
  }
}

chargerBracket();