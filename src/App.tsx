import { useCallback, useEffect, useRef, useState } from 'react';
import { CLASS_INFO, ARCHETYPE_PRESETS } from './engine/constants';
import { Modal } from './components/Modal';
import { ExportBuild } from './components/BuildDetails';
import {
  Moon,
  Sun,
  CircleHelp,
  Database,
  CircleCheck,
  TriangleAlert,
  SlidersHorizontal,
  Backpack,
  Network,
  ChartScatter,
  ArrowRight,
} from 'lucide-react';
import { ConfigSidebar } from './components/ConfigSidebar';
import { BuildDetails } from './components/BuildDetails';
import { AbilityTreePanel } from './components/AbilityTreePanel';
import { ParetoScatter } from './components/ParetoScatter';
import { ParetoTable } from './components/ParetoTable';
import type { WorkerRequest, WorkerResponse } from './engine/optimizer.worker';
import type {
  EquipSlot,
  EvaluatedBuild,
  OptimizationConfig,
  OptimizationResult,
  WynnDatabase,
} from './engine/types';

const DEFAULT_CONFIG: OptimizationConfig = {
  wynnClass: 'mage',
  level: 105,
  archetypeId: 'mage-riftwalker',
  playstyle: 'spell',
  optimizeAbilityTree: true,
  abilityTreeFocusArchetype: 'Riftwalker',
  rollMode: 'max',
  weights: {
    dps: 85,
    ehp: 55,
    sustain: 45,
    xpBonus: 0,
    walkSpeed: 15,
  },
  constraints: {
    minEhp: 20000,
    minManaRegen: 0,
    minWalkSpeed: -50,
    minXpBonus: 0,
  },
  filters: {
    allowMythic: false,
    allowFabled: true,
    allowUntradable: true,
    allowQuest: true,
    allowDungeon: true,
    usePowders: true,
    maxPowderTier: 6,
    allowNoMajorNegativeHp: true,
  },
  lockedItems: {},
};

