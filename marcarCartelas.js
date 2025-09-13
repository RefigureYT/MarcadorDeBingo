// marcarCartelas.js
// Executar: node marcarCartelas.js
// Pré-requisito: arquivo "cartelas.json" no mesmo formato que você gera

const fs = require("fs");
const prompt = require("prompt-sync")({ sigint: true });

// ====== Configuração de UI ======
const CARDS_PER_ROW = 3; // quantas cartelas lado a lado
const CELL_PAD = 3;      // alinhamento visual das células
const VALID_MIN = 1;
const VALID_MAX = 75;

// ====== Cores (ANSI) - sem dependências ======
const COLOR = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[37m",
    bgGreen: "\x1b[42m",
    bgMagenta: "\x1b[45m",
    bgYellow: "\x1b[43m",
};
const c = {
    bold: (s) => COLOR.bold + s + COLOR.reset,
    green: (s) => COLOR.green + s + COLOR.reset,
    yellow: (s) => COLOR.yellow + s + COLOR.reset,
    cyan: (s) => COLOR.cyan + s + COLOR.reset,
    magenta: (s) => COLOR.magenta + s + COLOR.reset,
    red: (s) => COLOR.red + s + COLOR.reset,
    winLine: (s) => COLOR.bgGreen + COLOR.bold + s + COLOR.reset,
    winFull: (s) => COLOR.bgMagenta + COLOR.bold + s + COLOR.reset,
    info: (s) => COLOR.cyan + s + COLOR.reset,
    warn: (s) => COLOR.yellow + s + COLOR.reset,
};

// ====== Carregamento e normalização ======
function loadCartelas(path = "cartelas.json") {
    const raw = fs.readFileSync(path, "utf-8");
    const arr = JSON.parse(raw);

    const cartelas = arr.map(ca => {
        const linhas = [
            ca.numeros.linha_1,
            ca.numeros.linha_2,
            ca.numeros.linha_3,
            ca.numeros.linha_4,
            ca.numeros.linha_5,
        ];
        const grid = linhas.map(row => row.slice());
        const hasFreeCenter = String(grid[2][2]).toUpperCase() === "FREE";

        // estado para evitar repetir avisos
        return {
            id: ca.cartela,
            colunas: ca.colunas || ["B", "I", "N", "G", "O"],
            grid,                 // 5x5 (números e possivelmente "FREE")
            hasFreeCenter,        // FREE no centro?
            announced: {          // para evitar avisos duplicados
                rows: new Set(),    // índices 0..4
                cols: new Set(),    // índices 0..4
                full: false,
            },
        };
    });

    return cartelas;
}

// ====== Lógica de marcação / vitórias ======
function isMarked(card, r, col, calledNumbers) {
    const isCenter = (r === 2 && col === 2);
    if (isCenter && card.hasFreeCenter) return true; // FREE conta como marcado
    const val = card.grid[r][col];
    if (isNaN(val)) return false;
    return calledNumbers.has(Number(val));
}

function checkWins(card, calledNumbers) {
    const completedRows = [];
    const completedCols = [];

    // linhas
    for (let r = 0; r < 5; r++) {
        let all = true;
        for (let col = 0; col < 5; col++) {
            if (!isMarked(card, r, col, calledNumbers)) { all = false; break; }
        }
        if (all) completedRows.push(r);
    }

    // colunas
    for (let col = 0; col < 5; col++) {
        let all = true;
        for (let r = 0; r < 5; r++) {
            if (!isMarked(card, r, col, calledNumbers)) { all = false; break; }
        }
        if (all) completedCols.push(col);
    }

    // cartela cheia
    let full = true;
    for (let r = 0; r < 5 && full; r++) {
        for (let col = 0; col < 5; col++) {
            if (!isMarked(card, r, col, calledNumbers)) { full = false; break; }
        }
    }

    return { completedRows, completedCols, full };
}

function getBestCard(cartelas, calledNumbers) {
    let bestId = null;
    let bestMissing = Infinity;

    for (const card of cartelas) {
        let missing = 0;
        for (let r = 0; r < 5; r++) {
            for (let col = 0; col < 5; col++) {
                if (!isMarked(card, r, col, calledNumbers)) missing++;
            }
        }
        if (missing < bestMissing) {
            bestMissing = missing;
            bestId = card.id;
        }
    }
    return { bestId, bestMissing };
}

// ====== Renderização ======
function renderCartelas(cartelas, calledNumbers, lastNumber) {
    const blocks = chunk(cartelas, CARDS_PER_ROW);
    const headerLine = "[  B ,  I ,  N ,  G ,  O ]";

    let out = [];
    out.push(c.bold("CARTELAS IDENTIFICADAS:\n"));

    blocks.forEach(block => {
        // Linha com Nº
        out.push(joinSideBySide(block.map(card => padBox(`[ Nº: ${card.id} ]`))));

        // Cabeçalho
        out.push(joinSideBySide(block.map(() => headerLine)));

        // 5 linhas de conteúdo
        for (let r = 0; r < 5; r++) {
            const rows = block.map(card => {
                const row = card.grid[r].map((val, colIdx) => {
                    const marked = isMarked(card, r, colIdx, calledNumbers);
                    const cell = marked ? "X" : val;
                    const str = String(cell).padStart(CELL_PAD, " ");
                    return marked ? c.green(str) : str;
                });
                return `[ ${row.join(", ")} ]`;
            });
            out.push(joinSideBySide(rows));
        }
        out.push(""); // espaço entre blocos
    });

    // Painel de status
    const history = Array.from(calledNumbers).sort((a, b) => a - b);
    out.push(c.bold("STATUS:"));
    out.push(`Última pedra cantada: ${c.cyan(lastNumber ?? "-")}`);
    out.push(`Pedras já cantadas (${history.length}): ${history.join(", ") || "-"}`);

    const { bestId, bestMissing } = getBestCard(cartelas, calledNumbers);
    if (bestId != null) {
        out.push(`Melhor cartela: ${c.yellow(String(bestId))}`);
        out.push(`Faltam ${c.yellow(String(bestMissing))} pedras para cartela cheia`);
    }

    return out.join("\n");
}

