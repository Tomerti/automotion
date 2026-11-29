import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAppStore } from '../../store/store';
import { Canvas } from '../canvas/Canvas';
import { useAutosave } from '../../persistence/useAutosave';
import { RunPanel } from '../player/RunPanel';
import { TraceExtraActions } from '../player/traceExtraActions';
import { TracePlayer } from '../player/TracePlayer';
import { TraceView } from '../player/TraceView';
import { CertificateDialog } from '../certificate/CertificateDialog';
import { TutorialCard } from '../tutorial/TutorialCard';
import { FinishedCard } from '../tutorial/FinishedCard';
import {
  closeCelebration,
  closeCertificate,
  lessonOpensPaused,
  lessonStopAt,
  requestLesson,
  useTutorial,
} from '../tutorial/tutorialStore';
import { WelcomeCard } from '../tutorial/WelcomeCard';
import { BugReportDialog } from './BugReportDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ControlsDialog } from './ControlsDialog';
import { RegexDialog } from './RegexDialog';
import { useControlsHelp, useWelcome } from './help';
import { usePasteLatex } from './pasteLatex';
import { HistoryBar } from './HistoryBar';
import { useHistoryOpen } from './historyPrefs';
import { importFile, isImportable } from './importFile';
import { IssuesChip } from './IssuesChip';
import { KindPill } from './KindPill';
import { toast } from './toastStore';
import { arrivedByLink, useSharedLink } from './useSharedLink';
import { Toasts } from './Toasts';
import { TopBar } from './TopBar';
import '../player/player.css';
import './App.css';

/**
 * Height of the floating dock (run pill or player), kept current as it changes. Trace views pad
 * their bottom by it (`--av-dock-h`), so nothing they fit to view ends up behind the player.
 */
function useDockHeight(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const measure = useCallback((): void => {
    if (ref.current) setHeight(ref.current.offsetHeight);
  }, []);
  // After every commit, before the paint, so a trace view opening with the player under it is
  // padded for the player from its first frame (the observer's update would land a frame late).
  useLayoutEffect(measure);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  return [ref, height];
}

export default function App(): React.JSX.Element {
  useAutosave({ onFail: (m) => toast(m, 'error') });
  usePasteLatex();
  useSharedLink();
  const trace = useAppStore((s) => s.trace);
  // A new trace remounts the player (resetting play and speed); one swapped in place keeps it.
  const traceKey = useAppStore((s) => s.traceKey);
  const stepIndex = useAppStore((s) => s.stepIndex);
  const setStep = useAppStore((s) => s.setStep);
  const closeTrace = useAppStore((s) => s.closeTrace);
  const [helpOpen, setHelpOpen] = useControlsHelp();
  // The Controls opened from the popup after the tutorial start on the Lessons tab.
  const [helpOnLessons, setHelpOnLessons] = useState(false);
  const [welcomeOpen, closeWelcome] = useWelcome(arrivedByLink());
  const [historyOpen, toggleHistory] = useHistoryOpen();
  const celebrating = useTutorial((s) => s.celebrating);
  const certificate = useTutorial((s) => s.certificate);
  // A number or null: stable, and re-read as the lesson moves on.
  const stopAt = useTutorial((s) => (trace ? lessonStopAt(trace, s) : null));
  const opensPaused = useTutorial((s) => (trace ? lessonOpensPaused(trace, s) : false));
  const step = trace?.steps[stepIndex];
  const [dockRef, dockHeight] = useDockHeight();

  return (
    <div
      className="av-app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        for (const f of Array.from(e.dataTransfer.files)) {
          if (isImportable(f.name)) void importFile(f);
        }
      }}
    >
      <TopBar
        onHelp={() => setHelpOpen(true)}
        historyOpen={historyOpen}
        onToggleHistory={toggleHistory}
      />
      <div className="av-body">
        {historyOpen && <HistoryBar />}
        <main
          className="av-canvas-area"
          data-history={historyOpen}
          style={{ '--av-dock-h': `${dockHeight}px` } as React.CSSProperties}
        >
          {trace ? <TraceView trace={trace} stepIndex={stepIndex} /> : <Canvas />}
          <KindPill />
          <TutorialCard />
          <div
            ref={dockRef}
            className="av-dock"
            data-testid="dock"
            data-mode={trace ? 'trace' : 'run'}
          >
            {/* Floats just above the run pill: the issues are what blocks Run. */}
            <IssuesChip />
            <RunPanel hidden={trace !== null} />
            {trace && step && (
              <TracePlayer
                key={traceKey}
                stepCount={trace.steps.length}
                index={stepIndex}
                onIndex={setStep}
                explanation={step.explanation}
                onClose={closeTrace}
                autoPlay={(trace.kind === 'run' || trace.kind === 'subset') && !opensPaused}
                stopAt={stopAt}
                extraActions={<TraceExtraActions trace={trace} stepIndex={stepIndex} />}
              />
            )}
          </div>
        </main>
        {/* In the body, not the app: on phones toasts are placed under the top bar from here. */}
        <Toasts />
      </div>
      <ConfirmDialog />
      <RegexDialog />
      <BugReportDialog />
      {helpOpen && (
        <ControlsDialog
          openOnLessons={helpOnLessons}
          onClose={() => {
            setHelpOpen(false);
            setHelpOnLessons(false);
          }}
          onStartLesson={(id) => {
            setHelpOpen(false);
            setHelpOnLessons(false);
            void requestLesson(id);
          }}
        />
      )}
      {welcomeOpen && (
        <WelcomeCard
          onClose={closeWelcome}
          onStart={() => {
            closeWelcome();
            void requestLesson('basics');
          }}
        />
      )}
      {celebrating && (
        <FinishedCard
          lesson={celebrating}
          onClose={closeCelebration}
          onSeeLessons={() => {
            setHelpOnLessons(true);
            setHelpOpen(true);
          }}
        />
      )}
      {certificate && <CertificateDialog mode={certificate} onClose={closeCertificate} />}
    </div>
  );
}
