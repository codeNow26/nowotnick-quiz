import { useCallback, useEffect, useRef, useState } from 'react';
import { readUpdateSelection } from './app-version-update';
import { CATEGORIES, POINT_VALUES, type Category } from './jeopardy-data';
import { loadQuizData, saveQuizData, type LoadedQuiz, type QuizMeta, type QuizTarget, type QuizSlot } from './quiz-repository';
export { QUIZ_IDS, type QuizSlot } from './quiz-repository';
export const DEFAULT_TITLE = 'Nowotnick Quiz';
export const DEFAULT_SUBTITLE = 'Quiz halt.';

export function useCategories(customId?: string) {
  const [quizSlot, setQuizSlot] = useState<QuizSlot>(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<QuizMeta>({ title: DEFAULT_TITLE, subtitle: DEFAULT_SUBTITLE });
  const [loading, setLoading] = useState(true);
  const [loadedSlot, setLoadedSlot] = useState<QuizSlot | null>(null);
  const [loadError, setLoadError] = useState('');
  const version = useRef(0);
  const loaded = useRef<{ target: QuizTarget; snapshot: LoadedQuiz } | null>(null);
  const saving = useRef(false);
  const loadQuiz = useCallback(async (slot: QuizSlot = 1) => {
    const request = ++version.current;
    const target: QuizTarget = customId ? { kind: 'custom', id: customId } : { kind: 'legacy', slot };
    loaded.current = null;
    setLoading(true); setLoadError(''); setQuizSlot(slot);
    try {
      const snapshot = await loadQuizData(target);
      if (request !== version.current) return;
      loaded.current = { target, snapshot };
      setCategories(snapshot.data.categories); setMeta(snapshot.data.meta); setLoadedSlot(slot);
    } catch (error) {
      if (request === version.current) setLoadError(error instanceof Error ? error.message : 'Quiz konnte nicht geladen werden.');
    } finally { if (request === version.current) setLoading(false); }
  }, [customId]);
  useEffect(() => {
    const slot = customId ? 1 : (readUpdateSelection()?.slot ?? 1);
    void loadQuiz(slot);
    return () => { version.current++; loaded.current = null; };
  }, [loadQuiz, customId]);
  const save = async (next: Category[], nextMeta: QuizMeta) => {
    const current = loaded.current;
    if (!current || saving.current) throw new Error('Quiz ist noch nicht bereit oder wird gerade gespeichert.');
    const request = version.current;
    saving.current = true;
    try {
      const payload = { ...current.snapshot.data, categories: next, meta: nextMeta };
      const snapshot = await saveQuizData(current.target, current.snapshot, payload);
      if (request !== version.current) return;
      loaded.current = { target: current.target, snapshot };
      setCategories(snapshot.data.categories); setMeta(snapshot.data.meta);
    } finally { saving.current = false; }
  };
  const reset = async () => {
    await save(structuredClone(CATEGORIES), { title: customId ? meta.title : quizSlot === 1 ? DEFAULT_TITLE : `Quiz ${quizSlot}`, subtitle: DEFAULT_SUBTITLE });
  };
  const editorTarget: QuizTarget = customId ? { kind:'custom', id:customId } : { kind:'legacy', slot:quizSlot };
  const applySaved = (snapshot:LoadedQuiz) => {
    if(loaded.current?.snapshot.id!==snapshot.id) return;
    loaded.current={target:loaded.current.target,snapshot};
    setCategories(snapshot.data.categories);setMeta(snapshot.data.meta);
  };
  return { editorTarget, editorSource:loaded.current?.snapshot, applySaved, categories, meta, save, reset, quizSlot, loadedSlot, loadQuiz, loading, loadError, pointValues: POINT_VALUES };
}
