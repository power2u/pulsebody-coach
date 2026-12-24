import { useEffect, useMemo, useState } from 'react';
import { FileText, LogIn, LogOut, Plus, Share2, Trash2 } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { INITIAL_CLIENTS } from './data/clients';
import type { BodySystem, ClientProfile, LabReport, RefSex, SystemId } from './types/health';
import { AnatomyViewer3D } from './components/AnatomyViewer3D';
import { BiomarkerPanel } from './components/BiomarkerPanel';
import { CoachWorkspace } from './components/CoachWorkspace';
import { ImportLabModal } from './components/ImportLabModal';
import { MultiReportChart } from './components/MultiReportChart';
import { ReportSourceModal } from './components/ReportSourceModal';
import { ShareSummaryModal } from './components/ShareSummaryModal';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { attachPreviousValues } from './utils/reportComparison';
import { deletePdfFile, savePdfFile } from './utils/pdfStorage';

const STORAGE_KEY_NOTES = 'pulsebody_coach_notes_v1';
const STORAGE_KEY_HABITS = 'pulsebody_coach_habits_v1';
const STORAGE_KEY_DISMISSED_DEMOS = 'pulsebody_coach_dismissed_demos_v1';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authHint, setAuthHint] = useState<string | null>(null);

  const [dismissedDemoIds, setDismissedDemoIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DISMISSED_DEMOS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [localClients, setLocalClients] = useState<ClientProfile[]>(() =>
    INITIAL_CLIENTS.filter((c) => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_DISMISSED_DEMOS);
        const dismissed: string[] = saved ? JSON.parse(saved) : [];
        return !dismissed.includes(c.id);
      } catch {
        return true;
      }
    })
  );
  const [cloudClients, setCloudClients] = useState<ClientProfile[]>([]);

  const clients = user ? cloudClients : localClients;

  const [clientId, setClientId] = useState<string>(() => localClients[0]?.id || '');
  const [reportIdx, setReportIdx] = useState<number>(0);

  const [coachMode, setCoachMode] = useState<'coach' | 'client'>('coach');
  const [reportTab, setReportTab] = useState<'report' | 'learn'>('report');
  const [layerMode, setLayerMode] = useState<'all' | 'flagged'>('all');
  const [activeSystemId, setActiveSystemId] = useState<SystemId | null>(null);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);

  const [showImport, setShowImport] = useState<boolean>(false);
  const [showShare, setShowShare] = useState<boolean>(false);
  const [showSource, setShowSource] = useState<boolean>(false);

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

  // Firebase Auth listener
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) setAuthHint(null);
    });
    return () => unsubAuth();
  }, []);

  // Firestore real-time listener (gated on authenticated user)
  useEffect(() => {
    if (!user) {
      setCloudClients([]);
      return;
    }
    const q = query(collection(db, 'clients'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded: ClientProfile[] = snap.docs.map((d) => {
          const data = d.data() as Omit<ClientProfile, 'id'>;
          return {
            id: d.id,
            name: data.name,
            displayName: data.displayName,
            subtitle: data.subtitle,
            refSex: data.refSex || '',
            diet: data.diet || '',
            medications: Array.isArray(data.medications) ? data.medications : [],
            allergies: Array.isArray(data.allergies) ? data.allergies : [],
            reports: Array.isArray(data.reports) ? data.reports : [],
          };
        });
        setCloudClients(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'clients');
      }
    );
    return () => unsub();
  }, [user]);

  const currentClient = clients.find((c) => c.id === clientId) || clients[0] || null;
  const safeReportIdx = currentClient
    ? Math.min(reportIdx, Math.max(0, currentClient.reports.length - 1))
    : 0;
  const currentReport = currentClient?.reports[safeReportIdx] || null;

  const systems = useMemo(() => {
    if (!currentClient || !currentReport) return [];
    return attachPreviousValues(currentClient.reports, safeReportIdx);
  }, [currentClient, currentReport, safeReportIdx]);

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
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED_DEMOS, JSON.stringify(dismissedDemoIds));
    } catch {
      // ignore
    }
  }, [dismissedDemoIds]);

  useEffect(() => {
    if (!isAutoPlaying || systems.length === 0) return;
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

  const handleSignIn = async () => {
    setAuthHint(null);
    try {
      return await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthHint('popup-blocked');
      } else {
        setAuthHint('error');
      }
      return null;
    }
  };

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

  const handleImportClient = async (
    targetClientId: string | null,
    name: string,
    subtitle: string,
    reportLabel: string,
    reportDate: string,
    refSex: RefSex,
    diet: string,
    medications: string[],
    allergies: string[],
    importedSystems: BodySystem[],
    rawText: string,
    sourceFileName: string,
    uploadedFile: File | null
  ) => {
    let activeUser = user;
    if (!activeUser) {
      activeUser = await handleSignIn();
    }

    const newReportId = `rep_${Date.now()}`;
    if (uploadedFile) {
      await savePdfFile(newReportId, uploadedFile);
    }

    const newReport: LabReport = {
      id: newReportId,
      label: reportLabel,
      date: reportDate || new Date().toISOString().slice(0, 10),
      systems: importedSystems,
      ...(rawText.trim() ? { rawText: rawText.trim().slice(0, 50000) } : {}),
      ...(sourceFileName ? { sourceFileName } : {}),
    };

    const nowIso = new Date().toISOString();

    if (activeUser) {
      if (targetClientId) {
        const existing = cloudClients.find((c) => c.id === targetClientId);
        if (existing) {
          const updatedReports = [...existing.reports, newReport].sort((a, b) =>
            a.date.localeCompare(b.date)
          );
          const newIdx = updatedReports.findIndex((r) => r.id === newReport.id);
          const docRef = doc(db, 'clients', existing.id);
          try {
            await updateDoc(docRef, {
              reports: updatedReports,
              medications: medications.length ? medications : existing.medications,
              allergies: allergies.length ? allergies : existing.allergies,
              updatedAt: nowIso,
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `clients/${existing.id}`);
          }
          setClientId(existing.id);
          setReportIdx(newIdx >= 0 ? newIdx : updatedReports.length - 1);
          setActiveSystemId(null);
          setShowImport(false);
          return;
        }
      }

      const newId = `client_${Date.now()}`;
      const firstName = name.split(' ')[0] || name;
      const docRef = doc(db, 'clients', newId);
      try {
        await setDoc(docRef, {
          ownerId: activeUser.uid,
          name,
          displayName: `${firstName}'s body`,
          subtitle,
          refSex: refSex || '',
          diet: diet || '',
          medications,
          allergies,
          reports: [newReport],
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `clients/${newId}`);
      }
      setClientId(newId);
      setReportIdx(0);
      setActiveSystemId(null);
      setShowImport(false);
      return;
    }

    // Fallback local state if user declined sign-in
    if (targetClientId) {
      const existing = localClients.find((c) => c.id === targetClientId);
      if (existing) {
        const updatedReports = [...existing.reports, newReport].sort((a, b) =>
          a.date.localeCompare(b.date)
        );
        const newIdx = updatedReports.findIndex((r) => r.id === newReport.id);
        setLocalClients((prev) =>
          prev.map((c) =>
            c.id === targetClientId ? { ...c, reports: updatedReports } : c
          )
        );
        setClientId(targetClientId);
        setReportIdx(newIdx >= 0 ? newIdx : updatedReports.length - 1);
        setActiveSystemId(null);
        setShowImport(false);
        return;
      }
    }

    const newId = `client_${Date.now()}`;
    const firstName = name.split(' ')[0] || name;
    const newProfile: ClientProfile = {
      id: newId,
      name,
      displayName: `${firstName}'s body`,
      subtitle,
      refSex,
      diet,
      medications,
      allergies,
      reports: [newReport],
    };
    setLocalClients((prev) => [...prev, newProfile]);
    setClientId(newId);
    setReportIdx(0);
    setActiveSystemId(null);
    setShowImport(false);
  };

  const handleUpdateReport = async (
    client: ClientProfile,
    repIdx: number,
    updated: { label: string; date: string; rawText?: string; systems?: BodySystem[] }
  ) => {
    const targetRep = client.reports[repIdx];
    if (!targetRep) return;
    const updatedReport: LabReport = {
      ...targetRep,
      label: updated.label,
      date: updated.date,
      ...(updated.rawText !== undefined ? { rawText: updated.rawText } : {}),
      ...(updated.systems ? { systems: updated.systems } : {}),
    };
    const nextReports = client.reports
      .map((r, i) => (i === repIdx ? updatedReport : r))
      .sort((a, b) => a.date.localeCompare(b.date));
    const newIdx = nextReports.findIndex((r) => r.id === targetRep.id);

    if (user) {
      try {
        await updateDoc(doc(db, 'clients', client.id), {
          reports: nextReports,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `clients/${client.id}`);
      }
    } else {
      setLocalClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, reports: nextReports } : c))
      );
    }
    setReportIdx(newIdx >= 0 ? newIdx : 0);
    setActiveSystemId(null);
  };

  const handleDeleteReport = async (client: ClientProfile, repIdx: number) => {
    const target = client.reports[repIdx];
    if (target) {
      void deletePdfFile(target.id);
    }
    const remainingReports = client.reports.filter((_, i) => i !== repIdx);
    if (remainingReports.length === 0) {
      await handleDeleteClient(client);
      return;
    }

    if (user) {
      try {
        await updateDoc(doc(db, 'clients', client.id), {
          reports: remainingReports,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `clients/${client.id}`);
      }
    } else {
      setLocalClients((prev) =>
        prev.map((c) => (c.id === client.id ? { ...c, reports: remainingReports } : c))
      );
    }
    setReportIdx(Math.max(0, Math.min(repIdx, remainingReports.length - 1)));
    setActiveSystemId(null);
  };

  const handleDeleteClient = async (client: ClientProfile) => {
    for (const rep of client.reports) {
      void deletePdfFile(rep.id);
    }
    if (user) {
      try {
        await deleteDoc(doc(db, 'clients', client.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `clients/${client.id}`);
      }
    } else {
      if (INITIAL_CLIENTS.some((d) => d.id === client.id)) {
        setDismissedDemoIds((prev) => (prev.includes(client.id) ? prev : [...prev, client.id]));
      }
      const next = localClients.filter((c) => c.id !== client.id);
      setLocalClients(next);
      setClientId(next[0]?.id || '');
    }
    setReportIdx(0);
    setActiveSystemId(null);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">VQ</div>
          <div>
            <div className="client-heading">
              <h1>{currentClient ? currentClient.displayName : 'Vireliqa'}</h1>
              <span className="tag-pill">Vireliqa</span>
            </div>
            <p className="client-meta">
              {currentClient
                ? `${currentClient.subtitle}${currentClient.diet ? ` · ${currentClient.diet}` : ''}`
                : 'Clinical Biomarker & Metabolic Intelligence'}
            </p>
          </div>
        </div>

        <div className="topbar-controls">
          {clients.length > 0 && currentClient && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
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
              <button
                type="button"
                className="btn"
                title={`Delete ${currentClient.name}`}
                aria-label={`Delete ${currentClient.name}`}
                onClick={() => handleDeleteClient(currentClient)}
                style={{ padding: '0 8px', color: '#dc2626' }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}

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

          {currentClient && currentReport && (
            <button id="btn-share-plan" type="button" className="btn btn-primary" onClick={() => setShowShare(true)}>
              <Share2 size={14} /> Doctor Pack
            </button>
          )}

          {authReady && (
            user ? (
              <button
                type="button"
                className="btn"
                onClick={signOutUser}
                title={`Signed in as ${user.email || 'Google User'}`}
              >
                <LogOut size={14} /> Sign out
              </button>
            ) : (
              <button type="button" className="btn" onClick={handleSignIn}>
                <LogIn size={14} /> Sign in
              </button>
            )
          )}
        </div>
      </header>

      {authHint === 'popup-blocked' && (
        <div
          role="alert"
          style={{
            margin: '8px 16px 0',
            padding: '8px 12px',
            borderRadius: '8px',
            background: '#fef3c7',
            border: '1px solid #f59e0b',
            fontSize: '12.5px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span>Sign-in popup was blocked in this view.</span>
          <a
            href={typeof window !== 'undefined' ? window.location.href : '#'}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            style={{ height: 28, fontSize: 12, textDecoration: 'none' }}
          >
            Open in Browser to Sign In
          </a>
        </div>
      )}

      {currentClient && currentReport && (
        <div className="timeline-bar">
          <div className="report-selector-group">
            <label htmlFor="report-selector" className="report-selector-label">
              Report ({safeReportIdx + 1}/{currentClient.reports.length})
            </label>
            <select
              id="report-selector"
              aria-label="Select lab report"
              className="select-input report-select"
              value={safeReportIdx}
              onChange={(e) => {
                setIsAutoPlaying(false);
                setReportIdx(Number(e.target.value));
                setActiveSystemId(null);
              }}
            >
              {currentClient.reports.map((rep, idx) => {
                const count = rep.systems.reduce((sum, s) => sum + s.markers.length, 0);
                return (
                  <option key={rep.id} value={idx}>
                    {rep.label} · {rep.date} ({count} {count === 1 ? 'test' : 'tests'})
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              className="btn"
              title="Re-crawl PDF, Edit Date & Reconfirm Values"
              aria-label="Re-crawl PDF or Reconfirm Report Values"
              onClick={() => setShowSource(true)}
              style={{ padding: '0 10px', height: 34, fontSize: 12, whiteSpace: 'nowrap' }}
            >
              <FileText size={13} /> Re-crawl / Edit
            </button>
            <button
              type="button"
              className="btn"
              title={`Delete ${currentReport.label}`}
              aria-label={`Delete ${currentReport.label}`}
              onClick={() => handleDeleteReport(currentClient, safeReportIdx)}
              style={{ padding: '0 8px', color: '#dc2626', height: 34 }}
            >
              <Trash2 size={13} />
            </button>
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
      )}

      {currentClient && currentReport ? (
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

            <MultiReportChart
              client={currentClient}
              activeSystemId={activeSystemId}
            />

            {coachMode === 'coach' && (
              <CoachWorkspace
                client={currentClient}
                reportLabel={currentReport.label}
                reportDate={currentReport.date}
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
      ) : (
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '48px 20px',
            textAlign: 'center',
            gap: 12,
          }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 700 }}>No lab reports yet</h2>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', maxWidth: 420 }}>
            Import a client&apos;s lab report (PDF, CSV, or pasted values) to store it in your database and compare CBC, Lipids, LFT, KFT, and other panels across visits.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setShowImport(true)}>
            <Plus size={14} /> Import First Lab Report
          </button>
        </main>
      )}

      {showImport && (
        <ImportLabModal
          existingClients={clients}
          defaultClientId={currentClient?.id}
          onClose={() => setShowImport(false)}
          onImport={handleImportClient}
        />
      )}

      {showShare && currentClient && currentReport && (
        <ShareSummaryModal
          client={currentClient}
          report={currentReport}
          selectedHabits={selectedHabits}
          notesByKey={notesByKey}
          onClose={() => setShowShare(false)}
        />
      )}
      {showSource && currentClient && currentReport && (
        <ReportSourceModal
          report={currentReport}
          refSex={currentClient.refSex || ''}
          onClose={() => setShowSource(false)}
          onSaveUpdate={(updated) => handleUpdateReport(currentClient, safeReportIdx, updated)}
        />
      )}
    </div>
  );
}

export default App;
