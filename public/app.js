// app.js — consome a API e renderiza
const COL_NAMES = ["B", "I", "N", "G", "O"];

// Snapshot de vitórias para avisar apenas o novo
// Map<cardId, { rows:Set<number>, cols:Set<number>, full:boolean }>
const prevWins = new Map();

async function getJSON(url, opts) {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/* ---------- UI helpers ---------- */
function showToast(kind, title, detail = "") {
    // kind: 'line' | 'col' | 'full'
    const cont = document.getElementById("toast-container");
    const div = document.createElement("div");
    div.className = `toast ${kind}`;
    div.innerHTML = `<strong>${title}</strong>${detail ? `<div class="small">${detail}</div>` : ""}`;
    cont.appendChild(div);
    // auto-destroy
    setTimeout(() => {
        div.style.opacity = "0";
        div.style.transform = "translateY(-6px)";
        setTimeout(() => div.remove(), 250);
    }, 4500);
}

function renderCartelas(container, cartelas) {
    container.innerHTML = "";
    cartelas.forEach(c => {
        const card = document.createElement("div");
        card.className = "card";

        const head = document.createElement("header");
        head.textContent = `Nº ${c.cartela}`;
        card.appendChild(head);

        const table = document.createElement("table");

        const thead = document.createElement("thead");
        const trh = document.createElement("tr");
        (c.colunas || COL_NAMES).forEach(h => {
            const th = document.createElement("th");
            th.textContent = h;
            trh.appendChild(th);
        });
        thead.appendChild(trh);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        const linhas = [
            c.numeros.linha_1,
            c.numeros.linha_2,
            c.numeros.linha_3,
            c.numeros.linha_4,
            c.numeros.linha_5,
        ];
        linhas.forEach(row => {
            const tr = document.createElement("tr");
            row.forEach(val => {
                const td = document.createElement("td");
                if (val === null) {
                    td.textContent = "X";
                    td.classList.add("marked");
                } else {
                    td.textContent = String(val);
                }
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);

        card.appendChild(table);
        container.appendChild(card);
    });
}

function renderStatus(msgEl, foundInEl, bestCardEl, payload, actionText) {
    msgEl.textContent = payload?.message ? `${actionText}: ${payload.message}` : actionText;
    foundInEl.textContent = payload?.foundIn ? `Encontrada nas: ${JSON.stringify(payload.foundIn)}` : "";
    bestCardEl.textContent = payload?.bestCard ? `Melhor cartela: ${payload.bestCard.id} — faltam ${payload.bestCard.missing}` : "";
}

/* ---------- vitórias ---------- */
// seta snapshot inicial/atual
function setPrevWins(statusPerCard) {
    prevWins.clear();
    statusPerCard?.forEach(s => {
        prevWins.set(s.id, {
            rows: new Set(s.wins.rows || []),
            cols: new Set(s.wins.cols || []),
            full: Boolean(s.wins.full),
        });
    });
}

// retorna mensagens agrupadas: { rows: Map<r, ids[]>, cols: Map<c, ids[]>, full: ids[] }
function detectGroupedNewWins(statusPerCard) {
    const rows = new Map(); // r -> [ids]
    const cols = new Map(); // c -> [ids]
    const full = [];

    statusPerCard?.forEach(s => {
        const before = prevWins.get(s.id) || { rows: new Set(), cols: new Set(), full: false };

        // novas linhas
        (s.wins.rows || []).forEach(r => {
            if (!before.rows.has(r)) {
                if (!rows.has(r)) rows.set(r, []);
                rows.get(r).push(s.id);
            }
        });

        // novas colunas
        (s.wins.cols || []).forEach(cIdx => {
            if (!before.cols.has(cIdx)) {
                if (!cols.has(cIdx)) cols.set(cIdx, []);
                cols.get(cIdx).push(s.id);
            }
        });

        // cartela cheia
        const nowFull = Boolean(s.wins.full);
        if (nowFull && !before.full) {
            full.push(s.id);
        }
    });

    return { rows, cols, full };
}

function pushGroupedAlerts(grouped) {
    // linhas
    for (const [r, ids] of grouped.rows.entries()) {
        const title = `Linha ${r + 1} completa`;
        const detail = `Cartela(s): ${ids.join(", ")}`;
        showToast("line", title, detail);
    }
    // colunas
    for (const [cIdx, ids] of grouped.cols.entries()) {
        const title = `Coluna ${COL_NAMES[cIdx]} completa`;
        const detail = `Cartela(s): ${ids.join(", ")}`;
        showToast("col", title, detail);
    }
    // cartela cheia
    if (grouped.full.length) {
        const title = `Cartela cheia!`;
        const detail = `Cartela(s): ${grouped.full.join(", ")}`;
        showToast("full", title, detail);
    }
}

/* ---------- fluxo ---------- */
async function carregar() {
    const msgEl = document.getElementById("msg");
    const foundInEl = document.getElementById("foundIn");
    const bestCardEl = document.getElementById("bestCard");
    const cont = document.getElementById("cartelas");

    try {
        const data = await getJSON("/cartelas");
        renderStatus(msgEl, foundInEl, bestCardEl, data, "Estado atual");
        renderCartelas(cont, data.cartelas);

        // snapshot inicial (não alerta na carga)
        setPrevWins(data.statusPerCard);

        // foco
        const input = document.getElementById("numero");
        input.value = "";
        input.focus();
    } catch (e) {
        showToast("full", "Falha ao carregar", e.message);
    }
}

async function marcar() {
    const msgEl = document.getElementById("msg");
    const foundInEl = document.getElementById("foundIn");
    const bestCardEl = document.getElementById("bestCard");
    const cont = document.getElementById("cartelas");
    const input = document.getElementById("numero");
    const numero = Number(input.value);

    if (!Number.isInteger(numero) || numero < 1 || numero > 75) {
        showToast("col", "Entrada inválida", "Informe um inteiro entre 1 e 75.");
        input.focus(); input.select();
        return;
    }

    try {
        const data = await getJSON("/pedra", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ numero })
        });

        // detectar vitórias novas
        const grouped = detectGroupedNewWins(data.statusPerCard);

        renderStatus(msgEl, foundInEl, bestCardEl, data, `Pedra ${numero}`);
        renderCartelas(cont, data.cartelas);

        // atualizar snapshot
        setPrevWins(data.statusPerCard);

        // alerts
        pushGroupedAlerts(grouped);

        // limpa e foca
        input.value = "";
        input.focus();
    } catch (e) {
        showToast("full", "Falha ao marcar", e.message);
    }
}

async function resetVisual() {
    try {
        const data = await getJSON("/reset", { method: "POST" });
        // Após reset, re-render e zera snapshot
        renderStatus(document.getElementById("msg"), document.getElementById("foundIn"), document.getElementById("bestCard"), data, "Reset");
        renderCartelas(document.getElementById("cartelas"), data.cartelas);
        setPrevWins(data.statusPerCard || []);
        showToast("col", "Reset concluído");
        const input = document.getElementById("numero");
        input.value = ""; input.focus();
    } catch (e) {
        showToast("full", "Falha no reset", e.message);
    }
}

/* eventos */
document.getElementById("btnMarcar").addEventListener("click", marcar);
document.getElementById("btnReset").addEventListener("click", resetVisual);
document.getElementById("numero").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
        ev.preventDefault();
        marcar();
    }
});

window.addEventListener("load", carregar);
