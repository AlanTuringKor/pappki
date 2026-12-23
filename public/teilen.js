const f = document.getElementById("tm");
f?.addEventListener("submit", async (e) => {
  e.preventDefault(); const s = f.querySelector("[role=status]"), b = f.querySelector("button"); b.disabled = true;
  try { const r = await fetch("/teil-melden", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: f.dataset.id, grund: f.grund.value, notiz: f.notiz.value }) }); s.textContent = r.ok ? "Danke. Der Betreiber sieht sich das an." : "Das hat nicht geklappt. Versuch es noch mal."; b.disabled = r.ok; } catch { s.textContent = "Keine Verbindung. Versuch es noch mal."; b.disabled = false; }
});
