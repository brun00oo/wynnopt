import { runOptimization } from './optimizer';
import type { OptimizationConfig, OptimizationResult, WynnDatabase } from './types';

export type WorkerRequest =
  | { type: 'init'; db: WynnDatabase }
  | { type: 'optimize'; requestId: number; config: OptimizationConfig };

export type WorkerResponse =
  | { type: 'ready' }
  | { type: 'progress'; requestId: number; phase: string; percent: number; evaluations: number }
  | { type: 'result'; requestId: number; result: OptimizationResult }
  | { type: 'error'; requestId: number; message: string };

let cachedDb: WynnDatabase | null = null;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'init') {
    cachedDb = msg.db;
    self.postMessage({ type: 'ready' } satisfies WorkerResponse);
    return;
  }

  if (msg.type === 'optimize') {
    if (!cachedDb) {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        message: 'Banco de dados ainda não carregado no Web Worker.',
      } satisfies WorkerResponse);
      return;
    }

    try {
      const result = runOptimization(cachedDb, msg.config, (update) => {
        self.postMessage({
          type: 'progress',
          requestId: msg.requestId,
          phase: update.phase,
          percent: update.percent,
          evaluations: update.evaluations,
        } satisfies WorkerResponse);
      });

      self.postMessage({
        type: 'result',
        requestId: msg.requestId,
        result,
      } satisfies WorkerResponse);
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        message: err instanceof Error ? err.message : 'Erro desconhecido durante a otimização.',
      } satisfies WorkerResponse);
    }
  }
};