function readStoredScheme(): 'light' | 'dark' | null {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [db, setDb] = useState<WynnDatabase | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [config, setConfig] = useState<OptimizationConfig>(DEFAULT_CONFIG);
  const [activeTab, setActiveTab] = useState<'build' | 'atree' | 'pareto'>('build');
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({
    phase: 'Carregando banco de dados...',
    percent: 0,
    evaluations: 0,
  });
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [selectedBuild, setSelectedBuild] = useState<EvaluatedBuild | null>(null);
  const [panel, setPanel] = useState<'config' | 'help' | null>(null);
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 920px)').matches);
  const [resolvedScheme, setResolvedScheme] = useState(readStoredScheme() ?? 'dark');
  const [applied, setApplied] = useState(DEFAULT_CONFIG);
  const requested = useRef(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mq = matchMedia('(max-width: 920px)');
    const resize = () => {
      setMobile(mq.matches);
      if (!mq.matches) setPanel((p) => (p === 'config' ? null : p));
    };
    const sync = () => setResolvedScheme(readStoredScheme() ?? 'dark');
    mq.addEventListener('change', resize);
    window.addEventListener('storage', sync);
    return () => {
      mq.removeEventListener('change', resize);
      window.removeEventListener('storage', sync);
    };
  }, []);
  useEffect(() => {
    document.documentElement.style.colorScheme = resolvedScheme;
  }, [resolvedScheme]);

  const toggleColorScheme = () => {
    const target = resolvedScheme === 'dark' ? 'light' : 'dark';
    setResolvedScheme(target);
    try {
      localStorage.setItem('color-scheme', target);
    } catch {
      /* private browsing */
    }
  };

  const workerRef = useRef<Worker | null>(null);
  const workerReadyRef = useRef(false);
  const reqIdRef = useRef(0);
  const initialRunDoneRef = useRef(false);

  const triggerOptimize = useCallback((cfg: OptimizationConfig) => {
    if (!workerRef.current || !workerReadyRef.current) return;
    const requestId = ++reqIdRef.current;
    setDbError(null);
    requested.current = cfg;
    setIsRunning(true);
    setProgress({ phase: 'Iniciando otimizador...', percent: 2, evaluations: 0 });
    workerRef.current.postMessage({
      type: 'optimize',
      requestId,
      config: cfg,
    } satisfies WorkerRequest);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const worker = new Worker(new URL('./engine/optimizer.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onerror = () => {
      setDbError('O cálculo foi interrompido.');
      setIsRunning(false);
      setReady(false);
    };
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'ready') {
        workerReadyRef.current = true;
        setReady(true);
        if (!initialRunDoneRef.current) {
          initialRunDoneRef.current = true;
          triggerOptimize(DEFAULT_CONFIG);
        }
      } else if (msg.type === 'progress') {
        if (msg.requestId === reqIdRef.current) {
          setProgress({
            phase: msg.phase,
            percent: msg.percent,
            evaluations: msg.evaluations,
          });
        }
      } else if (msg.type === 'result') {
        if (msg.requestId === reqIdRef.current) {
          setApplied(requested.current);
          setResult(msg.result);
          setSelectedBuild(msg.result.bestBuild);
          setIsRunning(false);
        }
      } else if (msg.type === 'error') {
        if (msg.requestId === reqIdRef.current) {
          setDbError(msg.message);
          setIsRunning(false);
        }
      }
    };

    fetch(`${import.meta.env.BASE_URL}data/wynn-db.json?v=${encodeURIComponent(__WYNN_DB_VERSION__)}`, {
      cache: 'no-cache',
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar /data/wynn-db.json`);
        return res.json() as Promise<WynnDatabase>;
      })
      .then((data) => {
        if (cancelled) return;
        setDb(data);
        worker.postMessage({ type: 'init', db: data } satisfies WorkerRequest);
      })
      .catch((err) => {
        if (!cancelled) setDbError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      worker.terminate();
    };
  }, [triggerOptimize]);

  const handleToggleLock = (slot: EquipSlot, itemId: string) => {
    const nextLocked = { ...config.lockedItems };
    if (nextLocked[slot] === itemId) delete nextLocked[slot];
    else nextLocked[slot] = itemId;
    setConfig({ ...config, lockedItems: nextLocked });
  };

  const pending = JSON.stringify(config) !== JSON.stringify(applied);
  const rank = result ? result.paretoFront.findIndex((b) => b.id === selectedBuild?.id) + 1 : 0;
  const preset = ARCHETYPE_PRESETS.find((p) => p.id === applied.archetypeId);
  const sidebar = (
    <ConfigSidebar
      db={db}
      config={config}
      onChange={setConfig}
      onReset={() => setConfig(DEFAULT_CONFIG)}
      pending={pending}
      onRun={() => {
        triggerOptimize(config);
        setPanel(null);
        setActiveTab('build');
        window.scrollTo(0, 0);
      }}
      isRunning={isRunning || !ready}
    />
  );
  const showBuild = () => {
    setActiveTab('build');
    window.scrollTo(0, 0);
  };
  const tabs = [
    ['build', 'Build', 'Build', Backpack],
    ['atree', 'Habilidades', 'Árvore de habilidades', Network],
    ['pareto', 'Comparar', 'Comparar builds', ChartScatter],
  ] as const;

  return (
    <>
      <header className="topbar">
        <a className="skip-link" href="#main">
          Pular para o conteúdo
        </a>
        <div className="bar-wrap">
          <div className="brand">
            <img src="./mark.svg" alt="" />
            Wynn<span>Opt</span>
          </div>
          <span className="tagline">Otimizador de builds</span>
          <div className="tools">
            {mobile && (
              <button className="mobile-config" onClick={() => setPanel('config')}>
                <SlidersHorizontal size={15} />
                Configurar{pending && <i />}
              </button>
            )}
            {db && (
              <span className="database">
                <Database size={15} /> {db.meta.itemCount.toLocaleString('pt-BR')} itens · {db.meta.setCount}{' '}
                sets
              </span>
            )}
            <button onClick={() => setPanel('help')} aria-label="Como usar">
              <CircleHelp size={18} />
              <span>Como usar</span>
            </button>
            <button
              onClick={toggleColorScheme}
              aria-label={resolvedScheme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
            >
              {resolvedScheme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            </button>
          </div>
        </div>
      </header>
      <div className="layout">
        {!mobile && sidebar}
        <main id="main">
          {dbError && (
            <div className="notice" role="alert">
              {dbError}
              <button className="btn-secondary" onClick={() => location.reload()}>
                Recarregar
              </button>
            </div>
          )}
          {(isRunning || (!result && !dbError)) && (
            <div className="notice loading" role="status">
              <div>
                {progress.phase} <strong>{progress.percent}%</strong>
              </div>
              <progress value={progress.percent} max={100} className="wynn-progress" />
            </div>
          )}
          {result && (
            <>
              <div className="landscape">
                <div className="eyebrow">
                  {CLASS_INFO[applied.wynnClass].name}
                  <i /> Nível {applied.level}
                </div>
                <h1>{preset?.name.split(' (')[0]}</h1>
                {selectedBuild && (
                  <div className="status">
                    {selectedBuild.constraintsMet ? (
                      <span>
                        <CircleCheck size={16} />
                        Build válida
                      </span>
                    ) : (
                      <span className="warning">
                        <TriangleAlert size={16} />
                        Build parcial
                      </span>
                    )}
                    <b>
                      Score{' '}
                      {selectedBuild.score.toLocaleString('pt-BR', {
                        minimumFractionDigits: 3,
                        maximumFractionDigits: 3,
                      })}
                    </b>
                    <b className="capitalize">{applied.playstyle}</b>
                  </div>
                )}
              </div>
              <nav className="tabs" aria-label="Seções do resultado">
                {tabs.map(([key, short, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={activeTab === key}
                    onClick={() => setActiveTab(key)}
                  >
                    <Icon size={18} />
                    {mobile ? short : label}
                    {key === 'pareto' && <small>{result.paretoFront.length}</small>}
                  </button>
                ))}
                {selectedBuild && <ExportBuild config={applied} build={selectedBuild} />}
              </nav>
              {!isRunning && pending && (
                <div className="notice changes" role="status">
                  Alterações pendentes. Otimize para atualizar a build.
                  <button onClick={() => setConfig(applied)}>Desfazer</button>
                </div>
              )}
              {activeTab === 'build' && selectedBuild && (
                <BuildDetails
                  build={selectedBuild}
                  config={applied}
                  draft={config}
                  onToggleLock={handleToggleLock}
                />
              )}
              {activeTab === 'atree' &&
                (result.abilityTree && db?.atrees?.[result.abilityTree.wynnClass] ? (
                  <AbilityTreePanel
                    nodes={db.atrees[result.abilityTree.wynnClass]!}
                    solution={result.abilityTree}
                  />
                ) : (
                  <p>
                    Ative a árvore de habilidades na configuração e otimize novamente para ver a progressão.
                  </p>
                ))}
              {activeTab === 'pareto' && selectedBuild && (
                <>
                  <div className="comparison" aria-live="polite">
                    <div>
                      <strong>
                        {rank ? '#' + rank : 'Recomendada'} · {selectedBuild.slots.weapon.name}
                      </strong>
                      <p>
                        {Math.round(selectedBuild.metrics.dps).toLocaleString('pt-BR')} DPS ·{' '}
                        {Math.round(selectedBuild.metrics.ehp).toLocaleString('pt-BR')} EHP
                      </p>
                    </div>
                    <button className="btn-secondary" onClick={showBuild}>
                      Ver build <ArrowRight size={16} />
                    </button>
                  </div>
                  <div className="space-y-6">
                    <ParetoScatter
                      builds={result.paretoFront}
                      selectedId={selectedBuild.id}
                      onSelect={setSelectedBuild}
                    />
                    <ParetoTable
                      builds={result.paretoFront}
                      selectedId={selectedBuild.id}
                      onSelect={setSelectedBuild}
                    />
                  </div>
                </>
              )}
              {!isRunning && !result.bestBuild && activeTab !== 'atree' && (
                <div className="notice">
                  Faltam itens para preencher todos os espaços. Aumente o nível ou permita mais itens nos
                  filtros.
                </div>
              )}
              <footer>
                {result.stats.evaluationsCount.toLocaleString('pt-BR')} combinações avaliadas em{' '}
                {Math.round(result.stats.durationMs).toLocaleString('pt-BR')} ms
              </footer>
            </>
          )}
        </main>
      </div>
      {panel === 'config' && mobile && (
        <Modal label="Configuração da build" onClose={() => setPanel(null)} sheet>
          {sidebar}
        </Modal>
      )}
      {panel === 'help' && (
        <Modal label="Como usar o WynnOpt" onClose={() => setPanel(null)}>
          <h2>Como usar o WynnOpt</h2>
          <p>
            Escolha a classe, o nível e o arquétipo do seu personagem no Wynncraft. Ajuste as prioridades e
            clique em <strong>Otimizar build</strong>.
          </p>
          <p>
            <strong>DPS</strong> estima o dano por segundo. <strong>EHP</strong> é a vida efetiva após defesa
            e esquiva. A mana líquida desconta o custo da rotação.
          </p>
          <p>
            Toque em uma peça para ver os atributos. O cadeado mantém o item na próxima busca, mesmo que um
            filtro o exclua.
          </p>
          <p>
            Confira a ordem de desbloqueio em <strong>Habilidades</strong>. Em <strong>Comparar</strong>,
            escolha um ponto ou linha e use <strong>Ver build</strong> para abrir os equipamentos.
          </p>
          <p>
            O score depende dos pesos escolhidos. Uma build parcial não cumpre todos os mínimos ou excede os
            pontos disponíveis.
          </p>
        </Modal>
      )}
    </>
  );
}
