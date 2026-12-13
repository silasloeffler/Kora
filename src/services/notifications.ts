import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const REST_TIMER_NOTIFICATION_ID = 1001;
const COACH_NOTIFICATION_ID = 1002;
const TEST_NOTIFICATION_ID = 1003;

const REST_TIMER_CHANNEL_ID = 'kora_rest_timer_v2';
const COACH_CHANNEL_ID = 'kora_coach_v2';
const REST_ACTION_TYPE_ID = 'KORA_REST_ACTIONS';

const WEB_ACTION_DB_NAME = 'KoraPendingActionsDB';
const WEB_ACTION_STORE_NAME = 'actions';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt';

export type NotificationActionType =
  | 'extend_30'
  | 'next_set'
  | 'finish_workout'
  | 'snooze_finish_30';

export interface NotificationActionEvent {
  id?: string;
  action: NotificationActionType;
  seconds?: number;
  timestamp: number;
}

export interface ScheduleRestTimerOptions {
  restSeconds?: number;
  nextActionLabel?: string;
  setProgress?: string;
  exerciseId?: string;
  showOngoingControls?: boolean;
}

interface KoraRestNotificationPluginInterface {
  initChannels(): Promise<void>;
  scheduleRestTimer(options: {
    targetEndTimeMs: number;
    exerciseName: string;
    restSeconds: number;
    nextActionLabel: string;
    setProgress?: string;
  }): Promise<void>;
  cancelRestTimer(): Promise<void>;
  scheduleFinishReminder(options: {
    targetTimeMs: number;
    planName: string;
    minutes: number;
  }): Promise<void>;
  cancelFinishReminder(): Promise<void>;
  showImmediateNotification(options: {
    title: string;
    body: string;
    tag: string;
  }): Promise<{ sent: boolean }>;
  ackAction(options: { id: string }): Promise<void>;
  drainPendingActions(): Promise<{ actions: NotificationActionEvent[] }>;
  addListener(
    eventName: 'notificationAction',
    listenerFunc: (event: NotificationActionEvent) => void
  ): Promise<PluginListenerHandle>;
}

const KoraRestNotification =
  registerPlugin<KoraRestNotificationPluginInterface>('KoraRestNotification');

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function getWebNotificationApi(): typeof Notification | null {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification) {
      return window.Notification;
    }
    if (typeof Notification !== 'undefined') {
      return Notification;
    }
  } catch {
    // Restricted browser / WebView context
  }
  return null;
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !navigator.serviceWorker) {
      return null;
    }
    const sw = navigator.serviceWorker;
    if (typeof sw.getRegistration === 'function') {
      const reg = await sw.getRegistration();
      if (!reg) {
        return null;
      }
      if (reg.active) {
        return reg;
      }
    }
    const readyReg = await Promise.race([
      sw.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))
    ]);
    return readyReg ?? null;
  } catch {
    return null;
  }
}

async function getActiveServiceWorker(): Promise<ServiceWorker | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !navigator.serviceWorker) {
      return null;
    }
    if (navigator.serviceWorker.controller) {
      return navigator.serviceWorker.controller;
    }
    const reg = await getServiceWorkerRegistration();
    return reg?.active ?? null;
  } catch {
    return null;
  }
}

