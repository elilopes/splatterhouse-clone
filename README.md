# Splatterhouse — modern 3D foundation

Starter monorepo for a browser + Android action game prototype.

## Requirements
- Node.js 20+
- npm 10+
- Android Studio only when building the Android wrapper

## Run
```bash
npm install
npm run dev
```
Open the Vite URL shown in the terminal.

API:
```bash
npm run dev:api
```

## Android
```bash
npm run android:add
npm run build -w @splatterhouse/web
npm run android:sync
```
Then open `apps/web/android` in Android Studio.

## Firebase setup
Copy `apps/web/.env.example` to `apps/web/.env` and fill in the Firebase **web app** configuration.
Do not put service-account JSON, Admin SDK credentials, or service-role keys in this file.
The first prototype keeps guest progress locally. Firebase anonymous / Google authentication and Firestore persistence are enabled when the public web-app configuration is supplied. Linking a Google account from an anonymous session preserves that Firebase UID.

## Current prototype
- Three.js + React Three Fiber 3D game renderer. Rick is a smooth procedural character with a broad, tapered torso, larger Terror Mask, muscular limbs and blue denim trousers.
- Keyboard movement (WASD / arrows), procedural walk cycle, short punch animation (J) and pause (Esc).
- Mobile touch controls.
- Local guest save: current stage, checkpoint, score, kills, deaths and unlocked stages.
- Firebase adapter for anonymous / Google sign-in and Firestore save/load.
- Fastify API starter with health endpoint.

The procedural Rick is built from smooth, overlapping Three.js surfaces and is designed to be replaced by a high-quality rigged GLB while retaining the same gameplay interface. This is a technical foundation, not a recreation containing original copyrighted game assets. Add only assets you own or are licensed to use.

## Protótipo jogável — campanha com 8 fases

A interface inicial apresenta a frase **“Ele foi ao inferno por amor”** logo abaixo do texto de abertura. A campanha contém oito fases:

1. **Fase 01 — Terreno da mansão:** rolagem horizontal estilo beat 'em up, dividida em muro gosmento, bosque de árvores e fachada/porta da mansão. Ao alcançar a porta, o jogo troca para a fase seguinte.
2. **Fase 02 — Interior da mansão:** salão em perspectiva 2,5D, com profundidade limitada para movimentação em um plano de combate.\n3. **Fase 03 — Corredor dos quartos:** exploração em terceira pessoa (TPS).\n4. **Fase 04 — Porão da mansão:** celas, salas de experimentos e câmara de contenção.\n5. **Fase 05 — Masmorra subterrânea:** combate lateral em túneis e salões.\n6. **Fase 06 — Cemitério:** lápides, mausoléus e mortos-vivos.\n7. **Fase 07 — Guardião da caverna:** arena de chefe.\n8. **Fase 08 — Laboratório abandonado:** instalação clandestina do parapsicólogo Dr. Henry West, com tanques de contenção, mesas de necropsia, bancadas e o experimento final.

Controles: WASD ou setas para movimentar Rick; J para atacar; K para agarrar e arremessar inimigos; E para recolher uma arma próxima. A sequência da Fase 1 é mãos, cano, facão e escopeta. O cano empurra o corpo inteiro contra as paredes; o facão decapita os monstros; a escopeta explode suas cabeças. O arco de entrada `arco-entrada-casa-antiga.glb` aparece atrás de Rick no limite esquerdo do terreno; uma barreira de movimento impede que ele atravesse o arco e saia da propriedade. A entrada na porta da mansão inicia a segunda fase automaticamente. Após derrotar o Guardião da Caverna, a campanha segue para o laboratório de Dr. Henry West; a campanha termina após derrotar o experimento final e alcançar a saída.

Os cenários e a versão de baixa qualidade de Rick são construídos proceduralmente com React Three Fiber e Three.js. A Fase 1 já inclui inimigos com aproximação ao jogador, combate corpo a corpo, agarrão/arremesso, armas recolhíveis e efeitos de impacto construídos proceduralmente. A Fase 2 continua como arena interna 2,5D e será expandida com novos inimigos, objetos e rotas em etapas posteriores.


## Inimigos procedurais

A versão inicial utiliza três arquétipos 3D montados diretamente no React Three Fiber, sem depender de modelos externos:

- **Rastejante:** corpo baixo e alongado, costelas expostas, garras e deslocamento mais rápido.
- **Brutamontes:** maior volume corporal, corcova, espinhos dorsais e três pontos de resistência.
- **Cuspidor:** garganta/saco orgânico exposto e tentáculos, com silhueta própria para futura implementação de ataque à distância.

Os inimigos possuem partes separadas e animação procedural básica de membros e cabeça. A estrutura é provisória e poderá ser substituída por modelos 3D com rig e animações próprias, preservando os arquétipos e a interface de combate.
