import { Component, Suspense, lazy, useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { GraphicsQuality } from "./game/GameView";
import { loadLocalProgress, saveLocalProgress } from "./game/save";
import type { GameProgress } from "./game/types";
import { auth, cloudSave, firebaseReady, signInGoogle, signInGuest } from "./firebase/client";

function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 3,
  delayMs = 350
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
        }
      }
    }
    throw lastError;
  });
}

const GlbViewerModal = lazyWithRetry(() => import("./game/GlbViewerModal"));
const GameView = lazyWithRetry(() => import("./game/GameView"));

type Screen = "title" | "playing";

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  state = { hasError: false, errorMsg: "" };
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, errorMsg: err?.message || "Limite de requisições excedido ou erro ao iniciar" };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="pause-overlay" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "2rem", textAlign: "center" }}>
          <h2>O LIMITE DE REQUISIÇÕES FOI EXCEDIDO OU HOUVE UM ERRO AO CARREGAR</h2>
          <p style={{ margin: "1rem 0", color: "#f7a19b", maxWidth: "500px" }}>{this.state.errorMsg}</p>
          <button
            onClick={() => {
              this.setState({ hasError: false, errorMsg: "" });
              window.location.reload();
            }}
            style={{ padding: "0.75rem 1.5rem", background: "#873b36", color: "#fff", border: "none", borderRadius: "4px", cursor: "pointer", fontWeight: "bold" }}
          >
            TENTAR NOVAMENTE (RECARREGAR)
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

class GameErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="pause-overlay">
          <h2>ERRO AO CARREGAR A FASE</h2>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
          >
            VOLTAR AO MENU INICIAL
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

