const CACHE_KEY = "nhl_standings_cache_v1";
const TTL_MS = 15 * 60 * 1000; // 15 minutes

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

function readCache(allowExpired = false) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const isFresh = Date.now() - parsed.timestamp < TTL_MS;
    if (isFresh || allowExpired) return parsed;
    return null;
  } catch {
    return null;
  }
}

async function getClassementNHL({ forceRefresh = false } = {}) {
  const cachedFresh = !forceRefresh ? readCache(false) : null;
  if (cachedFresh) {
    return { disponible: true, standings: cachedFresh.standings, fromCache: true };
  }

  const proxy = "https://proxy12.ethanqc-chea.workers.dev/?url=";
  const api = encodeURIComponent("https://api-web.nhle.com/v1/standings/now");
  const data = await getJson(proxy + api);

  if (!data || !Array.isArray(data.standings) || data.standings.length === 0) {
    const cachedStale = readCache(true);
    if (cachedStale) {
      return {
        disponible: true,
        standings: cachedStale.standings,
        fromCache: true,
        stale: true,
      };
    }
    console.error("Impossible de charger le classement NHL");
    return { disponible: false, standings: [] };
  }

  const standings = data.standings.map((team, index) => ({
    rang: index + 1,
    equipe: team.teamName.default,
    mj: team.gamesPlayed,
    v: team.wins,
    d: team.losses,
    dp: team.otLosses,
    pts: team.points,
  }));

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), standings })
    );
  } catch (e) {
    console.warn("Impossible de sauvegarder le cache :", e);
  }

  return { disponible: true, standings, fromCache: false };
}

document.addEventListener("DOMContentLoaded", async () => {
  const tbody = document.getElementById("classement-body");
  const titre = document.getElementById("titre-saison");

  if (!tbody) {
    console.error("Élément #classement-body introuvable dans le HTML");
    return;
  }

  const saison =
    typeof getCurrentSeasonText === "function" ? getCurrentSeasonText() : "";
  if (titre && saison) {
    titre.textContent = `Classement LNH – Saison ${saison}`;
  }

  const classement = await getClassementNHL();

  if (!classement.disponible) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center; padding:20px;">
          Le classement de la saison ${saison} n’est pas encore disponible.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = "";

  classement.standings.forEach((team) => {
    const row = document.createElement("tr");

    if (
      team.equipe.toLowerCase().includes("montreal") ||
      team.equipe.toLowerCase().includes("canadiens")
    ) {
      row.classList.add("montreal");
    }

    row.innerHTML = `
      <td>${team.rang}</td>
      <td>${team.equipe}</td>
      <td>${team.mj}</td>
      <td>${team.v}</td>
      <td>${team.d}</td>
      <td>${team.dp}</td>
      <td>${team.pts}</td>
    `;
    tbody.appendChild(row);
  });
});