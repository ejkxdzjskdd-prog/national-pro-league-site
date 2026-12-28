// La clé "publishable" est publique : la sécurité vient des règles de la base
const db = supabase.createClient("https://uvwicpqcnwefjshgggmp.supabase.co", "sb_publishable_3idI_caP6PetDk9ZAuMhvQ_FFeEYR7n");
const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const alerte = e => alert("Erreur : " + (e.message || e));
const COMPETS = ["L1", "L2", "National Cup"];
let lignes = [], moi = null;

/* ---------- Classements ---------- */
// Date du jour à Paris, qui fixe la semaine du match
const aujourdhui = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
function lundi(date) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
async function charger() {
  lignes = [];
  for (let i = 0; ; i += 1000) {
    const lot = ok(await db.from("stats")
      .select("joueur,poste,note,buts,passes,matchs!inner(joue_le,competition,valide,clubs(nom))")
      .eq("matchs.valide", true).order("id").range(i, i + 999));
    lignes.push(...lot);
    if (lot.length < 1000) break;
  }
  const semaines = [...new Set(lignes.map(l => lundi(l.matchs.joue_le)))].sort().reverse();
  $("semaine").innerHTML = semaines.map(x => `<option value="${x}">Semaine du ${x.split("-").reverse().join("/")}</option>`).join("");
  afficher();
}
function ligne(poste) {
  const p = poste.toUpperCase();
  if (p === "G" || p === "GB") return "G";
  if (p.startsWith("M")) return "MIL";
  if (p.startsWith("D")) return "DEF";
  return "ATT";
}
function afficher() {
  const semaine = $("periode").value === "semaine";
  $("semaine").hidden = !semaine;
  const joueurs = {};
  for (const l of lignes) {
    if (semaine && lundi(l.matchs.joue_le) !== $("semaine").value) continue;
    if ($("compet").value && l.matchs.competition !== $("compet").value) continue;
    const club = l.matchs.clubs?.nom || "?";
    const j = joueurs[l.joueur + "|" + club] ||= { nom: l.joueur, club, m: 0, buts: 0, passes: 0, total: 0, postes: {} };
    j.m++; j.buts += l.buts; j.passes += l.passes; j.total += Number(l.note);
    const z = ligne(l.poste); j.postes[z] = (j.postes[z] || 0) + 1;
  }
  const tous = Object.values(joueurs);
  tous.forEach(j => { j.note = j.total / j.m; j.zone = Object.keys(j.postes).sort((a, b) => j.postes[b] - j.postes[a])[0]; });
  if (!tous.length) return $("resultats").innerHTML = '<div class="card">Aucun match validé pour le moment.</div>';
  const parNote = (a, b) => b.note - a.note;
  const reguliers = tous.filter(j => j.m >= 2).sort(parNote);
  const bloc = (titre, liste, col, val) => `<div class="card scroll"><h3>${titre}</h3>` + (liste.length
    ? `<table><tr><th>#</th><th>Joueur</th><th>Équipe</th><th>${col}</th></tr>` + liste.map((j, i) =>
      `<tr><td>${i + 1}</td><td>${esc(j.nom)}</td><td>${esc(j.club)}</td><td>${val(j)}</td></tr>`).join("") + "</table>"
    : "<p>Pas encore assez de matchs.</p>") + "</div>";
  const totw = [["ATT", 2], ["MIL", 5], ["DEF", 3], ["G", 1]].flatMap(([z, n]) => reguliers.filter(j => j.zone === z).slice(0, n));
  $("resultats").innerHTML =
    bloc("Buteurs", tous.filter(j => j.buts).sort((a, b) => b.buts - a.buts || parNote(a, b)).slice(0, 20), "Buts", j => j.buts) +
    bloc("Passeurs", tous.filter(j => j.passes).sort((a, b) => b.passes - a.passes || parNote(a, b)).slice(0, 20), "Passes", j => j.passes) +
    bloc("Gardiens (2 matchs min.)", reguliers.filter(j => j.zone === "G").slice(0, 10), "Note", j => j.note.toFixed(2)) +
    bloc((semaine ? "TOTW" : "Équipe type") + " en 3-5-2 (2 matchs min.)", totw, "Note", j => `${j.note.toFixed(2)} (${j.zone})`);
}
["periode", "semaine", "compet"].forEach(id => $(id).onchange = afficher);

