document.addEventListener("DOMContentLoaded", () => {
    const btnSalvar = document.getElementById("btnSalvar");
    const statusMessage = document.getElementById("status-message");

    // Regras de validação para cada coluna
    const RANGES = [
        { min: 1, max: 15 },   // B
        { min: 16, max: 30 },  // I
        { min: 31, max: 45 },  // N
        { min: 46, max: 60 },  // G
        { min: 61, max: 75 }   // O
    ];

    function showStatus(message, isError = false) {
        statusMessage.textContent = message;
        statusMessage.className = isError ? 'error' : 'success';
        statusMessage.style.display = 'block';
    }

    function validateAndGetData() {
        const cartelaIdInput = document.getElementById("cartela-id");
        const cartelaId = parseInt(cartelaIdInput.value, 10);
        if (!cartelaId) {
            throw new Error("O número da cartela é obrigatório.");
        }

        const cells = document.querySelectorAll(".bingo-cell");
        const numeros = {
            linha_1: [], linha_2: [], linha_3: [], linha_4: [], linha_5: []
        };
        const allNumbers = new Set();

        // Organiza os inputs por coluna para depois montar as linhas
        const columns = [[], [], [], [], []];
        for (const cell of cells) {
            const col = parseInt(cell.dataset.col, 10);
            let value = cell.value.trim();

            // Validação do campo central
            if (cell.id === 'center-cell') {
                if (value.toUpperCase() === 'FREE') {
                    columns[col].push('FREE');
                    continue;
                }
            }

            const num = parseInt(value, 10);
            if (!value || isNaN(num)) {
                throw new Error(`Todos os campos devem ser preenchidos. Verifique a coluna ${"BINGO"[col]}.`);
            }

            // Validação de intervalo
            const range = RANGES[col];
            if (num < range.min || num > range.max) {
                throw new Error(`Número ${num} está fora do intervalo para a coluna ${"BINGO"[col]} (${range.min}-${range.max}).`);
            }

            // Validação de duplicados
            if (allNumbers.has(num)) {
                throw new Error(`O número ${num} está duplicado na cartela.`);
            }
            allNumbers.add(num);
            columns[col].push(num);
        }

        // Transforma as colunas em linhas para o formato do JSON
        for (let i = 0; i < 5; i++) {
            numeros.linha_1.push(columns[i][0]);
            numeros.linha_2.push(columns[i][1]);
            numeros.linha_3.push(columns[i][2]);
            numeros.linha_4.push(columns[i][3]);
            numeros.linha_5.push(columns[i][4]);
        }

        return {
            cartela: cartelaId,
            colunas: ["B", "I", "N", "G", "O"],
            numeros: numeros
        };
    }

    async function handleSave() {
        try {
            const cartelaData = validateAndGetData();
            
            const response = await fetch('/add_cartela', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(cartelaData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || `Erro HTTP ${response.status}`);
            }

            showStatus(`Cartela ${result.addedId} adicionada com sucesso!`);
            // Limpa o formulário para a próxima
            document.getElementById("cartela-id").value = "";
            document.querySelectorAll(".bingo-cell").forEach(c => c.value = "");
            document.getElementById("cartela-id").focus();

        } catch (error) {
            showStatus(error.message, true);
        }
    }

    btnSalvar.addEventListener("click", handleSave);
});
