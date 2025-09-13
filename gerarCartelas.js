const fs = require("fs");

// Gera "qtd" números únicos e ordenados no intervalo [min, max]
function gerarNumeros(min, max, qtd) {
  if (qtd > (max - min + 1)) throw new Error("Quantidade maior que o intervalo.");
  const arr = Array.from({ length: max - min + 1 }, (_, i) => i + min);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, qtd).sort((a, b) => a - b);
}

// Gera N cartelas no formato do JSON solicitado
function gerarCartelas(qtdCartelas) {
  const cartelas = [];

  for (let i = 0; i < qtdCartelas; i++) {
    const colunaB = gerarNumeros(1, 15, 5);
    const colunaI = gerarNumeros(16, 30, 5);
    const colunaN = gerarNumeros(31, 45, 4); // só 4, pois centro é FREE
    const colunaG = gerarNumeros(46, 60, 5);
    const colunaO = gerarNumeros(61, 75, 5);

    // Monta as linhas com FREE no centro
    const linhas = [
      [colunaB[0], colunaI[0], colunaN[0], colunaG[0], colunaO[0]],
      [colunaB[1], colunaI[1], colunaN[1], colunaG[1], colunaO[1]],
      [colunaB[2], colunaI[2], "FREE",     colunaG[2], colunaO[2]],
      [colunaB[3], colunaI[3], colunaN[2], colunaG[3], colunaO[3]],
      [colunaB[4], colunaI[4], colunaN[3], colunaG[4], colunaO[4]],
    ];

    // Estrutura da cartela
    cartelas.push({
      cartela: Math.floor(Math.random() * 9000) + 1000, // id aleatório 4 dígitos
      colunas: ["B", "I", "N", "G", "O"],
      numeros: {
        linha_1: linhas[0],
        linha_2: linhas[1],
        linha_3: linhas[2],
        linha_4: linhas[3],
        linha_5: linhas[4],
      }
    });
  }

  return cartelas;
}

// === Execução ===
const cartelas = gerarCartelas(10);

// Salva no arquivo (sobrescreve se já existir)
fs.writeFileSync("cartelas.json", JSON.stringify(cartelas, null, 4), "utf-8");

console.log("Arquivo 'cartelas.json' gerado com sucesso!");