/* ---------- Lecture d'une capture ---------- */
// Découpe une zone et la passe en texte noir sur fond blanc
function zone(img, x, y, w, h) {
  const c = document.createElement("canvas"), k = 80 / h, m = 20;
  c.width = w * k + 2 * m; c.height = 80 + 2 * m;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, x, y, w, h, m, m, w * k, 80);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = Math.max(p[i], p[i + 1], p[i + 2]) > 145 ? 0 : 255;
  g.putImageData(d, 0, 0);
  return c;
}
// Recadre autour d'un chiffre isolé, bien mieux lu ainsi
function serrer(c) {
  const p = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let i = 0; i < p.length; i += 4) if (!p[i]) {
    const x = i / 4 % c.width, y = Math.floor(i / 4 / c.width);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return c;
  const o = document.createElement("canvas"), w = x1 - x0 + 1, h = y1 - y0 + 1, W = Math.max(1, Math.round(w * 48 / h));
  o.width = W + 60; o.height = 96;
  const g = o.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, o.width, o.height);
  g.drawImage(c, x0, y0, w, h, 30, 24, W, 48);
  return o;
}
async function lireCapture(fichier, suivi) {
  const img = await createImageBitmap(fichier), W = img.width, H = img.height;
  const worker = await Tesseract.createWorker("fra");
  const lire = async (z, permis = "", mode = "7") => {
    await worker.setParameters({ tessedit_pageseg_mode: mode, tessedit_char_whitelist: permis });
    return (await worker.recognize(z)).data.text.trim();
  };
  const joueurs = [];
  try {
    for (let i = 0; i < 11; i++) {
      suivi(`Lecture du joueur ${i + 1}/11…`);
      const h = W * 0.019, y = H * 0.35 + i * W * 0.02553 - h / 2;
      const cellule = (a, b) => zone(img, W * a, y, W * (b - a), h);
      const joueur = await lire(cellule(0.090, 0.205));
      if (!joueur) continue;
      joueurs.push({
        poste: await lire(cellule(0.036, 0.075), "ABCDGMOTU"),
        joueur: joueur.replace(/\|/g, "").trim(),
        note: (await lire(cellule(0.215, 0.248), "0123456789,")).replace(",", "."),
        buts: await lire(serrer(cellule(0.262, 0.284)), "0123456789", "10") || "0",
        passes: await lire(serrer(cellule(0.303, 0.325)), "0123456789", "10") || "0"
      });
    }
  } finally { await worker.terminate(); }
  return joueurs;
}

/* ---------- Espace GM ---------- */
async function espaceGM() {
  moi = (await db.auth.getSession()).data.session?.user || null;
  if (!moi) {
    $("compte").innerHTML = '<p>Connecte-toi pour créer ton club et envoyer tes matchs.</p><button id="entrer">Se connecter avec Discord</button>';
    $("entrer").onclick = async () => { try { ok(await db.auth.signInWithOAuth({ provider: "discord", options: { redirectTo: location.origin } })); } catch (e) { alerte(e); } };
    return;
  }
  $("compte").innerHTML = `Connecté : <b>${esc(moi.user_metadata.full_name || moi.user_metadata.name)}</b> <button id="sortir">Se déconnecter</button>`;
  $("sortir").onclick = async () => { await db.auth.signOut(); location.reload(); };
  const clubs = ok(await db.from("clubs").select("*").eq("gm", moi.id).order("id"));
  const valides = clubs.filter(c => c.valide);
  $("espace").innerHTML =
    `<div class="card"><h3>Mes clubs</h3>${clubs.map(c => `<p>${esc(c.nom)} : ${c.valide ? "validé" : "en attente de validation"}</p>`).join("")}
      <input class="champ" id="nomclub" placeholder="Nom du club"><button id="creer">Créer mon club</button></div>` +
    (valides.length ? `<div class="card"><h3>Envoyer un match</h3>
      <select class="champ" id="mclub">${valides.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join("")}</select>
      <select class="champ" id="mcompet">${COMPETS.map(c => `<option>${c}</option>`).join("")}</select>
      <input class="champ" id="madv" placeholder="Adversaire">
      <p>Semaine attribuée automatiquement : celle du ${lundi(aujourdhui()).split("-").reverse().join("/")}</p>
      <input class="champ" id="mimg" type="file" accept="image/*">
      <p id="suivi"></p><div id="saisie" class="scroll"></div></div>` : "");
  $("creer").onclick = async () => {
    const nom = $("nomclub").value.trim();
    if (!nom) return;
    try { ok(await db.from("clubs").insert({ nom })); await espaceGM(); } catch (e) { alerte(e); }
  };
  if (valides.length) $("mimg").onchange = preparer;
  if (ok(await db.rpc("est_fondateur"))) await espaceFondateur();
}
async function preparer() {
  const fichier = $("mimg").files[0];
  if (!fichier) return;
  let joueurs = [];
  try { joueurs = await lireCapture(fichier, t => $("suivi").textContent = t); }
  catch (e) { alerte(e); }
  $("suivi").textContent = "Vérifie et corrige chaque ligne avant d'envoyer, surtout les buts et les passes.";
  while (joueurs.length < 11) joueurs.push({});
  const cles = ["poste", "joueur", "note", "buts", "passes"];
  $("saisie").innerHTML = "<table><tr><th>Poste</th><th>Nom</th><th>Note</th><th>Buts</th><th>PD</th></tr>" +
    joueurs.map(j => "<tr>" + cles.map(k => `<td><input data-k="${k}" value="${esc(j[k])}"></td>`).join("") + "</tr>").join("") +
    '</table><button id="envoyer">Envoyer le match</button>';
  $("envoyer").onclick = () => envoyer(fichier);
}
async function envoyer(fichier) {
  const stats = [...$("saisie").querySelectorAll("tr")].slice(1)
    .map(tr => Object.fromEntries([...tr.querySelectorAll("input")].map(i => [i.dataset.k, i.value.trim()])))
    .filter(s => s.joueur);
  const faux = stats.find(s => !s.poste || s.note === "" || !(Number(s.note.replace(",", ".")) <= 10) || !/^\d+$/.test(s.buts) || !/^\d+$/.test(s.passes));
  if (!$("madv").value.trim()) return alert("Indique l'adversaire.");
  if (!stats.length || faux) return alert("Vérifie la ligne : " + (faux?.joueur || "aucun joueur"));
  $("envoyer").disabled = true;
  try {
    const chemin = `${moi.id}/${Date.now()}`;
    ok(await db.storage.from("captures").upload(chemin, fichier));
    const match = ok(await db.from("matchs").insert({ club_id: $("mclub").value, competition: $("mcompet").value,
      adversaire: $("madv").value.trim(), joue_le: aujourdhui(), capture: chemin }).select().single());
    ok(await db.from("stats").insert(stats.map(s => ({ ...s, note: s.note.replace(",", "."), match_id: match.id }))));
    $("saisie").innerHTML = ""; $("mimg").value = "";
    $("suivi").textContent = "Match envoyé, en attente de validation.";
    await espaceGM();
  } catch (e) { alerte(e); $("envoyer") && ($("envoyer").disabled = false); }
}