export async function initNotificationChannels(): Promise<void> {
  if (!isNativePlatform()) {
    return;
  }

  try {
    await KoraRestNotification.initChannels();
  } catch {
    // Fallback to standard LocalNotifications channels below
  }

  try {
    await LocalNotifications.createChannel({
      id: REST_TIMER_CHANNEL_ID,
      name: 'Satzpausen-Timer',
      description: 'Benachrichtigung wenn die Satzpause im Hintergrund endet',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#fa2d48'
    });

    await LocalNotifications.createChannel({
      id: COACH_CHANNEL_ID,
      name: 'Kora KI-Coach',
      description: 'Proaktive Check-ins & Erinnerungen',
      importance: 4,
      visibility: 1,
      vibration: true
    });

    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: REST_ACTION_TYPE_ID,
          actions: [
            { id: 'extend_30', title: '+30s Pause', foreground: false },
            { id: 'next_set', title: '→ Nächster Satz', foreground: false }
          ]
        }
      ]
    });
  } catch {
    // No-op on platforms without notification channels
  }
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  try {
    if (isNativePlatform()) {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    }

    const NotificationApi = getWebNotificationApi();
    if (!NotificationApi) {
      return 'denied';
    }
    if (NotificationApi.permission === 'granted') return 'granted';
    if (NotificationApi.permission === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'denied';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (isNativePlatform()) {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') {
        return true;
      }
      const requested = await LocalNotifications.requestPermissions();
      return requested.display === 'granted';
    }

    const NotificationApi = getWebNotificationApi();
    if (!NotificationApi) {
      return false;
    }
    if (NotificationApi.permission === 'granted') {
      return true;
    }
    if (NotificationApi.permission === 'denied' || typeof NotificationApi.requestPermission !== 'function') {
      return false;
    }
    const perm = await NotificationApi.requestPermission();
    return perm === 'granted';
  } catch {
    return false;
  }
}

export async function cancelRestTimerNotification(): Promise<void> {
  try {
    if (isNativePlatform()) {
      try {
        await KoraRestNotification.cancelRestTimer();
      } catch {
        // Ignore if custom plugin unavailable
      }
      await LocalNotifications.cancel({
        notifications: [{ id: REST_TIMER_NOTIFICATION_ID }]
      });
      return;
    }

    const activeSw = await getActiveServiceWorker();
    activeSw?.postMessage({ type: 'CANCEL_TIMER' });
  } catch {
    // Non-fatal in headless / restricted environments
  }
}

export async function scheduleRestTimerNotification(
  targetEndTimeMs: number,
  exerciseName?: string,
  enabled: boolean = true,
  options?: ScheduleRestTimerOptions
): Promise<void> {
  await cancelRestTimerNotification();

  if (!enabled || !Number.isFinite(targetEndTimeMs) || targetEndTimeMs <= Date.now()) {
    return;
  }

  const cleanExercise = exerciseName?.trim() ?? '';
  const setProgress = options?.setProgress?.trim() ?? '';
  const nextActionLabel = options?.nextActionLabel?.trim() || '→ Nächster Satz';
  const restSeconds = options?.restSeconds ?? 90;
  const title = 'Satzpause beendet 💪';
  const labelWithProgress =
    cleanExercise && setProgress ? `${cleanExercise} (${setProgress})` : cleanExercise;
  const body = labelWithProgress
    ? `Weiter geht's mit ${labelWithProgress} — nächster Satz!`
    : 'Deine Pause ist um — bereit für den nächsten Satz!';

  try {
    if (isNativePlatform()) {
      const permission = await LocalNotifications.checkPermissions();
      if (permission.display !== 'granted') {
        return;
      }

      try {
        await KoraRestNotification.scheduleRestTimer({
          targetEndTimeMs,
          exerciseName: cleanExercise,
          restSeconds,
          nextActionLabel,
          setProgress
        });
        return;
      } catch {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: REST_TIMER_NOTIFICATION_ID,
              title,
              body,
              actionTypeId: REST_ACTION_TYPE_ID,
              schedule: {
                at: new Date(targetEndTimeMs),
                allowWhileIdle: true
              },
              channelId: REST_TIMER_CHANNEL_ID,
              smallIcon: 'ic_stat_kora',
              iconColor: '#fa2d48'
            }
          ]
        });
        return;
      }
    }

    const activeSw = await getActiveServiceWorker();
    activeSw?.postMessage({
      type: 'SCHEDULE_TIMER',
      targetEndTime: targetEndTimeMs,
      title,
      body,
      exerciseId: options?.exerciseId ?? '',
      exerciseName: cleanExercise,
      setProgress,
      restSeconds,
      nextActionLabel,
      showOngoingControls: options?.showOngoingControls ?? true
    });
  } catch {
    // Non-fatal fallback
  }
}

