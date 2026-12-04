import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, FileUser, GraduationCap } from 'lucide-react';
import { apiService, type SubmissionNotification } from '../services/api';

const labels = {
  cv: 'Nouvelle candidature avec CV',
  positionnement: 'Test de positionnement reçu',
  post_formation: 'Évaluation finale reçue',
};

function readSeen(key: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function SubmissionNotifications({ userId, onOpen }: {
  userId: string;
  onOpen: (item: SubmissionNotification) => void;
}) {
  const storageKey = `formaia:notifications:lues:${userId}`;
  const [seen, setSeen] = useState(() => readSeen(storageKey));
  const [items, setItems] = useState<SubmissionNotification[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const latestRequest = useRef(0);
  const refresh = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const result = await apiService.getSubmissionNotifications();
      if (requestId !== latestRequest.current) return;
      setItems(result.items);
      setStatus('ready');
    } catch {
      if (requestId === latestRequest.current) setStatus('error');
    }
  }, []);

  useEffect(() => {
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) setSeen(readSeen(storageKey));
    };
    void refresh();
    const timer = window.setInterval(onVisible, 30_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);
    return () => {
      latestRequest.current += 1;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [refresh, storageKey]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const unread = items.filter(item => !seen.has(item.id));
  const openItem = (item: SubmissionNotification) => {
    const updated = new Set([...readSeen(storageKey), ...seen, item.id]);
    try { localStorage.setItem(storageKey, JSON.stringify([...updated])); } catch { /* Garder la lecture en mémoire. */ }
    setSeen(updated);
    setOpen(false);
    onOpen(item);
  };

  return (
    <div ref={root} className="relative shrink-0">
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? 'submission-notifications' : undefined}
        aria-label={`Notifications, ${unread.length} non lue(s)`}
        onClick={() => {
          if (!open) void refresh();
          setOpen(!open);
        }}
        className="relative grid size-9 place-items-center rounded-full border border-slate-200 bg-white text-brand-navy transition-colors hover:border-brand-gold">
        <Bell size={17} aria-hidden="true" />
        {unread.length > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-4 rounded-full border-2 border-white bg-red-700 px-1 text-center text-[10px] font-extrabold text-white">
          {unread.length > 99 ? '99+' : unread.length}
        </span>}
      </button>
      {open && (
        <section id="submission-notifications" aria-labelledby="submission-notifications-title"
          className="fixed right-3 top-[60px] z-50 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-slate-200 bg-white sm:absolute sm:right-0 sm:top-full sm:mt-2">
          <h2 id="submission-notifications-title" className="border-b border-slate-100 px-4 py-3 text-sm font-extrabold text-brand-navy">Notifications</h2>
          {status === 'error' && (
            <p role="status" className="px-4 py-2 text-xs text-brand-neutralGray">
              Actualisation indisponible. <button type="button" onClick={() => void refresh()} className="font-bold text-brand-link">Réessayer</button>
            </p>
          )}
          {unread.length ? (
            <ul className="max-h-[min(25rem,60dvh)] divide-y divide-slate-100 overflow-y-auto">
              {unread.map(item => {
                const Icon = item.kind === 'cv' ? FileUser : GraduationCap;
                return (
                  <li key={item.id}>
                    <button type="button" onClick={() => openItem(item)}
                      className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-brand-canvas">
                      <Icon size={18} className="mt-0.5 shrink-0 text-brand-navy" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-brand-navy">{labels[item.kind]}</span>
                        <span className="block break-words text-xs text-brand-neutralGray">{item.label}</span>
                        <time dateTime={item.created_at} className="mt-1 block text-[11px] text-brand-neutralGray">
                          {new Date(item.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        </time>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : status !== 'error' && (
            <p role="status" className="px-4 py-4 text-xs text-brand-neutralGray">
              {status === 'loading' ? 'Chargement…' : 'Aucune notification non lue.'}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
