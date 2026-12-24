import { useEffect, useState } from 'react';
import { Plus, Share2 } from 'lucide-react';
import { INITIAL_CLIENTS } from './data/clients';
import type { BodySystem, ClientProfile, SystemId } from './types/health';
import { AnatomyViewer3D } from './components/AnatomyViewer3D';
import { BiomarkerPanel } from './components/BiomarkerPanel';
import { CoachWorkspace } from './components/CoachWorkspace';
import { ImportLabModal } from './components/ImportLabModal';
import { ShareSummaryModal } from './components/ShareSummaryModal';

const STORAGE_KEY_NOTES = 'pulsebody_coach_notes_v1';
const STORAGE_KEY_HABITS = 'pulsebody_coach_habits_v1';

export function App() {
  const [clients, setClients] = useState<ClientProfile[]>(INITIAL_CLIENTS);
  const [clientId, setClientId] = useState<string>(INITIAL_CLIENTS[0].id);
  const [reportIdx, setReportIdx] = useState<number>(0);

  const [coachMode, setCoachMode] = useState<'coach' | 'client'>('coach');
  const [reportTab, setReportTab] = useState<'report' | 'learn'>('report');
  const [layerMode, setLayerMode] = useState<'all' | 'flagged'>('all');
  const [activeSystemId, setActiveSystemId] = useState<SystemId | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);

  const [showImport, setShowImport] = useState<boolean>(false);
  const [showShare, setShowShare] = useState<boolean>(false);

  const [selectedHabits, setSelectedHabits] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_HABITS);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [notesByKey, setNotesByKey] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_NOTES);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const currentClient = clients.find((c) => c.id === clientId) || clients[0];
  const currentReport = currentClient.reports[reportIdx] || currentClient.reports[0];
  const systems = currentReport.systems;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HABITS, JSON.stringify(Array.from(selectedHabits)));
    } catch {
      // ignore storage quota errors
    }
  }, [selectedHabits]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NOTES, JSON.stringify(notesByKey));
    } catch {
      // ignore storage quota errors
    }
  }, [notesByKey]);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setActiveSystemId((prev) => {
        if (!prev) return systems[0]?.id || null;
        const idx = systems.findIndex((s) => s.id === prev);
        if (idx >= 0 && idx < systems.length - 1) {
          return systems[idx + 1].id;
        }
        setIsAutoPlaying(false);
        return null;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [isAutoPlaying, systems]);

  const handleSelectSystem = (id: SystemId | null) => {
    setIsAutoPlaying(false);
    setActiveSystemId(id);
  };

  const handleStartTour = () => {
    setIsAutoPlaying(false);
    setActiveSystemId(systems[0]?.id || null);
  };

  const handleToggleHabit = (key: string) => {
    setSelectedHabits((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleChangeNote = (key: string, text: string) => {
    setNotesByKey((prev) => ({ ...prev, [key]: text }));
  };

  const handleImportClient = (
    name: string,
    subtitle: string,
    reportLabel: string,
    medications: string[],
    allergies: string[],
    importedSystems: BodySystem[]
  ) => {
    const newId = `client_${Date.now()}`;
    const firstName = name.split(' ')[0] || name;
    const newProfile: ClientProfile = {
      id: newId,
      name,
      displayName: `${firstName}'s body`,
      subtitle,
      medications,
      allergies,
      reports: [
        {
          id: `rep_${Date.now()}`,
          label: reportLabel,
          date: new Date().toISOString().slice(0, 10),
          systems: importedSystems
        }
      ]
    };
    setClients((prev) => [...prev, newProfile]);
    setClientId(newId);
    setReportIdx(0);
    setActiveSystemId(null);
    setShowImport(false);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">PB</div>
          <div>
            <div className="client-heading">
              <h1>{currentClient.displayName}</h1>
              <span className="tag-pill">PulseBody Coach</span>
            </div>
            <p className="client-meta">{currentClient.subtitle}</p>
          </div>
        </div>

        <div className="topbar-controls">
          <select
            id="client-selector"
            aria-label="Select client"
            className="select-input"
            value={currentClient.id}
            onChange={(e) => {
              setIsAutoPlaying(false);
              setClientId(e.target.value);
              setReportIdx(0);
              setActiveSystemId(null);
            }}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button id="btn-import-lab" type="button" className="btn" onClick={() => setShowImport(true)}>
            <Plus size={14} /> Import Lab
          </button>

          <div className="segmented" role="group" aria-label="View mode">
            <button
              id="btn-mode-coach"
              type="button"
              className={coachMode === 'coach' ? 'active' : ''}
              onClick={() => setCoachMode('coach')}
            >
              Coach Mode
            </button>
            <button
              id="btn-mode-client"
              type="button"
              className={coachMode === 'client' ? 'active' : ''}
              onClick={() => setCoachMode('client')}
            >
              Client View
            </button>
          </div>

          <button id="btn-share-plan" type="button" className="btn btn-primary" onClick={() => setShowShare(true)}>
            <Share2 size={14} /> Doctor Pack
          </button>
        </div>
      </header>

      <div className="timeline-bar">
        <div className="report-pills">
          {currentClient.reports.map((rep, idx) => (
            <button
              key={rep.id}
              type="button"
              className={`report-pill ${idx === reportIdx ? 'active' : ''}`}
              onClick={() => {
                setIsAutoPlaying(false);
                setReportIdx(idx);
                setActiveSystemId(null);
              }}
            >
              {rep.label}
            </button>
          ))}
        </div>

        <div className="legend-row">
          <span>
            <span className="legend-dot" style={{ background: 'var(--status-warning)' }} />
            Outside lab range
          </span>
          <span>
            <span className="legend-dot" style={{ background: 'var(--status-success)' }} />
            In range
          </span>
        </div>
      </div>

      <main className="workspace-grid">
        <AnatomyViewer3D
          systems={systems}
          activeSystemId={activeSystemId}
          layerMode={layerMode}
          onSelectSystem={handleSelectSystem}
          onStartTour={handleStartTour}
          onToggleLayer={setLayerMode}
        />

        <div className="right-col">
          <BiomarkerPanel
            systems={systems}
            activeSystemId={activeSystemId}
            reportTab={reportTab}
            isAutoPlaying={isAutoPlaying}
            onChangeTab={setReportTab}
            onSelectSystem={handleSelectSystem}
            onToggleAutoPlay={() => {
              if (!isAutoPlaying && !activeSystemId) {
                setActiveSystemId(systems[0]?.id || null);
              }
              setIsAutoPlaying((v) => !v);
            }}
          />

          {coachMode === 'coach' && (
            <CoachWorkspace
              client={currentClient}
              systems={systems}
              activeSystemId={activeSystemId}
              selectedHabits={selectedHabits}
              notesByKey={notesByKey}
              onToggleHabit={handleToggleHabit}
              onChangeNote={handleChangeNote}
            />
          )}
        </div>
      </main>

      {showImport && <ImportLabModal onClose={() => setShowImport(false)} onImport={handleImportClient} />}

      {showShare && (
        <ShareSummaryModal
          client={currentClient}
          report={currentReport}
          selectedHabits={selectedHabits}
          notesByKey={notesByKey}
          onClose={() => setShowShare(false)}
        />
      )}
    </div>
  );
}

export default App;