class ModalErrorBoundary extends Component<
  { children: ReactNode; onClose: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="glb-viewer-backdrop">
          <div className="glb-viewer-modal" style={{ maxWidth: "460px", height: "auto", padding: "1.5rem", textAlign: "center" }}>
            <h2 className="glb-viewer-title" style={{ marginBottom: "0.75rem" }}>Erro ao abrir o Visualizador 3D</h2>
            <p style={{ color: "#f7a19b", marginBottom: "1.25rem", fontSize: "0.95rem" }}>
              Não foi possível carregar o módulo do visualizador. Recarregue a página ou tente novamente.
            </p>
            <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
              <button
                onClick={() => window.location.reload()}
                style={{ padding: "0.65rem 1.2rem", background: "#873b36", color: "#fff", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}
              >
                Recarregar
              </button>
              <button
                onClick={() => {
                  this.setState({ hasError: false });
                  this.props.onClose();
                }}
                style={{ padding: "0.65rem 1.2rem", background: "#2a1d1f", color: "#f7efe8", border: "1px solid #6b3b3d", borderRadius: "6px", cursor: "pointer" }}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [progress, setProgress] = useState<GameProgress>(() => loadLocalProgress());
  const [paused, setPaused] = useState(false);
  const [screen, setScreen] = useState<Screen>("title");
  const [selectedStartStage, setSelectedStartStage] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9>(1);
  const [currentPhase, setCurrentPhase] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9>(1);
  const [phase3Cleared, setPhase3Cleared] = useState(false);
  const [rickDead,setRickDead] = useState(false);
  const [gameRunId, setGameRunId] = useState(0);
  const [isGlbViewerOpen, setIsGlbViewerOpen] = useState(false);
  const [message, setMessage] = useState("Modo visitante — progresso salvo neste dispositivo");
  const [mouseSensitivity, setMouseSensitivity] = useState(1.0);
  const [graphicsQuality,setGraphicsQuality] = useState<GraphicsQuality>(() => {
    try {
      const saved=localStorage.getItem("splatterhouse-graphics-quality");
      return saved==="standard"||saved==="high"||saved==="ultra"||saved==="auto"?saved:"auto";
    } catch { return "auto"; }
  });

  useEffect(()=>{
    try { localStorage.setItem("splatterhouse-graphics-quality",graphicsQuality); } catch { /* armazenamento opcional */ }
  },[graphicsQuality]);

  useEffect(() => saveLocalProgress(progress), [progress]);

  async function connectGoogle() {
    try { const result=await signInGoogle(); await cloudSave(result.user.uid,progress); setMessage(`Conta Google conectada: ${result.user.displayName??result.user.email}`); }
    catch(error){setMessage(error instanceof Error?error.message:"Falha ao conectar.");}
  }
  async function continueAsGuest() {
    try { const result=await signInGuest(); await cloudSave(result.user.uid,progress); setMessage("Visitante autenticado e progresso sincronizado."); }
    catch(error){setMessage(error instanceof Error?error.message:"Falha na autenticação visitante.");}
  }
  function startGame(stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = selectedStartStage){
    setSelectedStartStage(stage);
    setCurrentPhase(stage);
    setPaused(false);
    setPhase3Cleared(false);
    setRickDead(false);
    setGameRunId(id=>id+1);
    setScreen("playing");
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }

  return (
    <AppErrorBoundary>
      <main className={`app-shell ${screen === "title" ? "title-screen" : "playing-screen"}`}>
      {screen === "title" ? (
        <section className="title-menu">
          <div className="title-atmosphere" aria-hidden="true" />
          <div className="title-content">
            <span className="eyebrow">UM PESADELO ESTÁ APENAS COMEÇANDO</span>
            <p className="title-tagline">Ele foi ao inferno por amor</p>
            <h1 className="title-logo-heading">
              <img className="title-logo" src="/assets/aistudio/splatterhouse-logo.webp" alt="SPLATTERHOUSE" />
            </h1>
            <p className="title-subtitle">A MANSÃO NÃO DEIXARÁ VOCÊ SAIR.</p>
            <div className="graphics-settings">
              <label htmlFor="graphics-quality">Qualidade gráfica</label>
              <select id="graphics-quality" value={graphicsQuality} onChange={event=>setGraphicsQuality(event.target.value as GraphicsQuality)}>
                <option value="auto">Automática — melhor compatível</option>
                <option value="standard">Padrão — Rick convencional / WebGL</option>
                <option value="high">Alta — Rick HD / WebGPU</option>
                <option value="ultra">Ultra — Rick 3D (GLB)</option>
              </select>
              <small>Alta usa o modo padrão automaticamente se WebGPU não estiver disponível. Ultra usa o modelo 3D Rick (GLB) preservando fases e controles.</small>
            </div>
            <div style={{ margin: "0.75rem 0 1.25rem 0" }}>
              <button
                onClick={() => setIsGlbViewerOpen(true)}
                style={{ background: "#4a1f24", border: "1px solid #b84545", color: "#f7efe8", padding: "0.75rem 1.5rem", borderRadius: "6px", fontWeight: "bold", cursor: "pointer", width: "100%", fontSize: "0.95rem" }}
              >
                View GLB 3D
              </button>
            </div>
            {isGlbViewerOpen && (
              <ModalErrorBoundary onClose={() => setIsGlbViewerOpen(false)}>
                <Suspense fallback={null}>
                  <GlbViewerModal isOpen={isGlbViewerOpen} onClose={() => setIsGlbViewerOpen(false)} />
                </Suspense>
              </ModalErrorBoundary>
            )}
            <section className="direct-stage-menu" aria-label="Iniciar uma fase diretamente">
              <div className="direct-stage-heading">
                <span className="eyebrow">SELEÇÃO DE FASE PARA TESTES</span>
                <p>Escolha qualquer fase para iniciar diretamente. A progressão entre fases continua ativa durante a campanha.</p>
              </div>
              <div className="direct-stage-grid">
                <button className={selectedStartStage===1?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(1)}><span className="direct-stage-number">01</span><strong>Exterior da mansão</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===2?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(2)}><span className="direct-stage-number">02</span><strong>Salão da mansão</strong><small>Arena · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===3?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(3)}><span className="direct-stage-number">03</span><strong>Corredor dos quartos</strong><small>Combate · TPS</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===4?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(4)}><span className="direct-stage-number">04</span><strong>Porão da mansão</strong><small>Exploração e combate · 3D</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===5?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(5)}><span className="direct-stage-number">05</span><strong>Masmorra subterrânea</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===6?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(6)}><span className="direct-stage-number">06</span><strong>Cemitério</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={selectedStartStage===7?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(7)}><span className="direct-stage-number">07</span><strong>Guardião da caverna</strong><small>Arena de chefe · 2,5D</small><em>ENFRENTAR CHEFE</em></button>
                <button className={selectedStartStage===8?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(8)}><span className="direct-stage-number">08</span><strong>Laboratório abandonado</strong><small>Dr. Henry West · Horror científico</small><em>INVADIR LABORATÓRIO</em></button>
                <button className={selectedStartStage===9?"direct-stage-card selected":"direct-stage-card"} onClick={()=>startGame(9)}><span className="direct-stage-number">09</span><strong>Trilha da floresta</strong><small>Combate · TPS</small><em>EXPLORAR FLORESTA</em></button>
              </div>
            </section>
            <div className="title-account">
              <span>{message}</span>
              <div className="account-actions">
                <button disabled={!firebaseReady} onClick={connectGoogle}>Entrar com Google</button>
                <button className="secondary" disabled={!firebaseReady} onClick={continueAsGuest}>Salvar como visitante</button>
              </div>
            </div>
            <span className="title-footer">PROTÓTIPO · BUILD 0.2.0</span>
          </div>
        </section>
      ) : (
        <>
          <header className="topbar">
            <div><span className="eyebrow">CAMPANHA • O DESPERTAR</span><h1>SPLATTERHOUSE</h1></div>
            <div className="account-actions"><span className="save-status">{auth?.currentUser?"Conta conectada":message}</span><button className="secondary" onClick={()=>setPaused(v=>!v)} disabled={phase3Cleared}>{paused?"Continuar":"Pausar"}</button><button className="secondary" onClick={()=>setScreen("title")}>Menu inicial</button></div>
          </header>
          <section className="game-layout">
            <div className="game-frame">
              <button type="button" className="pause-btn-topleft" aria-label="Pausar jogo" onClick={() => setPaused(true)}>II</button>
              <GameErrorBoundary onReset={() => setScreen("title")}>
                <Suspense
                  fallback={
                    <div className="phase-loading-overlay" role="status" aria-live="polite">
                      <span className="phase-loading-text">Carregando fase...</span>
                    </div>
                  }
                >
                  <GameView
                    key={`run-${gameRunId}-${selectedStartStage}`}
                    graphicsQuality={graphicsQuality}
                    paused={paused||phase3Cleared||rickDead}
                    initialStage={selectedStartStage}
                    mouseSensitivity={mouseSensitivity}
                    onScore={points=>setProgress(p=>({...p,totalScore:p.totalScore+points}))}
                    onKill={()=>setProgress(p=>({...p,totalKills:p.totalKills+1}))}
                    onPhase3Clear={()=>setPhase3Cleared(true)}
                    onRickDeath={()=>setRickDead(true)}
                    onStageChange={stage=>{
                      setCurrentPhase(stage);
                      const checkpoint=stage===1?"mansao-exterior-start":stage===2?"mansao-interior-entry":stage===3?"mansao-corredor-quartos":stage===4?"mansao-porao":stage===5?"masmorra-subterranea":stage===6?"cemiterio":stage===7?"arena-chefe-caverna":stage===8?"laboratorio-abandonado":"floresta-trilha";
                      setProgress(p=>({...p,currentStage:stage,unlockedStages:[...new Set([...p.unlockedStages,stage])],checkpoint}));
                    }}
                  />
                </Suspense>
              </GameErrorBoundary>
              <div className="hud">
                <div><small>FASE</small><strong>0{currentPhase}/09</strong></div>
                <div><small>LOCAL</small><strong>{currentPhase===1?"TERRENO":currentPhase===2?"MANSÃO":currentPhase===3?"CORREDOR":currentPhase===4?"PORÃO":currentPhase===5?"MASMORRA":currentPhase===6?"CEMITÉRIO":currentPhase===7?"CAVERNA":currentPhase===8?"LABORATÓRIO":"FLORESTA"}</strong></div>
                <div><small>PONTUAÇÃO</small><strong>{progress.totalScore.toLocaleString("pt-BR")}</strong></div>
              </div>
              {paused&&!phase3Cleared&&<div className="pause-overlay">
                <h2>JOGO PAUSADO</h2>
                <div className="pause-settings-group">
                  <label htmlFor="mouse-sens-slider">SENSIBILIDADE DO MOUSE / MIRA: {mouseSensitivity.toFixed(1)}x</label>
                  <input
                    id="mouse-sens-slider"
                    type="range"
                    min="0.2"
                    max="3.0"
                    step="0.1"
                    value={mouseSensitivity}
                    onChange={(e) => setMouseSensitivity(parseFloat(e.target.value))}
                  />
                </div>
                <button onClick={()=>setPaused(false)}>CONTINUAR</button>
                <button className="secondary" onClick={()=>setScreen("title")}>MENU PRINCIPAL</button>
              </div>}
              {rickDead&&<div className="pause-overlay rick-death-overlay">
                <span className="eyebrow">FIM DE JOGO</span>
                <h2>RICK MORREU</h2>
                <p className="victory-stats">Rick sofreu cinco impactos dos monstros.</p>
                <div className="victory-actions">
                  <button onClick={()=>startGame(currentPhase)}>REINICIAR FASE</button>
                  <button className="secondary" onClick={()=>{setRickDead(false);setScreen("title");}}>MENU INICIAL</button>
                </div>
              </div>}
              {phase3Cleared&&<div className="pause-overlay victory-overlay">
                <span className="eyebrow">CAMPANHA CONCLUÍDA</span>
                <h2>FIM DO PESADELO</h2>
                <p className="victory-stats">Pontuação: {progress.totalScore.toLocaleString("pt-BR")} · Eliminações: {progress.totalKills}</p>
                <div className="victory-actions">
                  <button onClick={()=>startGame()}>JOGAR NOVAMENTE</button>
                  <button className="secondary" onClick={()=>setScreen("title")}>MENU INICIAL</button>
                </div>
              </div>}
            </div>
            <aside className="side-panel">
              <span className="eyebrow">{currentPhase===1?"FASE 01 · EXTERIOR":currentPhase===2?"FASE 02 · INTERIOR":currentPhase===3?"FASE 03 · CORREDOR TPS":currentPhase===4?"FASE 04 · PORÃO":currentPhase===5?"FASE 05 · MASMORRA":currentPhase===6?"FASE 06 · CEMITÉRIO":currentPhase===7?"FASE 07 · CHEFE DA CAVERNA":currentPhase===8?"FASE 08 · LABORATÓRIO":"FASE 09 · TRILHA TPS"}</span>
              <h2>{currentPhase===1?"O terreno da mansão":currentPhase===2?"Dentro da mansão":currentPhase===3?"Corredor dos quartos":currentPhase===4?"Porão da mansão":currentPhase===5?"Masmorra subterrânea":currentPhase===6?"Cemitério":currentPhase===7?"Guardião da caverna":currentPhase===8?"Laboratório abandonado":"Trilha da floresta"}</h2>
              {currentPhase===2 && <p>Explore o salão da mansão em perspectiva 2,5D e suba a escadaria até a porta superior para entrar no corredor dos quartos.</p>}
              {currentPhase===4 && <p>Explore corredores estreitos, celas e salas de experimentos. Procure a rota até a câmara de contenção e enfrente a criatura deformada.</p>}
              {currentPhase===5 && <p>Beat ’em up 2,5D: movimente Rick nas quatro direções enquanto o cenário avança da esquerda para a direita.</p>}
              {currentPhase===6 && <p>Avance entre lápides, mausoléus e árvores retorcidas. Os mortos emergem do solo e a criatura formada por cadáveres aguarda no mausoléu.</p>}
              {currentPhase===7 && <p>Entre na arena subterrânea e enfrente o Guardião da Caverna: um colosso de armadura vermelha e elmo de caveira, maior que Rick. Ataque repetidamente para esgotar sua barra de energia.</p>}
              {currentPhase===8 && <p>Invada o laboratório abandonado do parapsicólogo Dr. Henry West. Atravesse salas de necropsia, tanques de contenção e bancadas de experimentos macabros. Enfrente as criaturas resultantes das pesquisas e o protótipo final do doutor.</p>}
              {currentPhase===3 && <p>Avance em terceira pessoa sobre o ombro pelos quartos assombrados da mansão, usando mesas e baús como cobertura contra as emboscadas das portas.</p>}
              {currentPhase===9 && <p>Percorra uma trilha de terra sinuosa cercada por árvores à esquerda e à direita, saltando sobre troncos caídos no caminho enquanto enfrenta monstros em terceira pessoa.</p>}
              {currentPhase===1 ? (
                <div className="stage-list"><span className="active">01 · Muro gosmento</span><span>02 · Bosque de árvores</span><span>03 · Frente da mansão</span></div>
              ) : currentPhase===2 ? (
                <div className="stage-list"><span className="active">01 · Salão principal</span><span>02 · Escadaria superior</span><span>03 · Porta do corredor</span></div>
              ) : currentPhase===3 ? (
                <div className="stage-list"><span className="active">01 · Quartos 01–04</span><span>02 · Quartos 05–08</span><span>03 · Suíte Principal</span></div>
              ) : currentPhase===4 ? (
                <div className="stage-list"><span className="active">01 · Corredores e celas</span><span>02 · Laboratórios</span><span>03 · Câmara de contenção</span></div>
              ) : currentPhase===5 ? (
                <div className="stage-list"><span className="active">01 · Túneis de acesso</span><span>02 · Salões subterrâneos</span><span>03 · Saída para o cemitério</span></div>
              ) : currentPhase===6 ? (
                <div className="stage-list"><span className="active">01 · Túmulos antigos</span><span>02 · Mausoléu</span><span>03 · Sepultura coletiva</span></div>
              ) : currentPhase===8 ? (
                <div className="stage-list"><span className="active">01 · Sala de necropsia</span><span>02 · Tanques de contenção</span><span>03 · Experimento de West</span></div>
              ) : currentPhase===9 ? (
                <div className="stage-list"><span className="active">01 · Entrada da trilha</span><span>02 · Curvas em S e troncos</span><span>03 · Portal da clareira</span></div>
              ) : (
                <div className="stage-list"><span className="active">01 · Arena subterrânea</span><span>02 · Guardião desperto</span><span>03 · Derrote o chefe</span></div>
              )}
              <div className="stat"><span>Checkpoint</span><b>{progress.checkpoint}</b></div>
              <div className="stat"><span>Eliminações</span><b>{progress.totalKills}</b></div>
              {currentPhase===3||currentPhase===9 ? (
                <p className="hint">Mover/orbitar: WASD/setas · Travar mira (Z-Targeting): Z ou Tab · Trocar alvo: Q · Atirar: clique esquerdo / J · Corpo a corpo / Chute direcionado: K ou F · Trocar arma (Escopeta/Foice): V · Zoom sobre o ombro: botão direito / Shift · Recarregar: R · Pulo (pular árvores caídas) / Salto lateral: Espaço.</p>
              ) : (
                <>
                  <p className="hint">Mover: WASD/setas ou joystick virtual · Soco/ataque: J · Agarrão: K · Pulo: Espaço · Pegar/arremessar objetos e partes de monstros: E ou G no teclado; no mobile, use PEGAR/ARREM. (ou ataque para arremessar). Recolher itens/armas no chão (Fase 01): pressione Seta para baixo ou S (ou E / G / PEGAR). Use os botões na tela com mouse ou toque.</p>
                  <p className="hint">Sequência de armas: mãos → cano → facão → escopeta. A entrada da mansão leva à Fase 02; a escadaria leva à Fase 03; o corredor conduz ao porão, à masmorra, ao cemitério e ao laboratório de Dr. West.</p>
                </>
              )}
            </aside>
          </section>
        </>
      )}
      {screen==="playing"&&<footer>BUILD 0.2.0 · 9 FASES: EXPLORAÇÃO 3D, BEAT ’EM UP 2,5D E TPS</footer>}
    </main>
    </AppErrorBoundary>
  );
}
