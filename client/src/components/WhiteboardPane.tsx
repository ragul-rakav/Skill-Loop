import { useCallback, useEffect, useRef, useState } from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { Save } from 'lucide-react';
import { api } from '../api';

interface WhiteboardPaneProps {
  sessionId: string;
  initialSnapshot: string | null;
  wsRef: React.MutableRefObject<WebSocket | null>;
  remoteSceneEvent: Record<string, unknown> | null;
}

type ExcalidrawAPI = {
  updateScene: (scene: { elements: readonly unknown[] }) => void;
  getSceneElements: () => readonly unknown[];
};

export function WhiteboardPane({ sessionId, initialSnapshot, wsRef, remoteSceneEvent }: WhiteboardPaneProps) {
  const [excalidrawAPI, setExcalidrawAPI] = useState<ExcalidrawAPI | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedLabel, setSavedLabel] = useState('');
  const lastBroadcastRef = useRef<number>(0);
  const lastHashRef = useRef<string>('');
  const applyingRemoteRef = useRef(false);

  const initialElements = (() => {
    if (!initialSnapshot) return undefined;
    try {
      const parsed = JSON.parse(initialSnapshot);
      return Array.isArray(parsed) ? parsed : parsed?.elements;
    } catch {
      return undefined;
    }
  })();

  useEffect(() => {
    if (!remoteSceneEvent || !excalidrawAPI) return;
    if (remoteSceneEvent.type === 'whiteboard:update' && Array.isArray(remoteSceneEvent.elements)) {
      applyingRemoteRef.current = true;
      excalidrawAPI.updateScene({ elements: remoteSceneEvent.elements });
      setTimeout(() => { applyingRemoteRef.current = false; }, 60);
    }
  }, [remoteSceneEvent, excalidrawAPI]);

  const handleChange = useCallback(
    (elements: readonly unknown[]) => {
      if (applyingRemoteRef.current) return;
      const now = Date.now();
      if (now - lastBroadcastRef.current < 160) return;
      const serialized = JSON.stringify(elements);
      if (serialized === lastHashRef.current) return;
      lastHashRef.current = serialized;
      lastBroadcastRef.current = now;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'whiteboard:update', elements }));
      }
    },
    [wsRef]
  );

  const handleSave = async () => {
    if (!excalidrawAPI) return;
    setSaving(true);
    try {
      await api(`/sessions/${sessionId}/whiteboard`, {
        method: 'PUT',
        body: JSON.stringify({ snapshot: JSON.stringify(excalidrawAPI.getSceneElements()) }),
      });
      setSavedLabel('Saved');
      setTimeout(() => setSavedLabel(''), 2500);
    } catch {
      setSavedLabel('Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="edu-card excalidraw-wrap overflow-hidden p-3">
      <div className="mb-2.5 flex items-center justify-between px-1">
        <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--muted)]">
          Shared Excalidraw whiteboard · synced live
        </span>
        <div className="flex items-center gap-2.5">
          {savedLabel && <span className="text-[13px] font-semibold text-[var(--success)]">{savedLabel}</span>}
          <button type="button" onClick={handleSave} disabled={saving} className="edu-btn-secondary min-h-[34px] px-3 py-1 text-[13px]">
            <Save size={14} /> {saving ? 'Saving...' : 'Save board'}
          </button>
        </div>
      </div>

      <div className="h-[440px] w-full overflow-hidden rounded-lg border md:h-[520px]" style={{ borderColor: 'var(--border)' }}>
        <Excalidraw
          excalidrawAPI={(inst) => setExcalidrawAPI(inst as unknown as ExcalidrawAPI)}
          initialData={
            initialElements
              ? { elements: initialElements, appState: { viewBackgroundColor: '#FFFFFF' } }
              : { appState: { viewBackgroundColor: '#FFFFFF' } }
          }
          onChange={(elements) => handleChange(elements)}
          UIOptions={{ canvasActions: { loadScene: false, export: { saveFileToDisk: true }, toggleTheme: false } }}
        />
      </div>
    </div>
  );
}
