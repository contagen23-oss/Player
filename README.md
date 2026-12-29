# Player

Aplicativo web de áudio, feito para usar no celular pelo navegador:
**https://contagen23-oss.github.io/Player/**

O Player tem o **seu próprio diretório de músicas** e carrega esse diretório
sozinho ao abrir. Não existe botão de "abrir pasta": a biblioteca já aparece
montada, organizada por gênero, artista e álbum.

## O diretório da biblioteca

O diretório configurado é a pasta **`musicas/`** deste repositório
(configurável no arquivo `config.js` ou dentro do próprio player, em
"Diretório da biblioteca"). Dentro dele, a estrutura é:

```
musicas/
└── Gênero/
    └── Artista/
        └── Álbum/
            ├── 01 - Primeira música.mp3
            ├── 02 - Segunda música.mp3
            └── cover.jpg          (capa do álbum, opcional)
```

Para colocar suas músicas: envie os arquivos para esse diretório no GitHub
(pelo site, em **Add file → Upload files**, ou por commit), respeitando a
estrutura acima. Ao recarregar o player, a biblioteca aparece atualizada.

Detalhes:

- Formatos aceitos: MP3, WAV, OGG, M4A, AAC, FLAC, Opus, WebM e outros que o
  navegador saiba tocar.
- A capa do álbum é detectada automaticamente (`cover.jpg`, `folder.jpg`,
  `front.jpg`, `capa.jpg`… ou a primeira imagem da pasta do álbum). Sem capa,
  o Player gera uma arte colorida com a inicial do artista.
- Como o player lê o diretório: primeiro procura um `biblioteca.json` dentro
  dele (lista de caminhos, opcional); se não houver, lê a árvore de arquivos
  do repositório pela API do GitHub. Nos dois casos, as músicas tocam direto
  do diretório publicado.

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
- **Extras**: barra de player fixa embaixo (como aplicativo de celular),
  visualizador de áudio, capa do álbum, atalhos de teclado, controles de
  mídia do sistema e preferências salvas (volume, aleatório, repetição,
  velocidade e diretório).

## Arquivos

| Arquivo      | O que é                                            |
|--------------|----------------------------------------------------|
| `index.html` | Estrutura da página                                |
| `styles.css` | Visual (tema escuro, responsivo, barra inferior)   |
| `app.js`     | Toda a lógica do player                            |
| `config.js`  | Configuração do diretório da biblioteca            |
| `musicas/`   | Diretório da biblioteca (Gênero/Artista/Álbum)     |

Sem dependências e sem etapa de build: é HTML, CSS e JavaScript puros,
publicado no GitHub Pages a partir da branch `main`.
