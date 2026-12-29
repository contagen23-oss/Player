// ============================================================
// Configuração do Player
// ------------------------------------------------------------
// O player é portátil: esta configuração viaja junto com ele,
// então ele abre funcionando de qualquer aparelho, pelo link
// https://contagen23-oss.github.io/Player/
//
// FONTE "drive" (recomendada):
//   A biblioteca fica numa pasta pública do Google Drive,
//   organizada assim:
//     Pasta raiz → Gênero → Artista → Álbum → Músicas
//   Preencha abaixo:
//   - pastaId: o ID da pasta (vem no link dela no Drive,
//     ou cole o link inteiro que o player extrai o ID)
//   - chaveApi: a chave de API criada no Google Cloud Console,
//     RESTRINGIDA ao site contagen23-oss.github.io/* e só à
//     Google Drive API. Chave restrita pode ficar aqui: ela só
//     funciona a partir do endereço do player.
//   (Nunca coloque chave secreta de OAuth neste arquivo.)
//
// FONTE "github":
//   A biblioteca fica no diretório "musicas" deste repositório.
// ============================================================
window.PLAYER_CONFIG = {
  fonte: "drive",

  drive: {
    pastaId: "",   // <-- cole aqui o ID ou o link da pasta pública do Drive
    chaveApi: "",  // <-- cole aqui a chave de API restrita do Google Cloud
  },

  github: {
    diretorio: "musicas",
    repositorio: "contagen23-oss/Player",
    branch: "main",
  },
};
