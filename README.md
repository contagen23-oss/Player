# Player

Player de áudio completo que roda no navegador e lê sua biblioteca direto da
estrutura de pastas do seu computador. Nenhuma música é enviada para servidor
algum — tudo acontece localmente.

## Como usar

1. Abra o `index.html` no navegador (Chrome ou Edge recomendados) — ou acesse
   a versão publicada no GitHub Pages, se ativada.
2. Clique em **Abrir pasta de músicas** e escolha a **pasta raiz** da sua
   biblioteca (também dá para arrastar a pasta para a janela).
3. Pronto: a biblioteca aparece organizada e é só clicar para tocar.

## Estrutura de pastas esperada

```
Pasta raiz/
└── Gênero/
    └── Artista/
        └── Álbum/
            ├── 01 - Primeira música.mp3
            ├── 02 - Segunda música.mp3
            └── cover.jpg          (capa do álbum, opcional)
```

- Formatos aceitos: MP3, WAV, OGG, M4A, AAC, FLAC, Opus, WebM e outros que o
  navegador saiba tocar.
- A capa do álbum é detectada automaticamente (`cover.jpg`, `folder.jpg`,
  `front.jpg`, `capa.jpg`… ou a primeira imagem da pasta do álbum). Sem capa,
  o Player gera uma arte colorida com a inicial do artista.
- Estruturas mais rasas também funcionam (Artista → Álbum → Músicas, ou
  músicas soltas), só ficam agrupadas de forma mais simples.

## Recursos

- **Biblioteca por gênero → artista → álbum**, com busca por música, artista,
  álbum ou gênero, e botão de tocar em cada nível (gênero inteiro, artista
  inteiro ou álbum inteiro).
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
- **Extras**: visualizador de áudio, capa do álbum, atalhos de teclado
  (Espaço, setas, N, P, S, R, M), controles de mídia do sistema operacional
  (teclas de mídia e tela de bloqueio), preferências salvas (volume,
  aleatório, repetição, velocidade) e botão para reabrir a última pasta
  usada.

## Arquivos

| Arquivo      | O que é                                   |
|--------------|-------------------------------------------|
| `index.html` | Estrutura da página                       |
| `styles.css` | Visual (tema escuro, responsivo)          |
| `app.js`     | Toda a lógica do player                   |

Sem dependências e sem etapa de build: é HTML, CSS e JavaScript puros.

## Observações

- A leitura de pastas usa a File System Access API quando disponível
  (Chrome/Edge no computador). Em outros navegadores, o Player usa o seletor
  de pasta tradicional.
- Como os arquivos são lidos localmente, o Player funciona offline depois de
  carregado.