// ====== Utilitários ======
function chunk(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
}

function joinSideBySide(blockStrings) {
    if (blockStrings.every(s => typeof s === "string" && !s.includes("\n"))) {
        return blockStrings.join("   ");
    }
    const splitBlocks = blockStrings.map(s => String(s).split("\n"));
    const maxLines = Math.max(...splitBlocks.map(b => b.length));
    const padded = splitBlocks.map(lines => {
        const copy = lines.slice();
        while (copy.length < maxLines) copy.push("");
        return copy;
    });

    const out = [];
    for (let i = 0; i < maxLines; i++) {
        out.push(padded.map(b => b[i]).join("   "));
    }
    return out.join("\n");
}

function padBox(s) { return s; }

// ====== Loop principal ======
function main() {
    let cartelas;
    try {
        cartelas = loadCartelas("cartelas.json");
    } catch (e) {
        console.error(c.red("Erro ao ler 'cartelas.json': ") + e.message);
        process.exit(1);
    }

    const calledNumbers = new Set();
    let lastNumber = null;

    while (true) {
        console.clear();
        console.log(renderCartelas(cartelas, calledNumbers, lastNumber));
        console.log(
            "\n" +
            "Digite a pedra cantada (1-75).\n" +
            "Comandos: 'q' para sair, 'limpar' para resetar histórico."
        );

        const input = prompt("Digite a pedra cantada: ").trim().toLowerCase();

        if (input === "q" || input === "sair") {
            console.log(c.info("Encerrando..."));
            break;
        }
        if (input === "limpar" || input === "reset") {
            calledNumbers.clear();
            lastNumber = null;
            // reset dos avisos anunciados
            for (const card of cartelas) {
                card.announced.rows.clear();
                card.announced.cols.clear();
                card.announced.full = false;
            }
            continue;
        }

        const n = Number(input);
        const isInt = Number.isInteger(n);
        if (!isInt || n < VALID_MIN || n > VALID_MAX) {
            console.log(c.warn(`Valor inválido. Digite um inteiro entre ${VALID_MIN} e ${VALID_MAX}.`));
            prompt("Pressione Enter para continuar...");
            continue;
        }

        if (calledNumbers.has(n)) {
            lastNumber = n;
            console.log(c.warn(`Pedra ${n} já havia sido cantada.`));
            prompt("Pressione Enter para continuar...");
            continue;
        }

        // Marca nova pedra
        calledNumbers.add(n);
        lastNumber = n;

        // Em quais cartelas caiu?
        const foundIn = [];
        for (const card of cartelas) {
            outer: for (let r = 0; r < 5; r++) {
                for (let col = 0; col < 5; col++) {
                    const isCenter = (r === 2 && col === 2);
                    const isFree = isCenter && card.hasFreeCenter;
                    if (isFree) continue;
                    const val = card.grid[r][col];
                    if (!isNaN(val) && Number(val) === n) {
                        foundIn.push(card.id);
                        break outer;
                    }
                }
            }
        }

        console.log(c.info(`Pedra ${n} registrada.`));
        if (foundIn.length) {
            console.log(c.info(`Pedra encontrada em ${JSON.stringify(foundIn)}.`));
        } else {
            console.log(c.warn(`Pedra não encontrada em nenhuma cartela.`));
        }

        // Verificar vitórias (linhas/colunas/cartela cheia)
        const winMessages = [];
        for (const card of cartelas) {
            const { completedRows, completedCols, full } = checkWins(card, calledNumbers);

            // Novas linhas completas
            for (const r of completedRows) {
                if (!card.announced.rows.has(r)) {
                    card.announced.rows.add(r);
                    winMessages.push(c.winLine(`Cartela ${card.id}: LINHA ${r + 1} COMPLETA!`));
                }
            }

            // Novas colunas completas
            for (const col of completedCols) {
                if (!card.announced.cols.has(col)) {
                    card.announced.cols.add(col);
                    // Nome da coluna BINGO (0..4 -> B,I,N,G,O)
                    const colName = (card.colunas?.[col] ?? ["B", "I", "N", "G", "O"][col]);
                    winMessages.push(c.winLine(`Cartela ${card.id}: COLUNA ${colName} COMPLETA!`));
                }
            }

            // Cartela cheia
            if (full && !card.announced.full) {
                card.announced.full = true;
                winMessages.push(c.winFull(`CARTELA ${card.id}: CARTELA CHEIA!!! 🏆`));
            }
        }

        if (winMessages.length) {
            console.log("");
            for (const msg of winMessages) console.log(msg);
        }

        prompt("\nPressione Enter para continuar...");
    }
}

main();
