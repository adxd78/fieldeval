import { create } from 'zustand';
import {
  annotationKey,
  type AnnotationMap,
  type EvalRun,
  type FailureMode,
  type HumanAnnotation,
} from '../core/types/eval';
import { loadWorkspaceState, saveWorkspaceState } from '../core/storage/indexedDb';
import { BUILTIN_SAMPLE_RUNS } from '../data/sampleRuns';

export type ActiveTab = 'overview' | 'compare' | 'inspector';

interface EvalStoreState {
  runs: EvalRun[];
  baselineRunId: string;
  candidateRunId: string;
  activeTab: ActiveTab;
  selectedCaseId: string | null;
  annotations: AnnotationMap;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  setActiveTab: (tab: ActiveTab) => void;
  setBaselineRunId: (id: string) => void;
  setCandidateRunId: (id: string) => void;
  swapRuns: () => void;
  selectCase: (caseId: string | null, switchToInspector?: boolean) => void;
  addRun: (run: EvalRun, assignAs?: 'baseline' | 'candidate') => void;
  deleteRun: (runId: string) => void;
  upsertAnnotation: (
    runId: string,
    caseId: string,
    patch: {
      failureMode?: FailureMode;
      overridePassed?: boolean;
      notes?: string;
    }
  ) => void;
  clearAnnotation: (runId: string, caseId: string) => void;
}

function persist(
  runs: EvalRun[],
  annotations: AnnotationMap,
  baselineRunId?: string,
  candidateRunId?: string
): void {
  const customRuns = runs.filter((r) => r.sourceFormat !== 'builtin');
  void saveWorkspaceState({ customRuns, annotations, baselineRunId, candidateRunId });
}

function deduplicateRuns(runs: EvalRun[]): EvalRun[] {
  const seen = new Map<string, number>();
  return runs.map((run) => {
    const count = seen.get(run.id) ?? 0;
    seen.set(run.id, count + 1);
    if (count === 0) return run;
    return {
      ...run,
      id: `${run.id}-${count + 1}`,
      name: `${run.name} (${count + 1})`,
    };
  });
}

export const useEvalStore = create<EvalStoreState>((set, get) => ({
  runs: BUILTIN_SAMPLE_RUNS,
  baselineRunId: BUILTIN_SAMPLE_RUNS[0].id,
  candidateRunId: BUILTIN_SAMPLE_RUNS[1].id,
  activeTab: 'overview',
  selectedCaseId: BUILTIN_SAMPLE_RUNS[1].cases[8]?.id ?? BUILTIN_SAMPLE_RUNS[1].cases[0]?.id ?? null,
  annotations: {},
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const saved = await loadWorkspaceState();
    if (!saved) {
      set({ hydrated: true });
      return;
    }
    const existingIds = new Set(BUILTIN_SAMPLE_RUNS.map((r) => r.id));
    const mergedRuns = deduplicateRuns([
      ...BUILTIN_SAMPLE_RUNS,
      ...(saved.customRuns ?? []).filter((r) => !existingIds.has(r.id)),
    ]);
    const idSet = new Set(mergedRuns.map((r) => r.id));
    const nextBaseline =
      saved.baselineRunId && idSet.has(saved.baselineRunId)
        ? saved.baselineRunId
        : BUILTIN_SAMPLE_RUNS[0].id;
    const nextCandidate =
      saved.candidateRunId && idSet.has(saved.candidateRunId)
        ? saved.candidateRunId
        : (BUILTIN_SAMPLE_RUNS[1]?.id ?? BUILTIN_SAMPLE_RUNS[0].id);

    set({
      runs: mergedRuns,
      baselineRunId: nextBaseline,
      candidateRunId: nextCandidate,
      annotations: saved.annotations ?? {},
      hydrated: true,
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  setBaselineRunId: (id) =>
    set((state) => {
      persist(state.runs, state.annotations, id, state.candidateRunId);
      return { baselineRunId: id };
    }),

  setCandidateRunId: (id) =>
    set((state) => {
      const nextRun = state.runs.find((r) => r.id === id);
      persist(state.runs, state.annotations, state.baselineRunId, id);
      return {
        candidateRunId: id,
        selectedCaseId: nextRun?.cases[0]?.id ?? state.selectedCaseId,
      };
    }),

  swapRuns: () =>
    set((state) => {
      const nextBaseline = state.candidateRunId;
      const nextCandidate = state.baselineRunId;
      persist(state.runs, state.annotations, nextBaseline, nextCandidate);
      return {
        baselineRunId: nextBaseline,
        candidateRunId: nextCandidate,
      };
    }),

  selectCase: (caseId, switchToInspector = false) =>
    set((state) => ({
      selectedCaseId: caseId,
      activeTab: switchToInspector ? 'inspector' : state.activeTab,
    })),

  addRun: (run, assignAs = 'candidate') =>
    set((state) => {
      // Guarantee unique ID even if user re-imports the same JSON file
      const idExists = state.runs.some((r) => r.id === run.id);
      const safeRun: EvalRun = idExists
        ? {
            ...run,
            id: `${run.id}-${Date.now().toString(36)}`,
          }
        : run;
      const nextRuns = [...state.runs, safeRun];
      const nextBaseline = assignAs === 'baseline' ? safeRun.id : state.baselineRunId;
      const nextCandidate = assignAs === 'candidate' ? safeRun.id : state.candidateRunId;
      persist(nextRuns, state.annotations, nextBaseline, nextCandidate);
      return {
        runs: nextRuns,
        baselineRunId: nextBaseline,
        candidateRunId: nextCandidate,
        selectedCaseId: safeRun.cases[0]?.id ?? state.selectedCaseId,
      };
    }),

  deleteRun: (runId) =>
    set((state) => {
      const target = state.runs.find((r) => r.id === runId);
      if (!target || target.sourceFormat === 'builtin') return state;
      const nextRuns = state.runs.filter((r) => r.id !== runId);
      const nextBaseline = state.baselineRunId === runId ? nextRuns[0].id : state.baselineRunId;
      const nextCandidate =
        state.candidateRunId === runId ? (nextRuns[1]?.id ?? nextRuns[0].id) : state.candidateRunId;
      persist(nextRuns, state.annotations, nextBaseline, nextCandidate);
      return {
        runs: nextRuns,
        baselineRunId: nextBaseline,
        candidateRunId: nextCandidate,
      };
    }),

  upsertAnnotation: (runId, caseId, patch) =>
    set((state) => {
      const key = annotationKey(runId, caseId);
      const prev = state.annotations[key];
      const nextAnn: HumanAnnotation = {
        failureMode: patch.failureMode !== undefined ? patch.failureMode : prev?.failureMode,
        overridePassed:
          patch.overridePassed !== undefined ? patch.overridePassed : prev?.overridePassed,
        notes: patch.notes !== undefined ? patch.notes : (prev?.notes ?? ''),
        reviewedAt: new Date().toISOString(),
        reviewer: 'FDE Local',
      };
      const nextAnnotations = { ...state.annotations, [key]: nextAnn };
      persist(state.runs, nextAnnotations);
      return { annotations: nextAnnotations };
    }),

  clearAnnotation: (runId, caseId) =>
    set((state) => {
      const key = annotationKey(runId, caseId);
      const nextAnnotations = { ...state.annotations };
      delete nextAnnotations[key];
      persist(state.runs, nextAnnotations);
      return { annotations: nextAnnotations };
    }),
}));