export async function cancelWorkoutFinishReminder(): Promise<void> {
  try {
    if (isNativePlatform()) {
      await KoraRestNotification.cancelFinishReminder();
      return;
    }
    const activeSw = await getActiveServiceWorker();
    activeSw?.postMessage({ type: 'CANCEL_FINISH_REMINDER' });
  } catch {
    // Non-fatal
  }
}

export async function scheduleWorkoutFinishReminder(
  targetTimeMs: number,
  planName: string,
  minutes: number,
  enabled: boolean = true
): Promise<void> {
  await cancelWorkoutFinishReminder();
  if (!enabled || minutes <= 0 || !Number.isFinite(targetTimeMs) || targetTimeMs <= Date.now()) {
    return;
  }

  try {
    if (isNativePlatform()) {
      const permission = await LocalNotifications.checkPermissions();
      if (permission.display !== 'granted') return;
      await KoraRestNotification.scheduleFinishReminder({
        targetTimeMs,
        planName,
        minutes
      });
      return;
    }

    const activeSw = await getActiveServiceWorker();
    activeSw?.postMessage({
      type: 'SCHEDULE_FINISH_REMINDER',
      targetTime: targetTimeMs,
      planName,
      minutes
    });
  } catch {
    // Non-fatal
  }
}

function isKnownNotificationAction(value: unknown): value is NotificationActionType {
  return (
    value === 'extend_30' ||
    value === 'next_set' ||
    value === 'finish_workout' ||
    value === 'snooze_finish_30'
  );
}

/**
 * Shared module-level deduplication cache for notification actions.
 * Prevents the same native/SW action from being executed twice when both a live
 * listener (`emitActionToWeb`) and a foreground queue drain (`drainPendingNotificationActions`)
 * observe the same action ID.
 */
const processedActionKeys = new Set<string>();

export function buildNotificationActionKey(event: NotificationActionEvent): string {
  return event.id ? `id:${event.id}` : `${event.action}:${event.timestamp}`;
}

/** Returns true if this action is new and marks it processed; false if already handled. */
export function claimNotificationActionOnce(event: NotificationActionEvent): boolean {
  const key = buildNotificationActionKey(event);
  if (processedActionKeys.has(key)) {
    return false;
  }
  processedActionKeys.add(key);
  if (processedActionKeys.size > 200) {
    const oldest = processedActionKeys.values().next().value;
    if (oldest) processedActionKeys.delete(oldest);
  }
  return true;
}

export function resetProcessedNotificationActionsForTest(): void {
  processedActionKeys.clear();
}

export async function drainPendingNotificationActions(): Promise<NotificationActionEvent[]> {
  if (isNativePlatform()) {
    try {
      const res = await KoraRestNotification.drainPendingActions();
      return (res.actions ?? []).filter(
        (a) => isKnownNotificationAction(a?.action) && claimNotificationActionOnce(a)
      );
    } catch {
      return [];
    }
  }

  if (typeof indexedDB === 'undefined') {
    return [];
  }

  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(WEB_ACTION_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(WEB_ACTION_STORE_NAME)) {
          database.createObjectStore(WEB_ACTION_STORE_NAME, {
            keyPath: 'id',
            autoIncrement: true
          });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const items = await new Promise<NotificationActionEvent[]>((resolve, reject) => {
      const tx = db.transaction(WEB_ACTION_STORE_NAME, 'readwrite');
      const store = tx.objectStore(WEB_ACTION_STORE_NAME);
      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const rows = (getAllReq.result ?? []) as Array<Record<string, unknown>>;
        store.clear();
        const valid = rows
          .filter((r) => isKnownNotificationAction(r.action))
          .map((r) => ({
            id: r.id ? String(r.id) : undefined,
            action: r.action as NotificationActionType,
            seconds: typeof r.seconds === 'number' ? r.seconds : undefined,
            timestamp: Number(r.timestamp) || Date.now()
          }));
        resolve(valid);
      };
      getAllReq.onerror = () => reject(getAllReq.error);
    });

    db.close();
    return items.filter((item) => claimNotificationActionOnce(item));
  } catch {
    return [];
  }
}

