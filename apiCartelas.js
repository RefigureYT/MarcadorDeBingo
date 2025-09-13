// apiCartelas.js
// Executar: npm i express cors && node apiCartelas.js
// Requer: cartelas.json no mesmo formato que você gera (linhas 1..5)

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const DATA_PATH = path.join(__dirname, "cartelas.json");
const VALID_MIN = 1;
const VALID_MAX = 75;

function loadRaw() {
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  return JSON.parse(raw);
}

function saveRaw(data) {
  // sobrescreve o arquivo
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function toCardObjects(arr) {
  // Converte JSON de linhas em um objeto mais conveniente (grid 5x5)
  return arr.map(c => {
    const linhas = [
      c.numeros.linha_1,
      c.numeros.linha_2,
      c.numeros.linha_3,
      c.numeros.linha_4,
      c.numeros.linha_5,
    ];
    const grid = linhas.map(row => row.slice());
    const hasFreeCenter = String(grid[2][2]).toUpperCase() === "FREE";
    return {
      id: c.cartela,
      colunas: c.colunas || ["B", "I", "N", "G", "O"],
      grid, // valores: number | "FREE" | null
      hasFreeCenter
    };
  });
}

function fromCardObjects(cards) {
  // Converte de volta para o esquema original (linhas 1..5)
  return cards.map(card => ({
    cartela: card.id,
    colunas: card.colunas,
    numeros: {
      linha_1: card.grid[0],
      linha_2: card.grid[1],
      linha_3: card.grid[2],
      linha_4: card.grid[3],
      linha_5: card.grid[4],
    }
  }));
}

function isMarked(cell, isCenterFree, r, c) {
  if (r === 2 && c === 2 && isCenterFree) return true; // FREE conta como marcado
  return cell === null; // no arquivo, "marcado" = null
}

function countMissingForFull(card) {
  // Quantas casas faltam pra cartela cheia (desconsidera FREE)
  let missing = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (r === 2 && c === 2 && card.hasFreeCenter) continue;
      const cell = card.grid[r][c];
      if (cell !== null) missing++;
    }
  }
  return missing;
}

function checkWins(card) {
  const rows = [];
  const cols = [];

  // Linhas
  for (let r = 0; r < 5; r++) {
    let all = true;
    for (let c = 0; c < 5; c++) {
      if (!isMarked(card.grid[r][c], card.hasFreeCenter, r, c)) { all = false; break; }
    }
    if (all) rows.push(r);
  }
  // Colunas
  for (let cIdx = 0; cIdx < 5; cIdx++) {
    let all = true;
    for (let r = 0; r < 5; r++) {
      if (!isMarked(card.grid[r][cIdx], card.hasFreeCenter, r, cIdx)) { all = false; break; }
    }
    if (all) cols.push(cIdx);
  }

  // Cheia
  let full = true;
  for (let r = 0; r < 5 && full; r++) {
    for (let cIdx = 0; cIdx < 5; cIdx++) {
      if (!isMarked(card.grid[r][cIdx], card.hasFreeCenter, r, cIdx)) { full = false; break; }
    }
  }

  return { rows, cols, full };
}

// --------- Rotas ---------

// GET /cartelas -> retorna o arquivo atual + métricas
app.get("/cartelas", (req, res) => {
  try {
    const raw = loadRaw();
    const cards = toCardObjects(raw);

    // métricas
    let bestId = null;
    let bestMissing = Infinity;
    const status = cards.map(card => {
      const missing = countMissingForFull(card);
      if (missing < bestMissing) { bestMissing = missing; bestId = card.id; }
      const wins = checkWins(card);
      return { id: card.id, wins, missing };
    });

    return res.json({
      ok: true,
      bestCard: bestId != null ? { id: bestId, missing: bestMissing } : null,
      cartelas: raw,          // exatamente como está salvo (com nulls)
      statusPerCard: status,  // wins (rows/cols/full) + missing
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /pedra { numero: 61 } -> marca (substitui por null) e sobrescreve cartelas.json
app.post("/pedra", (req, res) => {
  try {
    const numero = Number(req.body?.numero);
    if (!Number.isInteger(numero) || numero < VALID_MIN || numero > VALID_MAX) {
      return res.status(400).json({ ok: false, error: `Número inválido. Informe um inteiro entre ${VALID_MIN} e ${VALID_MAX}.` });
    }

    const raw = loadRaw();
    const cards = toCardObjects(raw);

    // Marca substituindo por null onde houver match (FREE permanece string)
    const foundIn = [];
    for (const card of cards) {
      let found = false;
      for (let r = 0; r < 5; r++) {
        for (let cIdx = 0; cIdx < 5; cIdx++) {
          const val = card.grid[r][cIdx];
          if (r === 2 && cIdx === 2 && card.hasFreeCenter) continue; // FREE
          if (typeof val === "number" && val === numero) {
            card.grid[r][cIdx] = null;
            found = true;
          }
        }
      }
      if (found) foundIn.push(card.id);
    }

    // Salva de volta
    const updated = fromCardObjects(cards);
    saveRaw(updated);

    // Recalcula métricas para resposta
    let bestId = null;
    let bestMissing = Infinity;
    const status = cards.map(card => {
      const missing = countMissingForFull(card);
      if (missing < bestMissing) { bestMissing = missing; bestId = card.id; }
      const wins = checkWins(card);
      return { id: card.id, wins, missing };
    });

    return res.json({
      ok: true,
      numero,
      foundIn, // cartelas onde caiu a pedra
      bestCard: bestId != null ? { id: bestId, missing: bestMissing } : null,
      cartelas: updated,      // já com null onde marcou
      statusPerCard: status,
      message: foundIn.length
        ? `Pedra ${numero} marcada em ${foundIn.length} cartela(s)`
        : `Pedra ${numero} não encontrada em nenhuma cartela`,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// (Opcional) POST /reset -> remove todos os nulls (exceto mantém "FREE")
app.post("/reset", (req, res) => {
  try {
    const raw = loadRaw();
    const cards = toCardObjects(raw);

    for (const card of cards) {
      for (let r = 0; r < 5; r++) {
        for (let cIdx = 0; cIdx < 5; cIdx++) {
          if (card.grid[r][cIdx] === null) {
            // impossível reconstruir o número original sem histórico;
            // este reset só limpa nulls para "-", caso queira.
            card.grid[r][cIdx] = "-" ; // ou deixe null, ou coloque 0, sua escolha
          }
        }
      }
      // mantém "FREE" no centro se existir
      if (card.hasFreeCenter) card.grid[2][2] = "FREE";
    }

    const updated = fromCardObjects(cards);
    saveRaw(updated);

    return res.json({ ok: true, message: "Reset executado (null -> '-')", cartelas: updated });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API de Cartelas rodando em http://localhost:${PORT}`);
});
