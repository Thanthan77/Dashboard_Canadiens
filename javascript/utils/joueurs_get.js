const ROSTER_CACHE_KEY = "mtl_roster_cache_v1";
const ROSTER_TTL_MS = 12 * 60 * 60 * 1000; // 12 heures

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

function readRosterCache(allowExpired = false) {
  try {
    const raw = localStorage.getItem(ROSTER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.data)) return null;
    const isFresh = Date.now() - parsed.timestamp < ROSTER_TTL_MS;
    return isFresh || allowExpired ? parsed.data : null;
  } catch {
    return null;
  }
}

function saveRosterCache(joueurs) {
  try {
    localStorage.setItem(
      ROSTER_CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), data: joueurs })
    );
  } catch (e) {
    console.warn("Impossible de sauvegarder le cache :", e);
  }
}

async function getInfosJoueur(id) {
  if (!id || isNaN(id)) {
    return { error: "ID joueur invalide" };
  }

  id = Number(id);

  // Calcul de la saison actuelle
  const now = new Date();
  const annee = now.getFullYear();
  const mois = now.getMonth() + 1;
  const saisonDebut = mois < 7 ? annee - 1 : annee;
  const saisonFin = saisonDebut + 1;
  const saisonId = Number(`${saisonDebut}${saisonFin}`);

  // Infos joueur
  const proxy = "https://proxy12.ethanqc-chea.workers.dev/?url=";
  const infoUrl = encodeURIComponent(
    `https://api-web.nhle.com/v1/player/${id}/landing`
  );
  const infoData = await getJson(proxy + infoUrl);

  if (!infoData) {
    return { error: "Joueur introuvable" };
  }

  const prenom = infoData.firstName?.default ?? "";
  const nom = infoData.lastName?.default ?? "";
  const numero = infoData.sweaterNumber ?? "";
  const position = infoData.position ?? "";
  const headshot = infoData.headshot ?? "";
  const pays = infoData.birthCountry ?? "";

  // Stats joueur
  const type = position === "G" ? "goalie" : "skater";
  const statsUrl = `https://api.nhle.com/stats/rest/en/${type}/summary?cayenneExp=playerId=${id}`;
  const statsData = await getJson(statsUrl);

  let ligne = null;
  for (const item of statsData?.data ?? []) {
    if (item.seasonId === saisonId) {
      ligne = item;
      break;
    }
  }

  // Stats communes
  const buts = ligne?.goals ?? null;
  const passes = ligne?.assists ?? null;
  const points = ligne?.points ?? null;

  // Stats gardien
  let arrets = null;
  let tirsRecus = null;
  let pourcentage = null;
  let butsEncaisses = null;
  let blanchissages = null;
  let tempsDeJeu = null;

  if (position === "G" && ligne) {
    tirsRecus = ligne.shotsAgainst ?? null;
    butsEncaisses = ligne.goalsAgainst ?? null;

    arrets =
      tirsRecus !== null && butsEncaisses !== null
        ? tirsRecus - butsEncaisses
        : null;

    pourcentage =
      tirsRecus > 0 && butsEncaisses !== null
        ? ((1 - butsEncaisses / tirsRecus) * 100).toFixed(2)
        : null;

    blanchissages = ligne.shutouts ?? null;
    tempsDeJeu = ligne.timeOnIce ? Math.round(ligne.timeOnIce / 60) : null;
  }

  return {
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
    tirs_reçus: tirsRecus,
    pourcentage_arrets: pourcentage ? `${pourcentage}%` : null,
    buts_encaissés: butsEncaisses,
    blanchissages,
    temps_de_jeu: tempsDeJeu,
  };
}

// RÉCUPÉRATION DU ROSTER (avec cache TTL + fallback)
export async function getJoueursCanadiens({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = readRosterCache(false);
    if (cached) return cached;
  }

  const saisonId = getCurrentSeasonId();
  const proxy = "https://proxy12.ethanqc-chea.workers.dev/?url=";
  const rosterUrl = encodeURIComponent(
    `https://api-web.nhle.com/v1/roster/MTL/${saisonId}`
  );
  const rosterData = await getJson(proxy + rosterUrl);

  if (!rosterData) {
    const stale = readRosterCache(true);
    if (stale) return stale;
    console.error("Roster introuvable");
    return [];
  }

  const groupes = ["forwards", "defensemen", "goalies"];
  const ids = groupes.flatMap((groupe) =>
    (rosterData[groupe] ?? []).map((j) => j.id)
  );

  const results = await Promise.all(ids.map((id) => getInfosJoueur(id)));
  const joueurs = results.filter((info) => info && !info.error);

  if (joueurs.length > 0) {
    saveRosterCache(joueurs);
  } else {
    const stale = readRosterCache(true);
    if (stale) return stale;
  }

  return joueurs;
}