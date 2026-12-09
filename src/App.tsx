import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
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

function BrandMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2.5L21.5 12L12 21.5L2.5 12L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M12 7.5L16.5 12L12 16.5L7.5 12L12 7.5Z"
        fill="var(--action)"
      />
    </svg>
  );
}

function getSystemScheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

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
  const [progress, setProgress] = useState({ phase: 'Carregando banco de dados...', percent: 0, evaluations: 0 });
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [selectedBuild, setSelectedBuild] = useState<EvaluatedBuild | null>(null);
  const [resolvedScheme, setResolvedScheme] = useState<'light' | 'dark'>(() => {
    return readStoredScheme() ?? getSystemScheme();
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      const stored = readStoredScheme();
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) meta.content = stored ?? 'light dark';
      setResolvedScheme(stored ?? (mq.matches ? 'dark' : 'light'));
    };
    mq.addEventListener('change', sync);
    window.addEventListener('storage', sync);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleColorScheme = () => {
    const sys = getSystemScheme();
    const target: 'light' | 'dark' = resolvedScheme === 'dark' ? 'light' : 'dark';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    try {
      if (target === sys) {
        localStorage.removeItem('color-scheme');
        if (meta) meta.content = 'light dark';
      } else {
        localStorage.setItem('color-scheme', target);
        if (meta) meta.content = target;
      }
    } catch {
      if (meta) meta.content = target;
    }
    setResolvedScheme(target);
  };

  const workerRef = useRef<Worker | null>(null);
  const workerReadyRef = useRef(false);
  const reqIdRef = useRef(0);
  const initialRunDoneRef = useRef(false);

  const triggerOptimize = useCallback((cfg: OptimizationConfig) => {
    if (!workerRef.current || !workerReadyRef.current) return;
    const requestId = ++reqIdRef.current;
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

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'ready') {
        workerReadyRef.current = true;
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

  return (
    <div className="min-h-screen bg-[var(--g-main)] text-[var(--ink)]">
      <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[var(--g-main)]">
        <div className="relative mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-6">
          <a className="skip-link" href="#main">
            Pular para o conteúdo
          </a>

          <div className="flex items-center gap-3">
            <BrandMark />
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-[17px] font-semibold tracking-tight text-[var(--ink)]">
                WynnOpt
              </h1>
              <span className="hidden sm:inline text-[13px] text-[var(--muted)]">
                Otimizador matemático de builds · Níveis 1–{db?.meta.maxLevel ?? 120}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono-num text-[13px] text-[var(--muted)]">
            {db && (
              <span>
                {db.meta.itemCount.toLocaleString('pt-BR')} itens · {db.meta.setCount} sets
              </span>
            )}
            {result && (
              <span className="hidden md:inline">
                {result.stats.evaluationsCount.toLocaleString('pt-BR')} evals · {result.stats.durationMs} ms
              </span>
            )}
            <button
              type="button"
              onClick={toggleColorScheme}
              className="btn-secondary !h-8 !px-2.5"
              aria-label={resolvedScheme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
              title={resolvedScheme === 'dark' ? 'Modo claro' : 'Modo escuro'}
            >
              {resolvedScheme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Escuro</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main
        id="main"
        className="mx-auto grid max-w-[1380px] grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-[332px_1fr]"
      >
        <ConfigSidebar
          db={db}
          config={config}
          onChange={setConfig}
          onRun={() => triggerOptimize(config)}
          isRunning={isRunning}
        />

        <div className="min-w-0 space-y-6">
          {dbError && (
            <div className="rounded-[var(--r-md)] border border-[var(--danger)] bg-[var(--g-alt)] p-4 text-[14px] text-[var(--ink)]">
              Erro: {dbError}
            </div>
          )}

          {isRunning && (
            <div className="rounded-[var(--r-md)] border border-[var(--line-strong)] bg-[var(--g-alt)] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[var(--ink)]">{progress.phase}</span>
                <span className="font-mono-num text-[var(--muted)]">
                  {progress.percent}% · {progress.evaluations.toLocaleString('pt-BR')} evals
                </span>
              </div>
              <progress value={progress.percent} max={100} className="wynn-progress" />
            </div>
          )}

          {/* Top-level Workspace Tabs */}
          {result && (
            <nav
              aria-label="Seções do resultado"
              className="flex flex-wrap items-center gap-1 border-b border-[var(--line)]"
            >
              {(
                [
                  ['build', 'Build e equipamentos', null],
                  [
                    'atree',
                    'Ability tree (por nível)',
                    result.abilityTree
                      ? `${result.abilityTree.apUsed}/${result.abilityTree.apBudget} AP`
                      : null,
                  ],
                  [
                    'pareto',
                    'Fronteira de Pareto',
                    result.paretoFront.length > 0 ? String(result.paretoFront.length) : null,
                  ],
                ] as const
              ).map(([tabKey, label, badge]) => {
                const active = activeTab === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`relative -mb-px flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-[14px] font-medium transition ${
                      active
                        ? 'border-[var(--action)] text-[var(--ink)]'
                        : 'border-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span>{label}</span>
                    {badge && (
                      <span className="font-mono-num text-[13px] text-[var(--muted)]">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {activeTab === 'build' && selectedBuild && (
            <BuildDetails
              build={selectedBuild}
              config={config}
              onToggleLock={handleToggleLock}
            />
          )}

          {activeTab === 'atree' &&
            (result?.abilityTree && db?.atrees?.[result.abilityTree.wynnClass] ? (
              <AbilityTreePanel
                nodes={db.atrees[result.abilityTree.wynnClass]!}
                solution={result.abilityTree}
              />
            ) : (
              <div className="rounded-[var(--r-md)] border border-[var(--line)] bg-[var(--g-alt)] p-6 text-[14px] text-[var(--muted)]">
                Ative a opção <strong>Ability tree ótima</strong> na barra lateral e clique em <strong>Otimizar build</strong> para gerar a progressão nível a nível.
              </div>
            ))}

          {activeTab === 'pareto' && result && result.paretoFront.length > 0 && (
            <div className="space-y-6">
              <ParetoScatter
                builds={result.paretoFront}
                selectedId={selectedBuild?.id ?? null}
                onSelect={(b) => {
                  setSelectedBuild(b);
                }}
              />
              <ParetoTable
                builds={result.paretoFront}
                selectedId={selectedBuild?.id ?? null}
                onSelect={(b) => {
                  setSelectedBuild(b);
                }}
              />
            </div>
          )}

          {!isRunning && result && !result.bestBuild && (
            <div className="rounded-[var(--r-md)] border border-[var(--line-strong)] bg-[var(--g-alt)] p-6 text-[14px] text-[var(--ink-secondary)]">
              Nenhum item elegível encontrado para um ou mais slots neste nível com os filtros atuais.
              Aumente o nível ou libere filtros como Untradables, Quest ou Dungeon.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
