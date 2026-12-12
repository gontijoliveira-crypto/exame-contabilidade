---
name: audio-resumo-pt
description: Use quando o usuário pedir um resumo, análise ou atualização em áudio, ou disser que não consegue ler agora. Gera um MP3 com a voz masculina padrão da Expo (Antonio, tom grave) em português do Brasil e envia ao usuário.
---

# Áudio de resumo em português (voz masculina Antonio)

A voz padrão é a mesma dos vídeos da Expo, descrita no `CLAUDE.md`: masculina, grave e encorpada, `pt-BR-AntonioNeural` do edge-tts com os graves reforçados. O usuário rejeitou a voz feminina do gTTS e a do `espeak-ng`; **não usar nenhuma das duas**.

## Regras de conteúdo
- Texto falado, não escrito: frases curtas, sem tabelas, sem símbolos, sem códigos, sem endereços de site.
- Números por extenso quando ajudar ("duzentos mil tokens").
- Estrutura: resumo em uma frase → pontos numerados ("Primeiro…", "Segundo…") → **ponto de decisão** com opções "opção um / opção dois" → "Vou aguardar a sua resposta".
- Não colocar nome do usuário nem dados de clientes no texto (ele é enviado a um serviço externo de voz).

## Como gerar

```bash
pip install -q edge-tts
SSL_CERT_FILE=/root/.ccr/ca-bundle.crt edge-tts --proxy "$HTTPS_PROXY" \
  --voice pt-BR-AntonioNeural --rate=+6% --pitch=-12Hz \
  --file texto.txt --write-media bruto.mp3
ffmpeg -nostdin -i bruto.mp3 \
  -af "bass=g=5:f=110,equalizer=f=3200:t=q:w=1.2:g=-2,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,loudnorm" \
  -ar 44100 -ac 1 resumo.mp3
ffprobe -loglevel error -show_entries format=duration -of csv=p=0 resumo.mp3   # duração em segundos
```

- O `--proxy` e o `SSL_CERT_FILE` são obrigatórios: sem eles o edge-tts tenta conexão direta e falha.
- O ambiente precisa ter o endereço `speech.platform.bing.com` liberado na rede. Se a conexão for recusada, avisar o usuário e pedir a liberação, em vez de trocar de voz.
- Se o usuário pedir a voz ainda mais grave ou rouca, baixar o `--pitch` (por exemplo `-18Hz`) e aumentar o `bass`.
- Salvar texto e MP3 na pasta de rascunho (scratchpad) da sessão.
- Enviar com `SendUserFile` (status `normal`) e uma legenda curta com a duração.
- Na resposta escrita, repetir só a decisão pendente, em poucas linhas.
- Lembrar o usuário de baixar o áudio se for apagar a conversa.