/* ---------- Espace Fondateur ---------- */
async function espaceFondateur() {
  const clubs = ok(await db.from("clubs").select("*").eq("valide", false));
  const matchs = ok(await db.from("matchs").select("*,clubs(nom),stats(*)").eq("valide", false).order("id"));
  let html = '<h2>Fondateur</h2><div class="card"><h3>Clubs à valider</h3>' +
    (clubs.map(c => `<p>${esc(c.nom)} <button data-club="${c.id}">Valider</button></p>`).join("") || "<p>Aucun.</p>") + "</div>";
  for (const m of matchs) {
    const url = m.capture ? (await db.storage.from("captures").createSignedUrl(m.capture, 3600)).data?.signedUrl : null;
    html += `<div class="card scroll"><h3>${esc(m.clubs?.nom)} contre ${esc(m.adversaire)}</h3><p>${esc(m.competition)}, ${esc(m.joue_le)}</p>` +
      (url ? `<img class="capture" src="${esc(url)}" alt="Capture du match">` : "") +
      "<table><tr><th>Poste</th><th>Nom</th><th>Note</th><th>Buts</th><th>PD</th></tr>" +
      m.stats.map(s => `<tr><td>${esc(s.poste)}</td><td>${esc(s.joueur)}</td><td>${s.note}</td><td>${s.buts}</td><td>${s.passes}</td></tr>`).join("") +
      `</table><button data-ok="${m.id}">Valider</button> <button data-non="${m.id}">Refuser</button></div>`;
  }
  $("fondateur").innerHTML = html;
  $("fondateur").querySelectorAll("button").forEach(b => b.onclick = async () => {
    try {
      const d = b.dataset;
      if (d.club) ok(await db.from("clubs").update({ valide: true }).eq("id", d.club));
      else {
        if (d.non && !confirm("Refuser et supprimer ce match ?")) return;
        const m = matchs.find(x => x.id == (d.ok || d.non));
        if (d.ok) ok(await db.from("matchs").update({ valide: true, capture: null }).eq("id", m.id));
        else ok(await db.from("matchs").delete().eq("id", m.id));
        if (m.capture) ok(await db.storage.from("captures").remove([m.capture]));
      }
      await espaceGM(); await charger();
    } catch (e) { alerte(e); }
  });
}

charger().catch(() => $("resultats").innerHTML = '<div class="card">Classements indisponibles pour le moment.</div>');
espaceGM().catch(e => $("compte").textContent = "Erreur : " + e.message);
