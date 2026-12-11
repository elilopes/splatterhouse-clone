import { Component, Suspense, lazy, useEffect, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import type { GraphicsQuality } from "./game/GameView";
import {
  DEFAULT_KEY_BINDINGS,
  KEY_BINDING_META,
  formatKeyLabel,
  loadKeyBindings,
  normalizeKey,
  saveKeyBindings,
  type KeyActionId,
  type KeyBindingCategory,
  type KeyBindings,
} from "./game/keyBindings";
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
  const [selectedStartStage, setSelectedStartStage] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11>(1);
  const [launchingStage, setLaunchingStage] = useState<number | null>(null);
  const [stageLaunchLoading, setStageLaunchLoading] = useState(false);
  const [launchCardStyle, setLaunchCardStyle] = useState<CSSProperties | undefined>(undefined);
  const [currentPhase, setCurrentPhase] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11>(1);
  const [phase3Cleared, setPhase3Cleared] = useState(false);
  const [rickDead,setRickDead] = useState(false);
  const [rickDeathReason, setRickDeathReason] = useState("Rick sofreu cinco impactos dos monstros.");
  const [gameRunId, setGameRunId] = useState(0);
  const [isGlbViewerOpen, setIsGlbViewerOpen] = useState(false);
  const [isDescModalOpen, setIsDescModalOpen] = useState(false);
  const [isKeyConfigOpen, setIsKeyConfigOpen] = useState(false);
  const [listeningAction, setListeningAction] = useState<KeyActionId | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(() => loadKeyBindings());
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
  useEffect(() => saveKeyBindings(keyBindings), [keyBindings]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!paused) {
      setIsDescModalOpen(false);
      setIsKeyConfigOpen(false);
      setListeningAction(null);
    }
  }, [paused]);

  useEffect(() => {
    if (!isKeyConfigOpen || !listeningAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const k = normalizeKey(e.key);
      if (k === "escape") {
        setListeningAction(null);
        return;
      }
      setKeyBindings((prev) => {
        const next = { ...prev };
        const previousKey = prev[listeningAction];
        for (const otherId of Object.keys(prev) as KeyActionId[]) {
          if (otherId !== listeningAction && prev[otherId] === k) {
            next[otherId] = previousKey;
          }
        }
        next[listeningAction] = k;
        return next;
      });
      setListeningAction(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isKeyConfigOpen, listeningAction]);

  async function connectGoogle() {
    try { const result=await signInGoogle(); await cloudSave(result.user.uid,progress); setMessage(`Conta Google conectada: ${result.user.displayName??result.user.email}`); }
    catch(error){setMessage(error instanceof Error?error.message:"Falha ao conectar.");}
  }
  async function continueAsGuest() {
    try { const result=await signInGuest(); await cloudSave(result.user.uid,progress); setMessage("Visitante autenticado e progresso sincronizado."); }
    catch(error){setMessage(error instanceof Error?error.message:"Falha na autenticação visitante.");}
  }
  function startGame(stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 = selectedStartStage, card?: HTMLButtonElement){
    if(launchingStage!==null)return;
    if(card){
      const rect=card.getBoundingClientRect();
      setLaunchCardStyle({
        position:"fixed",left:rect.left,top:rect.top,width:rect.width,height:rect.height,
        margin:0,zIndex:30,
        "--launch-x":`${window.innerWidth/2-rect.left-rect.width/2}px`,
        "--launch-y":`${window.innerHeight/2-rect.top-rect.height/2}px`,
      } as CSSProperties);
    } else {
      setLaunchCardStyle(undefined);
    }
    setStageLaunchLoading(false);
    setLaunchingStage(stage);
    window.setTimeout(()=>setStageLaunchLoading(true),860);
    window.setTimeout(()=>{
      setSelectedStartStage(stage);
      setCurrentPhase(stage);
      setPaused(false);
      setIsDescModalOpen(false);
      setIsKeyConfigOpen(false);
      setListeningAction(null);
      setPhase3Cleared(false);
      setRickDead(false);
      setRickDeathReason("Rick sofreu cinco impactos dos monstros.");
      setGameRunId(id=>id+1);
      setScreen("playing");
      setLaunchingStage(null);
      setStageLaunchLoading(false);
      setLaunchCardStyle(undefined);
      window.scrollTo(0, 0);
    },1360);
  }

  function exitToTitle() {
    setPaused(false);
    setIsDescModalOpen(false);
    setIsKeyConfigOpen(false);
    setListeningAction(null);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setIsFullscreen(false);
    setScreen("title");
  }

  function toggleFullscreen() {
    if (!isFullscreen) {
      setIsFullscreen(true);
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }

  const phaseNames: Record<number, { num: string; title: string; subtitle: string; desc: string }> = {
    1: { num: "01", title: "O terreno da mansão", subtitle: "FASE 01 · EXTERIOR", desc: "Avance pelos portões e muro gosmento da mansão enquanto cães demoníacos e mortos-vivos atacam. Recolha armas brancas e bastões de ferro pelo caminho." },
    2: { num: "02", title: "Dentro da mansão", subtitle: "FASE 02 · INTERIOR", desc: "Explore o salão da mansão em perspectiva 2,5D e suba a escadaria até a porta superior para entrar no corredor dos quartos." },
    3: { num: "03", title: "Corredor dos quartos", subtitle: "FASE 03 · CORREDOR TPS", desc: "Avance em terceira pessoa sobre o ombro pelos quartos assombrados da mansão, usando mesas e baús como cobertura contra as emboscadas das portas." },
    4: { num: "04", title: "Porão da mansão", subtitle: "FASE 04 · PORÃO", desc: "Explore corredores estreitos, celas e salas de experimentos. Procure a rota até a câmara de contenção e enfrente a criatura deformada." },
    5: { num: "05", title: "Masmorra subterrânea", subtitle: "FASE 05 · MASMORRA", desc: "Beat ’em up 2,5D: movimente Rick nas quatro direções enquanto o cenário avança da esquerda para a direita." },
    6: { num: "06", title: "Cemitério", subtitle: "FASE 06 · CEMITÉRIO", desc: "Avance entre lápides, mausoléus e árvores retorcidas. Os mortos emergem do solo e a criatura formada por cadáveres aguarda no mausoléu." },
    7: { num: "07", title: "Guardião da caverna", subtitle: "FASE 07 · CHEFE DA CAVERNA", desc: "Entre na arena subterrânea e enfrente o Guardião da Caverna: um colosso de armadura vermelha e elmo de caveira, maior que Rick. Ataque repetidamente para esgotar sua barra de energia." },
    8: { num: "08", title: "Laboratório abandonado", subtitle: "FASE 08 · LABORATÓRIO", desc: "Invada o laboratório abandonado do parapsicólogo Dr. Henry West. Atravesse salas de necropsia, tanques de contenção e bancadas de experimentos macabros. Enfrente as criaturas resultantes das pesquisas e o protótipo final do doutor." },
    9: { num: "09", title: "Trilha da floresta", subtitle: "FASE 09 · TRILHA TPS", desc: "Percorra uma trilha de terra sinuosa cercada por árvores à esquerda e à direita, saltando sobre troncos caídos no caminho enquanto enfrenta monstros em terceira pessoa." },
    10: { num: "10", title: "Labirinto da mansão", subtitle: "FASE 10 · LABIRINTO CRONOMETRADO", desc: "Explore 15 cômodos (quartos, salas, cozinhas e becos sem saída) interligados dentro da mansão antes que o cronômetro regressivo zere. Portas, escadas na parede e buracos no chão só aparecem após destruir todos os monstros do cenário atual. Use o minimapa circular e clique com o mouse para movimentar Rick (point & click)." },
    11: { num: "11", title: "Corredor sombrio", subtitle: "FASE 11 · CORREDOR NOTURNO TPS", desc: "Percorra o mesmo corredor dos quartos da Fase 03 em escuridão total, iluminado apenas pela lanterna acoplada à escopeta de Rick e por poucas lâmpadas do teto que acendem rapidamente, piscam e apagam. Entre e saia livremente dos quartos de volta ao corredor sem mudar de cenário." },
  };

  const currentPhaseInfo = phaseNames[currentPhase] || phaseNames[1];

  return (
    <AppErrorBoundary>
      <main className={`app-shell ${screen === "title" ? "title-screen" : "playing-screen"}${screen === "playing" && isFullscreen ? " is-fullscreen" : ""}`}>
      {screen === "title" ? (
        <section className="title-menu">
          <div className="title-atmosphere" aria-hidden="true" />
          {stageLaunchLoading&&<div className="stage-launch-overlay" role="status" aria-live="polite"><span>Carregando fase...</span></div>}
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
                <button className={`direct-stage-card${selectedStartStage===1?" selected":""}${launchingStage===1?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(1,event.currentTarget)} style={launchingStage===1?launchCardStyle:undefined}><span className="direct-stage-number">01</span><strong>Exterior da mansão</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===2?" selected":""}${launchingStage===2?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(2,event.currentTarget)} style={launchingStage===2?launchCardStyle:undefined}><span className="direct-stage-number">02</span><strong>Salão da mansão</strong><small>Arena · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===3?" selected":""}${launchingStage===3?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(3,event.currentTarget)} style={launchingStage===3?launchCardStyle:undefined}><span className="direct-stage-number">03</span><strong>Corredor dos quartos</strong><small>Combate · TPS</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===4?" selected":""}${launchingStage===4?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(4,event.currentTarget)} style={launchingStage===4?launchCardStyle:undefined}><span className="direct-stage-number">04</span><strong>Porão da mansão</strong><small>Exploração e combate · 3D</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===5?" selected":""}${launchingStage===5?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(5,event.currentTarget)} style={launchingStage===5?launchCardStyle:undefined}><span className="direct-stage-number">05</span><strong>Masmorra subterrânea</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===6?" selected":""}${launchingStage===6?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(6,event.currentTarget)} style={launchingStage===6?launchCardStyle:undefined}><span className="direct-stage-number">06</span><strong>Cemitério</strong><small>Beat ’em up · 2,5D</small><em>INICIAR FASE</em></button>
                <button className={`direct-stage-card${selectedStartStage===7?" selected":""}${launchingStage===7?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(7,event.currentTarget)} style={launchingStage===7?launchCardStyle:undefined}><span className="direct-stage-number">07</span><strong>Guardião da caverna</strong><small>Arena de chefe · 2,5D</small><em>ENFRENTAR CHEFE</em></button>
                <button className={`direct-stage-card${selectedStartStage===8?" selected":""}${launchingStage===8?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(8,event.currentTarget)} style={launchingStage===8?launchCardStyle:undefined}><span className="direct-stage-number">08</span><strong>Laboratório abandonado</strong><small>Dr. Henry West · Horror científico</small><em>INVADIR LABORATÓRIO</em></button>
                <button className={`direct-stage-card${selectedStartStage===9?" selected":""}${launchingStage===9?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(9,event.currentTarget)} style={launchingStage===9?launchCardStyle:undefined}><span className="direct-stage-number">09</span><strong>Trilha da floresta</strong><small>Combate · TPS</small><em>EXPLORAR FLORESTA</em></button>
                <button className={`direct-stage-card${selectedStartStage===10?" selected":""}${launchingStage===10?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(10,event.currentTarget)} style={launchingStage===10?launchCardStyle:undefined}><span className="direct-stage-number">10</span><strong>Labirinto da mansão</strong><small>15 cômodos · Minimapa · Point &amp; Click</small><em>ENTRAR NO LABIRINTO</em></button>
                <button className={`direct-stage-card${selectedStartStage===11?" selected":""}${launchingStage===11?" launching":""}`} disabled={launchingStage!==null} onClick={event=>startGame(11,event.currentTarget)} style={launchingStage===11?launchCardStyle:undefined}><span className="direct-stage-number">11</span><strong>Corredor sombrio</strong><small>TPS · Lanterna na escopeta</small><em>ENTRAR NO ESCURO</em></button>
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
          {!isFullscreen && (
            <header className="topbar">
              <div><span className="eyebrow">CAMPANHA • O DESPERTAR</span><h1>SPLATTERHOUSE</h1></div>
              <div className="account-actions"><span className="save-status">{auth?.currentUser?"Conta conectada":message}</span><button className="secondary" onClick={()=>setPaused(v=>!v)} disabled={phase3Cleared}>{paused?"Continuar":"Pausar"}</button><button className="secondary" onClick={exitToTitle}>Menu inicial</button></div>
            </header>
          )}
          <section className="game-layout">
            <div className="game-frame">
              {!paused && !phase3Cleared && !rickDead && (
                <button type="button" className="pause-btn-topleft" aria-label="Pausar jogo" onClick={() => setPaused(true)}>II</button>
              )}
              <GameErrorBoundary onReset={exitToTitle}>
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
                    keyBindings={keyBindings}
                    onScore={points=>setProgress(p=>({...p,totalScore:p.totalScore+points}))}
                    onKill={()=>setProgress(p=>({...p,totalKills:p.totalKills+1}))}
                    onPhase3Clear={()=>setPhase3Cleared(true)}
                    onRickDeath={reason=>{setRickDeathReason(reason??"Rick sofreu cinco impactos dos monstros.");setRickDead(true);}}
                    onStageChange={stage=>{
                      setCurrentPhase(stage);
                      const checkpoint=stage===1?"mansao-exterior-start":stage===2?"mansao-interior-entry":stage===3?"mansao-corredor-quartos":stage===4?"mansao-porao":stage===5?"masmorra-subterranea":stage===6?"cemiterio":stage===7?"arena-chefe-caverna":stage===8?"laboratorio-abandonado":stage===9?"floresta-trilha":stage===10?"labirinto-mansao":"mansao-corredor-sombrio";
                      setProgress(p=>({...p,currentStage:stage,unlockedStages:[...new Set([...p.unlockedStages,stage])],checkpoint}));
                    }}
                  />
                </Suspense>
              </GameErrorBoundary>
              <div className="hud">
                <div><small>FASE</small><strong>{String(currentPhase).padStart(2,"0")}/11</strong></div>
                <div><small>LOCAL</small><strong>{currentPhase===1?"TERRENO":currentPhase===2?"MANSÃO":currentPhase===3?"CORREDOR":currentPhase===4?"PORÃO":currentPhase===5?"MASMORRA":currentPhase===6?"CEMITÉRIO":currentPhase===7?"CAVERNA":currentPhase===8?"LABORATÓRIO":currentPhase===9?"FLORESTA":currentPhase===10?"LABIRINTO":"CORREDOR ESCURO"}</strong></div>
                <div><small>PONTUAÇÃO</small><strong>{progress.totalScore.toLocaleString("pt-BR")}</strong></div>
              </div>
              {paused&&!phase3Cleared&&!rickDead&&<div className="pause-overlay">
                <span className="eyebrow" style={{ color: "#ffd166", letterSpacing: "0.2em", fontSize: "12px", fontWeight: 950 }}>FASE {String(currentPhase).padStart(2,"0")} · {currentPhaseInfo.title.toUpperCase()}</span>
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
                <div className="pause-menu-actions">
                  <button onClick={()=>setPaused(false)}>CONTINUAR</button>
                  <button className="secondary" onClick={() => { setIsKeyConfigOpen(false); setIsDescModalOpen(true); }}>DESCRIÇÃO DA FASE</button>
                  <button className="secondary" onClick={() => { setIsDescModalOpen(false); setListeningAction(null); setIsKeyConfigOpen(true); }}>CONFIG TECLADO</button>
                  <button className="secondary" onClick={toggleFullscreen}>{isFullscreen ? "SAIR DA TELA CHEIA" : "TELA CHEIA"}</button>
                  <button className="secondary" onClick={exitToTitle}>MENU PRINCIPAL</button>
                </div>
              </div>}
              {paused&&isDescModalOpen&&!phase3Cleared&&!rickDead&&(
                <div className="pause-overlay pause-modal-backdrop">
                  <div className="pause-modal-card" role="dialog" aria-modal="true" aria-labelledby="phase-desc-title">
                    <span className="eyebrow">{currentPhaseInfo.subtitle}</span>
                    <h2 id="phase-desc-title">{currentPhaseInfo.title}</h2>
                    <p className="pause-modal-desc">{currentPhaseInfo.desc}</p>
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
                    ) : currentPhase===10 ? (
                      <div className="stage-list"><span className="active">01 · Salas e Cozinha (Térreo)</span><span>02 · Quartos (Andar Superior)</span><span>03 · Subsolo e Saída da Mansão</span></div>
                    ) : currentPhase===11 ? (
                      <div className="stage-list"><span className="active">01 · Escuridão e lanterna</span><span>02 · Quartos abertos</span><span>03 · Suíte Principal</span></div>
                    ) : (
                      <div className="stage-list"><span className="active">01 · Arena subterrânea</span><span>02 · Guardião desperto</span><span>03 · Derrote o chefe</span></div>
                    )}
                    <div className="stat"><span>Checkpoint</span><b>{progress.checkpoint}</b></div>
                    <div className="stat"><span>Eliminações</span><b>{progress.totalKills}</b></div>
                    {currentPhase===3||currentPhase===9||currentPhase===11 ? (
                      <p className="hint">
                        Mover/orbitar: {formatKeyLabel(keyBindings.moveUp)}/{formatKeyLabel(keyBindings.moveLeft)}/{formatKeyLabel(keyBindings.moveDown)}/{formatKeyLabel(keyBindings.moveRight)} ou setas · Travar mira (Z-Targeting): {formatKeyLabel(keyBindings.lockOn)} ou Tab · Trocar alvo: {formatKeyLabel(keyBindings.cycleLock)} · Atirar: clique esquerdo / {formatKeyLabel(keyBindings.attack)} · Corpo a corpo / Chute direcionado: {formatKeyLabel(keyBindings.grab)} ou {formatKeyLabel(keyBindings.headKick)} · Trocar arma (Escopeta/Foice): {formatKeyLabel(keyBindings.switchWeapon)} · Zoom sobre o ombro: botão direito / {formatKeyLabel(keyBindings.ads)} · Recarregar: {formatKeyLabel(keyBindings.reload)} · Pulo / Salto lateral: {formatKeyLabel(keyBindings.jump)}.
                      </p>
                    ) : (
                      <>
                        <p className="hint">
                          Mover: {formatKeyLabel(keyBindings.moveUp)}/{formatKeyLabel(keyBindings.moveLeft)}/{formatKeyLabel(keyBindings.moveDown)}/{formatKeyLabel(keyBindings.moveRight)}, setas, joystick virtual ou clique do mouse no chão (point &amp; click) · Soco/ataque: {formatKeyLabel(keyBindings.attack)} · Agarrão: {formatKeyLabel(keyBindings.grab)} · Pulo: {formatKeyLabel(keyBindings.jump)} · Abaixar: {formatKeyLabel(keyBindings.crouch)} · Chute: {formatKeyLabel(keyBindings.headKick)} · Deslizar: {formatKeyLabel(keyBindings.slide)} · Pegar/arremessar objetos e partes de monstros: {formatKeyLabel(keyBindings.pickup)} ou G no teclado (ou botão PEGAR/ARREM.).
                        </p>
                        <p className="hint">
                          Sequência de armas: mãos → cano → facão → escopeta. A entrada da mansão leva à Fase 02; a escadaria leva à Fase 03; o corredor conduz ao porão, à masmorra, ao cemitério, ao laboratório de Dr. West e à trilha da floresta.
                        </p>
                      </>
                    )}
                    <div className="pause-modal-footer">
                      <button onClick={() => setIsDescModalOpen(false)}>FECHAR</button>
                    </div>
                  </div>
                </div>
              )}
              {paused&&isKeyConfigOpen&&!phase3Cleared&&!rickDead&&(
                <div className="pause-overlay pause-modal-backdrop">
                  <div className="pause-modal-card keyconfig-modal-card" role="dialog" aria-modal="true" aria-labelledby="key-config-title">
                    <span className="eyebrow">CONTROLES DO TECLADO</span>
                    <h2 id="key-config-title">CONFIGURAR TECLADO</h2>
                    <p className="pause-modal-subtitle">
                      {listeningAction
                        ? "Pressione a nova tecla desejada no teclado (ESC cancela)."
                        : "Clique em uma tecla para alterar as ações e movimentos do Rick."}
                    </p>
                    <div className="keyconfig-scroll">
                      {(["Movimentação", "Ações e Combate", "Combate TPS (Fases 03, 09 e 11)"] as KeyBindingCategory[]).map((category) => (
                        <div key={category} className="keyconfig-category">
                          <h3>{category}</h3>
                          <div className="keyconfig-list">
                            {KEY_BINDING_META.filter((item) => item.category === category).map((item) => {
                              const isListening = listeningAction === item.id;
                              return (
                                <div key={item.id} className="keyconfig-row">
                                  <span>{item.label}</span>
                                  <button
                                    type="button"
                                    className={`keyconfig-key-btn${isListening ? " is-listening" : ""}`}
                                    onClick={() => setListeningAction(isListening ? null : item.id)}
                                  >
                                    {isListening ? "PRESSIONE..." : formatKeyLabel(keyBindings[item.id])}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pause-modal-footer">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          setListeningAction(null);
                          setKeyBindings({ ...DEFAULT_KEY_BINDINGS });
                        }}
                      >
                        RESTAURAR PADRÃO
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setListeningAction(null);
                          setIsKeyConfigOpen(false);
                        }}
                      >
                        FECHAR
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {rickDead&&<div className="pause-overlay rick-death-overlay">
                <span className="eyebrow">FIM DE JOGO</span>
                <h2>RICK MORREU</h2>
                <p className="victory-stats">{rickDeathReason}</p>
                <div className="victory-actions">
                  <button onClick={()=>startGame(currentPhase)}>REINICIAR FASE</button>
                  <button className="secondary" onClick={()=>{setRickDead(false);exitToTitle();}}>MENU INICIAL</button>
                </div>
              </div>}
              {phase3Cleared&&<div className="pause-overlay victory-overlay">
                <span className="eyebrow">CAMPANHA CONCLUÍDA</span>
                <h2>FIM DO PESADELO</h2>
                <p className="victory-stats">Pontuação: {progress.totalScore.toLocaleString("pt-BR")} · Eliminações: {progress.totalKills}</p>
                <div className="victory-actions">
                  <button onClick={()=>startGame()}>JOGAR NOVAMENTE</button>
                  <button className="secondary" onClick={exitToTitle}>MENU INICIAL</button>
                </div>
              </div>}
            </div>
          </section>
        </>
      )}
      {screen==="playing"&&!isFullscreen&&<footer>BUILD 0.2.0 · 11 FASES: EXPLORAÇÃO 3D, BEAT ’EM UP 2,5D, TPS E LABIRINTO</footer>}
    </main>
    </AppErrorBoundary>
  );
}