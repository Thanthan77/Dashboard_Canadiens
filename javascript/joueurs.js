import { getJoueursCanadiens } from "./utils/joueurs_get.js";

document.addEventListener("DOMContentLoaded", () => {
  const container = document.getElementById("joueurs");

  loadAndDisplayPlayers();

  async function loadAndDisplayPlayers({ forceRefresh = false } = {}) {
    showLoading();

    try {
      const joueurs = await getJoueursCanadiens({ forceRefresh });

      if (!Array.isArray(joueurs)) {
        throw new Error("Structure de données invalide");
      }

      displayPlayers(joueurs);
    } catch (error) {
      console.error("Erreur lors du chargement des joueurs :", error);
      showMessage(`Erreur : ${error.message}`, "error");
    }
  }

  function displayPlayers(joueurs) {
    container.innerHTML = "";

    if (joueurs.length === 0) {
      showMessage("Aucun joueur trouvé.", "info");
      return;
    }

    joueurs.forEach((joueur) => {
      const card = document.createElement("div");
      card.className = "joueur-card";

      const prenom = joueur.prenom || "";
      const nom = joueur.nom || "";
      const numero = joueur.numero !== undefined ? joueur.numero : "";
      const id = joueur.id;

      card.innerHTML = `
        <div class="nom">${prenom} ${nom}</div>
        <div class="numero">#${numero}</div>
      `;

      if (id !== undefined && id !== null && id !== "") {
        card.addEventListener("click", () => {
          window.location.href = `statistiqueJoueur.html?id=${encodeURIComponent(id)}`;
        });
      }

      container.appendChild(card);
    });
  }

  function showLoading() {
    container.innerHTML = `
      <div class="loading-state">
        <div class="spinner"></div>
        <p>Chargement des joueurs...</p>
      </div>
    `;
  }

  function showMessage(message, type = "info") {
    const icon =
      type === "error" ? "Erreur" : type === "info" ? "Information" : "Succès";

    container.innerHTML = `
      <div class="message ${type}">
        <div class="message-icon">${icon}</div>
        <div class="message-content">
          <h3>${type === "error" ? "Erreur" : "Information"}</h3>
          <p>${message}</p>
          ${type === "error" ? '<button type="button" class="retry-btn">Réessayer</button>' : ""}
        </div>
      </div>
    `;

    const retryBtn = container.querySelector(".retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        loadAndDisplayPlayers({ forceRefresh: true });
      });
    }
  }
});