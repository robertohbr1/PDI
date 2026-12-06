import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import type { NotificationItem } from '../../shared/engagementTypes.js';
import { formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { usePersona } from '../context/PersonaContext.js';

export function NotificationBell() {
  const { persona } = usePersona();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [sweeping, setSweeping] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const list = await v2Client.listNotifications({
        role: persona.role,
        recipientName: persona.role === 'hr' ? undefined : persona.actorName,
      });
      setItems(list);
    } catch {
      // Silencioso no header.
    }
  }, [persona.role, persona.actorName]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = items.filter((n) => !n.readAt).length;

  async function handleMarkAllRead() {
    await v2Client.markAllNotificationsRead({
      role: persona.role,
      recipientName: persona.role === 'hr' ? undefined : persona.actorName,
    });
    await loadNotifications();
  }

  async function handleSweep() {
    setSweeping(true);
    try {
      await v2Client.runNotificationSweep();
      await loadNotifications();
    } finally {
      setSweeping(false);
    }
  }

  async function handleOpenItem(item: NotificationItem) {
    if (!item.readAt) {
      await v2Client.markNotificationRead(item.id);
    }
    setOpen(false);
    await loadNotifications();
    if (item.link) {
      navigate(item.link);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) void loadNotifications();
        }}
        aria-label="Central de notificações"
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Notificações</p>
                <p className="text-xs text-slate-500">
                  {unreadCount} não lida(s) · Visão {persona.actorName}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSweep()}
                  disabled={sweeping}
                  title="Verificar prazos e check-ins pendentes agora"
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${sweeping ? 'animate-spin' : ''}`} />
                </button>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    title="Marcar todas como lidas"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500">
                  Nenhuma notificação para esta visão.
                </p>
              ) : (
                items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleOpenItem(item)}
                    className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                      !item.readAt ? 'bg-indigo-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {item.title}
                      </p>
                      {!item.readAt ? (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{item.message}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDateBr(item.createdAt)} · {item.recipientName}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
