# Player

Aplicativo web de áudio, feito para usar no celular pelo navegador:
**https://contagen23-oss.github.io/Player/**

O Player tem o **seu próprio diretório de músicas** e carrega esse diretório
sozinho ao abrir. Não existe botão de "abrir pasta": a biblioteca já aparece
montada, organizada por gênero, artista e álbum.

## A biblioteca no Google Drive (portátil)

O player é portátil: abre funcionando de qualquer aparelho pelo link acima,
sem instalar e sem configurar nada no aparelho. A biblioteca fica numa
**pasta pública do Google Drive**, nesta estrutura:

```
Pasta raiz (no Drive)
└── Gênero/
    └── Artista/
        └── Álbum/
            ├── 01 - Primeira música.mp3
            ├── 02 - Segunda música.mp3
            └── cover.jpg          (capa do álbum, opcional)
```

Para ligar o player ao Drive, uma única vez:

1. No Google Drive, compartilhe a pasta raiz das músicas como
   **"Qualquer pessoa com o link"** (somente leitura) e copie o link dela.
2. No [Google Cloud Console](https://console.cloud.google.com/), crie ou
   reaproveite um projeto e ative a **Google Drive API**.
3. Em **APIs e serviços → Credenciais → Criar credenciais → Chave de API**.
4. Restrinja a chave: em "Restrições de aplicativo", escolha **Sites** e
   adicione `contagen23-oss.github.io/*`; em "Restrições de API", deixe
   somente a **Google Drive API**.
5. No arquivo `config.js` deste repositório, preencha `drive.pastaId`
   (ID ou link da pasta) e `drive.chaveApi` (a chave criada).

A chave restrita pode ficar no `config.js`: ela só funciona a partir do
endereço do player e só para ler o Drive. Nunca coloque chave secreta de
OAuth neste repositório.

Alternativa: a fonte também pode ser o diretório `musicas/` deste
repositório (`fonte: "github"` no `config.js`), com a mesma estrutura de
pastas. Na interface, em "Fonte da biblioteca", dá para testar outra
configuração só naquele aparelho; isso não substitui a configuração oficial
e portátil do `config.js`. O botão "Usar configuração oficial" apaga o teste
local e volta ao `config.js`. Quando a configuração oficial do Drive estiver
completa, os campos de teste somem automaticamente da interface.

Detalhes:

- Formatos aceitos: MP3, WAV, OGG, M4A, AAC, FLAC, Opus, WebM e outros que o
  navegador saiba tocar.
- A capa do álbum é detectada automaticamente (`cover.jpg`, `folder.jpg`,
  `front.jpg`, `capa.jpg`… ou a primeira imagem da pasta do álbum). Sem capa,
  o Player gera uma arte colorida com a inicial do artista.

## Recursos

- **Biblioteca por gênero → artista → álbum**, carregada automaticamente do
  diretório configurado, com busca e botão de tocar em cada nível (gênero
  inteiro, artista inteiro ou álbum inteiro).
- **Controles básicos**: tocar/pausar, faixa anterior/próxima, voltar/avançar
  10 segundos, barra de progresso, volume e mudo, velocidade de reprodução
  (0,5× a 2×), fila de reprodução editável (remover itens, embaralhar,
  limpar) e ordem aleatória.
- **Todos os modos de repetição**: desligado, repetir tudo (a fila inteira),
  repetir esta faixa e repetir o álbum. O botão de repetição alterna entre
  eles a cada clique.
- **Repetição A–B**: marque o ponto A e o ponto B durante a música e o trecho
  entre eles repete sem parar — com marcadores visíveis na barra de
  progresso. Ideal para estudar um trecho, treinar um instrumento ou decorar
  uma letra.
- **Timer de desligamento automático**: desligar em 5, 10, 15, 30, 45, 60,
  90 ou 120 minutos, em um tempo personalizado, no fim da faixa atual ou no
  fim do álbum — com contagem regressiva na tela e fade-out suave nos últimos
  15 segundos.
- **Segundo plano**: a música continua tocando com a tela bloqueada ou
  com outro aplicativo na frente, e o Player aparece nos controles de
  mídia do Android (notificação e tela de bloqueio), com tocar/pausar,
  faixa anterior/próxima e avanço/retorno. Para isso o áudio toca direto
  no elemento `<audio>` do navegador, sem passar pela Web Audio API — o
  visualizador é só uma animação decorativa e não lê o som.
- **Instalável**: pelo menu do Chrome no celular, em **Instalar
  aplicativo** (ou **Adicionar à tela inicial**), o Player vira um
  aplicativo com ícone próprio, sem barra de endereço.
- **Extras**: barra de player fixa embaixo (como aplicativo de celular),
  visualizador animado, capa do álbum, atalhos de teclado, controles de
  mídia do sistema e preferências salvas (volume, aleatório, repetição,
  velocidade e diretório).

## Arquivos

| Arquivo      | O que é                                            |
|--------------|----------------------------------------------------|
| `index.html` | Estrutura da página                                |
| `styles.css` | Visual (tema escuro, responsivo, barra inferior)   |
| `app.js`     | Toda a lógica do player                            |
| `config.js`  | Fonte da biblioteca: pasta do Drive + chave restrita |
| `manifest.webmanifest` | Identidade do aplicativo instalável        |
| `icon.svg`   | Ícone do aplicativo                                |
| `sw.js`      | Service worker (instalação e abertura sem conexão) |
| `musicas/`   | Diretório da biblioteca (Gênero/Artista/Álbum)     |

Sem dependências e sem etapa de build: é HTML, CSS e JavaScript puros,
publicado no GitHub Pages a partir da branch `main`.
