// server_local.js
// Executar: npm i express cors && node server_local.js
// Estrutura esperada:
//   server_local.js
//   cartelas.json
//   public/
//     index.html
//     app.js

const fs = require("fs");
const os = require("os");
const path = require("path");
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ---- Servir o HTML/JS ----
const PUBLIC_DIR = path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR));

// ---- Config ----
const DATA_PATH = path.join(__dirname, "cartelas.json");
const VALID_MIN = 1;
const VALID_MAX = 75;

// ---- Helpers de arquivo ----
function loadRaw() {
    const raw = fs.readFileSync(DATA_PATH, "utf-8");
    return JSON.parse(raw);
}
function saveRaw(data) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8");
}

// ---- Conversão de cartela para objetos internos ----
function toCardObjects(arr) {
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

// ---- Métricas / vitórias ----
function isMarked(cell, isCenterFree, r, c) {
    if (r === 2 && c === 2 && isCenterFree) return true; // FREE conta como marcado
    return cell === null; // marcado = null
}
function countMissingForFull(card) {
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

    for (let r = 0; r < 5; r++) {
        let all = true;
        for (let c = 0; c < 5; c++) {
            if (!isMarked(card.grid[r][c], card.hasFreeCenter, r, c)) { all = false; break; }
        }
        if (all) rows.push(r);
    }
    for (let cIdx = 0; cIdx < 5; cIdx++) {
        let all = true;
        for (let r = 0; r < 5; r++) {
            if (!isMarked(card.grid[r][cIdx], card.hasFreeCenter, r, cIdx)) { all = false; break; }
        }
        if (all) cols.push(cIdx);
    }

    let full = true;
    for (let r = 0; r < 5 && full; r++) {
        for (let cIdx = 0; cIdx < 5; cIdx++) {
            if (!isMarked(card.grid[r][cIdx], card.hasFreeCenter, r, cIdx)) { full = false; break; }
        }
    }
    return { rows, cols, full };
}

// ---- Rotas da API ----
app.get("/cartelas", (req, res) => {
    try {
        const raw = loadRaw();
        const cards = toCardObjects(raw);

        let bestId = null;
        let bestMissing = Infinity;
        const status = cards.map(card => {
            const missing = countMissingForFull(card);
            if (missing < bestMissing) { bestMissing = missing; bestId = card.id; }
            const wins = checkWins(card);
            return { id: card.id, wins, missing };
        });

        res.json({
            ok: true,
            bestCard: bestId != null ? { id: bestId, missing: bestMissing } : null,
            cartelas: raw,
            statusPerCard: status,
        });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
});

app.post("/pedra", (req, res) => {
    try {
        const numero = Number(req.body?.numero);
        if (!Number.isInteger(numero) || numero < VALID_MIN || numero > VALID_MAX) {
            return res.status(400).json({ ok: false, error: `Número inválido. Informe um inteiro entre ${VALID_MIN} e ${VALID_MAX}.` });
        }

        const raw = loadRaw();
        const cards = toCardObjects(raw);

        const foundIn = [];
        for (const card of cards) {
            let found = false;
            for (let r = 0; r < 5; r++) {
                for (let cIdx = 0; cIdx < 5; cIdx++) {
                    if (r === 2 && cIdx === 2 && card.hasFreeCenter) continue; // FREE
                    const val = card.grid[r][cIdx];
                    if (typeof val === "number" && val === numero) {
                        card.grid[r][cIdx] = null;
                        found = true;
                    }
                }
            }
            if (found) foundIn.push(card.id);
        }

        const updated = fromCardObjects(cards);
        saveRaw(updated);

        let bestId = null;
        let bestMissing = Infinity;
        const status = cards.map(card => {
            const missing = countMissingForFull(card);
            if (missing < bestMissing) { bestMissing = missing; bestId = card.id; }
            const wins = checkWins(card);
            return { id: card.id, wins, missing };
        });

        res.json({
            ok: true,
            numero,
            foundIn,
            bestCard: bestId != null ? { id: bestId, missing: bestMissing } : null,
            cartelas: updated,
            statusPerCard: status,
            message: foundIn.length
                ? `Pedra ${numero} marcada em ${foundIn.length} cartela(s)`
                : `Pedra ${numero} não encontrada em nenhuma cartela`,
        });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
});

// Opcional: reset visual (transforma null em "-"; mantém "FREE")
app.post("/reset", (req, res) => {
    try {
        const raw = loadRaw();
        const cards = toCardObjects(raw);

        for (const card of cards) {
            for (let r = 0; r < 5; r++) {
                for (let cIdx = 0; cIdx < 5; cIdx++) {
                    if (card.grid[r][cIdx] === null) {
                        card.grid[r][cIdx] = "-";
                    }
                }
            }
            if (card.hasFreeCenter) card.grid[2][2] = "FREE";
        }

        const updated = fromCardObjects(cards);
        saveRaw(updated);
        res.json({ ok: true, message: "Reset executado (null -> '-')", cartelas: updated });
    } catch (e) {
        res.status(500).json({ ok: false, error: e.message });
    }
});

// ---- Rota para adicionar nova cartela ----
app.post("/add_cartela", (req, res) => {
    try {
        const newCartela = req.body;

        // Validação básica no servidor
        if (!newCartela || !newCartela.cartela || !newCartela.numeros) {
            return res.status(400).json({ ok: false, error: "Dados da cartela incompletos." });
        }

        // Carrega as cartelas existentes
        let cartelas = [];
        if (fs.existsSync(DATA_PATH)) {
            cartelas = loadRaw();
        }

        // Verifica se o ID da cartela já existe
        if (cartelas.some(c => c.cartela === newCartela.cartela)) {
            return res.status(409).json({ ok: false, error: `A cartela com o número ${newCartela.cartela} já existe.` });
        }

        // Adiciona a nova cartela ao array
        cartelas.push(newCartela);

        // Salva o array atualizado de volta no arquivo
        saveRaw(cartelas);

        return res.status(201).json({ ok: true, message: "Cartela adicionada.", addedId: newCartela.cartela });

    } catch (e) {
        console.error("Erro ao adicionar cartela:", e);
        return res.status(500).json({ ok: false, error: "Erro interno do servidor ao salvar a cartela." });
    }
});

// ---- Start ----
const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0"; // acessível na rede local

app.listen(PORT, HOST, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
    const lanIPs = getLANIPs();
    if (lanIPs.length) {
        console.log("Acesse na rede local:");
        lanIPs.forEach(ip => console.log(`  -> http://${ip}:${PORT}`));
    }
});

function getLANIPs() {
    const nets = os.networkInterfaces();
    const addrs = [];
    for (const name of Object.keys(nets)) {
        for (const net of nets[name] || []) {
            if (net.family === "IPv4" && !net.internal) addrs.push(net.address);
        }
    }
    return addrs;
}
