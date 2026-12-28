const PLAYER_CACHE_PREFIX = "nhl_player_stats_v1_";
const PLAYER_TTL_MS = 30 * 60 * 1000; // 30 minutes

async function getJson(url) {
  try {
    const proxy = "https://proxy12.ethanqc-chea.workers.dev/?url=";
    const response = await fetch(proxy + encodeURIComponent(url));
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (e) {
    console.error("Erreur fetch :", e);
    return null;
  }
}

function readPlayerCache(cacheKey, allowExpired = false) {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.data) return null;
    const isFresh = Date.now() - parsed.timestamp < PLAYER_TTL_MS;
    return isFresh || allowExpired ? parsed.data : null;
  } catch {
    return null;
  }
}

function savePlayerCache(cacheKey, data) {
  try {
    localStorage.setItem(
      cacheKey,
      JSON.stringify({ timestamp: Date.now(), data })
    );
  } catch (e) {
    console.warn("Impossible de sauvegarder le cache joueur :", e);
  }
}

async function getInfosJoueur(id, { forceRefresh = false } = {}) {
  if (!id || isNaN(id)) {
    return { error: "ID joueur invalide" };
  }

  id = Number(id);
  const saisonId = Number(getCurrentSeasonId());
  const cacheKey = `${PLAYER_CACHE_PREFIX}v2_${saisonId}_${id}`;

  if (!forceRefresh) {
    const cached = readPlayerCache(cacheKey, false);
    if (cached) return cached;
  }

  const infoUrl = `https://api-web.nhle.com/v1/player/${id}/landing`;
  const infoData = await getJson(infoUrl);

  if (!infoData) {
    const stale = readPlayerCache(cacheKey, true);
    if (stale) return stale;
    return { error: "Joueur introuvable" };
  }

  const prenom = infoData.firstName?.default ?? "";
  const nom = infoData.lastName?.default ?? "";
  const numero = infoData.sweaterNumber ?? "";
  const position = infoData.position ?? "";
  const headshot = infoData.headshot ?? "";
  const pays = infoData.birthCountry ?? "";

  // Lecture directe depuis featuredStats.regularSeason.subSeason
  const sub = infoData.featuredStats?.regularSeason?.subSeason ?? null;

  const buts = sub?.goals ?? 0;
  const passes = sub?.assists ?? 0;
  const points = sub?.points ?? 0;

  let arrets = null;
  let tirsRecus = null;
  let pourcentage = null;
  let butsEncaisses = null;
  let blanchissages = null;
  let tempsDeJeu = null;

  if (position === "G" && sub) {
    tirsRecus = sub.shotsAgainst ?? null;
    butsEncaisses = sub.goalsAgainst ?? null;
    arrets =
      tirsRecus !== null && butsEncaisses !== null
        ? tirsRecus - butsEncaisses
        : null;
    pourcentage =
      sub.savePctg !== undefined
        ? (sub.savePctg * 100).toFixed(2)
        : tirsRecus > 0 && butsEncaisses !== null
          ? ((1 - butsEncaisses / tirsRecus) * 100).toFixed(2)
          : null;
    blanchissages = sub.shutouts ?? null;
    tempsDeJeu = sub.timeOnIce ? Math.round(sub.timeOnIce / 60) : null;
  }

  const result = {
    id,
    prenom,
    nom,
    numero,
    position,
    headshot,
    pays,
    buts,
    passes,
    points,
    arrets,
    tirsRecus,
    pourcentage,
    butsEncaisses,
    blanchissages,
    tempsDeJeu,
  };

  savePlayerCache(cacheKey, result);
  return result;
}

document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");

  const container = document.getElementById("statistiques");

  if (!id) {
    container.innerHTML = "<p>ID joueur manquant.</p>";
    return;
  }

  async function renderPlayer({ forceRefresh = false } = {}) {
    container.innerHTML = `
      <div class="carte-joueur">
        <p>Chargement...</p>
      </div>
    `;

    const joueur = await getInfosJoueur(id, { forceRefresh });

    if (joueur.error) {
      container.innerHTML = `
        <p>${joueur.error}</p>
        <button type="button" class="retry-btn">Réessayer</button>
      `;
      container.querySelector(".retry-btn")?.addEventListener("click", () => {
        renderPlayer({ forceRefresh: true });
      });
      return;
    }

    const roleMap = {
      R: "Ailier droit",
      L: "Ailier gauche",
      C: "Centre",
      D: "Défenseur",
      G: "Gardien",
    };
    const role = roleMap[joueur.position] || "Inconnu";

    container.innerHTML = `
      <div class="carte-joueur">
        <img src="${joueur.headshot}" class="photo-joueur">
        <h2>${joueur.prenom} ${joueur.nom}</h2>
        <p class="numero">#${joueur.numero} — ${role}</p>
        <p>Pays : ${joueur.pays}</p>
        <hr>

        <ul>
          <li><strong>Buts :</strong> ${joueur.buts}</li>
          <li><strong>Passes :</strong> ${joueur.passes}</li>
          <li><strong>Points :</strong> ${joueur.points}</li>
        </ul>

        ${
          joueur.position === "G"
            ? `
              <hr>
              <ul>
                <li><strong>Arrêts :</strong> ${joueur.arrets ?? "-"}</li>
                <li><strong>Tirs reçus :</strong> ${joueur.tirsRecus ?? "-"}</li>
                <li><strong>% Arrêts :</strong> ${joueur.pourcentage ? `${joueur.pourcentage}%` : "-"}</li>
                <li><strong>Buts encaissés :</strong> ${joueur.butsEncaisses ?? "-"}</li>
                <li><strong>Blanchissages :</strong> ${joueur.blanchissages ?? "-"}</li>
                <li><strong>Temps de jeu :</strong> ${joueur.tempsDeJeu !== null ? `${joueur.tempsDeJeu} min` : "-"}</li>
              </ul>
            `
            : ""
        }
      </div>
    `;
  }

  await renderPlayer();
});