export function subscribeNotificationActions(
  handler: (event: NotificationActionEvent) => void
): () => void {
  const dispatchUnique = (event: NotificationActionEvent) => {
    if (!claimNotificationActionOnce(event)) return;
    if (isNativePlatform() && event.id) {
      void KoraRestNotification.ackAction({ id: event.id }).catch(() => undefined);
    }
    handler(event);
  };

  let disposed = false;
  const cleanupHandles: Array<PluginListenerHandle> = [];

  if (isNativePlatform()) {
    void KoraRestNotification.addListener('notificationAction', (evt) => {
      if (!disposed && isKnownNotificationAction(evt?.action)) {
        dispatchUnique({
          id: evt.id,
          action: evt.action,
          seconds: evt.seconds,
          timestamp: Number(evt.timestamp) || Date.now()
        });
      }
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          cleanupHandles.push(handle);
        }
      })
      .catch(() => undefined);

    void LocalNotifications.addListener('localNotificationActionPerformed', (act) => {
      if (!disposed && isKnownNotificationAction(act?.actionId)) {
        dispatchUnique({
          action: act.actionId,
          seconds: act.actionId === 'extend_30' ? 30 : undefined,
          timestamp: Date.now()
        });
      }
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          cleanupHandles.push(handle);
        }
      })
      .catch(() => undefined);
  }

  const onSwMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || data.type !== 'KORA_NOTIFICATION_ACTION') return;
    if (!isKnownNotificationAction(data.action)) return;
    dispatchUnique({
      id: data.id ? String(data.id) : undefined,
      action: data.action,
      seconds: typeof data.seconds === 'number' ? data.seconds : undefined,
      timestamp: Number(data.timestamp) || Date.now()
    });
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('message', onSwMessage);
  }

  return () => {
    disposed = true;
    for (const h of cleanupHandles) {
      void h.remove();
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    }
  };
}

export async function sendImmediateNotification(
  title: string,
  body: string,
  tag: string = 'kora-alert'
): Promise<boolean> {
  try {
    if (isNativePlatform()) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        return false;
      }

      try {
        const res = await KoraRestNotification.showImmediateNotification({ title, body, tag });
        if (res?.sent) {
          return true;
        }
      } catch {
        // Fallback to LocalNotifications plugin below
      }

      const channelId = tag.includes('timer') ? REST_TIMER_CHANNEL_ID : COACH_CHANNEL_ID;
      const notificationId = tag.includes('timer')
        ? REST_TIMER_NOTIFICATION_ID
        : tag.includes('test')
          ? TEST_NOTIFICATION_ID
          : COACH_NOTIFICATION_ID;

      await LocalNotifications.schedule({
        notifications: [
          {
            id: notificationId,
            title,
            body,
            schedule: {
              at: new Date(Date.now() + 250),
              allowWhileIdle: true
            },
            channelId,
            smallIcon: 'ic_stat_kora',
            iconColor: '#fa2d48'
          }
        ]
      });
      return true;
    }

    const granted = await requestNotificationPermission();
    if (!granted) {
      return false;
    }

    const reg = await getServiceWorkerRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      try {
        await reg.showNotification(title, {
          body,
          icon: '/icons/kora-192.png',
          badge: '/icons/kora-badge-96.png',
          tag,
          silent: false,
          vibrate: [200, 100, 200],
          renotify: true
        } as NotificationOptions);
        return true;
      } catch {
        // Fallback to window.Notification
      }
    }

    const NotificationApi = getWebNotificationApi();
    if (NotificationApi) {
      new NotificationApi(title, {
        body,
        icon: '/icons/kora-192.png',
        tag
      });
      return true;
    }

    return false;
  } catch {
    return false;
  }
}
