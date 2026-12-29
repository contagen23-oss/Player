// ============================================================
// Configuração do Player
// ------------------------------------------------------------
// "diretorio" é a pasta raiz da biblioteca dentro do
// repositório. O player carrega esse diretório sozinho ao
// abrir, seguindo a estrutura:
//
//   musicas/
//   └── Gênero/
//       └── Artista/
//           └── Álbum/
//               └── 01 - Música.mp3
//
// Para usar outra pasta, troque o valor abaixo (ou altere
// pelo botão de configuração dentro do próprio player).
// ============================================================
window.PLAYER_CONFIG = {
  diretorio: "musicas",
  repositorio: "contagen23-oss/Player",
  branch: "main",
};
