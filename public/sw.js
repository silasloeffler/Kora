const CACHE_NAME = 'kora-core-v8';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/kora-icon.svg',
  '/icons/kora-192.png',
  '/icons/kora-badge-96.png'
];
const NOTIF_ICON = '/icons/kora-192.png';
// Monochrome alpha silhouette (Kora Orbit) for the Android / Nothing OS status bar
const NOTIF_BADGE = '/icons/kora-badge-96.png';
const REST_TIMER_TAG = 'kora-rest-timer';
const REST_ACTIVE_TAG = 'kora-rest-active';
const FINISH_REMINDER_TAG = 'kora-finish-reminder';
const ACTION_DB_NAME = 'KoraPendingActionsDB';
const ACTION_STORE_NAME = 'actions';

let timerTimeoutId = null;
let timerResolve = null;
let finishTimeoutId = null;
let finishResolve = null;

function openActionDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(ACTION_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ACTION_STORE_NAME)) {
        db.createObjectStore(ACTION_STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function enqueuePendingAction(payload) {
  try {
    const db = await openActionDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(ACTION_STORE_NAME, 'readwrite');
      tx.objectStore(ACTION_STORE_NAME).add(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage error in restricted context
  }
}

async function broadcastOrEnqueueAction(payload) {
  try {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientsList && clientsList.length > 0) {
      for (const client of clientsList) {
        client.postMessage({ type: 'KORA_NOTIFICATION_ACTION', ...payload });
      }
      return true;
    }
  } catch {
    // Fall back to IndexedDB queue
  }
  await enqueuePendingAction(payload);
  return false;
}

function clearScheduledTimer() {
  if (timerTimeoutId !== null) {
    clearTimeout(timerTimeoutId);
    timerTimeoutId = null;
  }
  if (timerResolve) {
    timerResolve();
    timerResolve = null;
  }
}

function clearFinishReminder() {
  if (finishTimeoutId !== null) {
    clearTimeout(finishTimeoutId);
    finishTimeoutId = null;
  }
  if (finishResolve) {
    finishResolve();
    finishResolve = null;
  }
}

function scheduleRestTimerInSw(options) {
  clearScheduledTimer();
  const targetEndTime = Number(options.targetEndTime);
  if (!Number.isFinite(targetEndTime)) return Promise.resolve();

  const title = options.title || 'Satzpause beendet 💪';
  const body = options.body || 'Weiter gehts — nächster Satz!';
  const nextActionLabel = options.nextActionLabel || '→ Nächster Satz';
  const restSeconds = Number(options.restSeconds) || 90;
  const exerciseId = options.exerciseId || '';
  const exerciseName = options.exerciseName || '';
  const setProgress = options.setProgress || '';

  const delay = Math.max(0, targetEndTime - Date.now());

  if (options.showOngoingControls && delay > 2000 && self.registration?.showNotification) {
    const endLabel = new Date(targetEndTime).toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const ongoingTitle = exerciseName
      ? setProgress
        ? `Pause • ${exerciseName} (${setProgress})`
        : `Pause läuft • ${exerciseName}`
      : 'Satzpause läuft';
    self.registration
      .showNotification(
        ongoingTitle,
        {
          body: `Ende um ${endLabel} (${Math.ceil(delay / 1000)}s)`,
          icon: NOTIF_ICON,
          badge: NOTIF_BADGE,
          tag: REST_ACTIVE_TAG,
          silent: true,
          renotify: false,
          requireInteraction: false,
          actions: [
            { action: 'extend_30', title: '+30s Pause' },
            { action: 'next_set', title: nextActionLabel }
          ],
          data: {
            kind: 'rest_active',
            exerciseId,
            exerciseName,
            setProgress,
            restSeconds,
            nextActionLabel,
            targetEndTime
          }
        }
      )
      .catch(() => undefined);
  }

  return new Promise((resolve) => {
    timerResolve = resolve;
    timerTimeoutId = setTimeout(async () => {
      timerTimeoutId = null;
      timerResolve = null;
      try {
        const activeNotifs = await self.registration.getNotifications({ tag: REST_ACTIVE_TAG });
        activeNotifs.forEach((n) => n.close());
      } catch {
        // Ignore
      }
      try {
        await self.registration.showNotification(title, {
          body,
          icon: NOTIF_ICON,
          badge: NOTIF_BADGE,
          tag: REST_TIMER_TAG,
          silent: false,
          renotify: true,
          requireInteraction: false,
          vibrate: [250, 100, 250],
          actions: [
            { action: 'extend_30', title: '+30s Pause' },
            { action: 'next_set', title: nextActionLabel }
          ],
          data: {
            kind: 'rest_timer',
            exerciseId,
            exerciseName,
            restSeconds,
            nextActionLabel,
            targetEndTime
          }
        });
      } catch {
        // Ignore if notification permissions are missing or blocked
      } finally {
        resolve();
      }
    }, delay);
  });
}

function scheduleFinishReminderInSw(options) {
  clearFinishReminder();
  const targetTime = Number(options.targetTime);
  if (!Number.isFinite(targetTime)) return Promise.resolve();

  const planName = options.planName || 'Training';
  const minutes = Number(options.minutes) || 30;
  const delay = Math.max(0, targetTime - Date.now());

  return new Promise((resolve) => {
    finishResolve = resolve;
    finishTimeoutId = setTimeout(async () => {
      finishTimeoutId = null;
      finishResolve = null;
      try {
        await self.registration.showNotification('Training noch aktiv ⏱️', {
          body: `${planName} läuft seit über ${minutes} Min ohne Aktivität — jetzt abschließen & Session zurücksetzen?`,
          icon: NOTIF_ICON,
          badge: NOTIF_BADGE,
          tag: FINISH_REMINDER_TAG,
          silent: false,
          vibrate: [200, 100, 200],
          renotify: true,
          requireInteraction: false,
          actions: [
            { action: 'finish_workout', title: 'Abschließen' },
            { action: 'snooze_finish_30', title: '+30 Min' }
          ],
          data: {
            kind: 'finish_reminder',
            planName,
            minutes
          }
        });
      } catch {
        // Ignore
      } finally {
        resolve();
      }
    }, delay);
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.endsWith('personal-seed.local.json') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SCHEDULE_TIMER') {
    const waitPromise = scheduleRestTimerInSw(data);
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(waitPromise);
    }
    return;
  }

  if (data.type === 'CANCEL_TIMER') {
    clearScheduledTimer();
    if (self.registration && typeof self.registration.getNotifications === 'function') {
      const closePromise = Promise.all([
        self.registration
          .getNotifications({ tag: REST_TIMER_TAG })
          .then((list) => list.forEach((n) => n.close()))
          .catch(() => undefined),
        self.registration
          .getNotifications({ tag: REST_ACTIVE_TAG })
          .then((list) => list.forEach((n) => n.close()))
          .catch(() => undefined)
      ]);
      if (typeof event.waitUntil === 'function') {
        event.waitUntil(closePromise);
      }
    }
    return;
  }

  if (data.type === 'SCHEDULE_FINISH_REMINDER') {
    const waitPromise = scheduleFinishReminderInSw(data);
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(waitPromise);
    }
    return;
  }

  if (data.type === 'CANCEL_FINISH_REMINDER') {
    clearFinishReminder();
    if (self.registration && typeof self.registration.getNotifications === 'function') {
      const closePromise = self.registration
        .getNotifications({ tag: FINISH_REMINDER_TAG })
        .then((list) => list.forEach((n) => n.close()))
        .catch(() => undefined);
      if (typeof event.waitUntil === 'function') {
        event.waitUntil(closePromise);
      }
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const notifData = event.notification?.data || {};
  event.notification.close();

  if (action === 'extend_30') {
    const now = Date.now();
    const baseEnd =
      notifData.kind === 'rest_active' && Number(notifData.targetEndTime) > now
        ? Number(notifData.targetEndTime)
        : now;
    const nextEnd = baseEnd + 30_000;

    event.waitUntil(
      Promise.all([
        broadcastOrEnqueueAction({
          action: 'extend_30',
          seconds: 30,
          timestamp: now
        }),
        scheduleRestTimerInSw({
          targetEndTime: nextEnd,
          exerciseId: notifData.exerciseId,
          exerciseName: notifData.exerciseName,
          restSeconds: notifData.restSeconds || 90,
          nextActionLabel: notifData.nextActionLabel || '→ Nächster Satz',
          showOngoingControls: true,
          title: 'Satzpause beendet 💪',
          body: notifData.exerciseName
            ? `Weiter geht's mit ${notifData.exerciseName} — nächster Satz!`
            : 'Deine Pause ist um — bereit für den nächsten Satz!'
        })
      ])
    );
    return;
  }

  if (action === 'next_set') {
    const now = Date.now();
    const restSeconds = Number(notifData.restSeconds) || 90;

    event.waitUntil(
      (async () => {
        const actionId = `sw_${now}_${Math.random().toString(36).slice(2, 8)}`;
        const hadOpenClient = await broadcastOrEnqueueAction({
          id: actionId,
          action: 'next_set',
          timestamp: now
        });
        if (!hadOpenClient) {
          await scheduleRestTimerInSw({
            targetEndTime: now + restSeconds * 1000,
            exerciseId: notifData.exerciseId,
            exerciseName: notifData.exerciseName,
            setProgress: notifData.setProgress,
            restSeconds,
            nextActionLabel: notifData.nextActionLabel || '→ Nächster Satz',
            showOngoingControls: true,
            title: 'Satzpause beendet 💪',
            body: notifData.exerciseName
              ? `Weiter geht's mit ${notifData.exerciseName} — nächster Satz!`
              : 'Deine Pause ist um — bereit für den nächsten Satz!'
          });
        }
      })()
    );
    return;
  }

  if (action === 'snooze_finish_30') {
    const now = Date.now();
    event.waitUntil(
      Promise.all([
        broadcastOrEnqueueAction({
          action: 'snooze_finish_30',
          timestamp: now
        }),
        scheduleFinishReminderInSw({
          targetTime: now + 30 * 60_000,
          planName: notifData.planName || 'Training',
          minutes: 30
        })
      ])
    );
    return;
  }

  if (action === 'finish_workout') {
    event.waitUntil(
      (async () => {
        await broadcastOrEnqueueAction({
          action: 'finish_workout',
          timestamp: Date.now()
        });
        const clientList = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true
        });
        const matching = clientList.find(
          (c) => c.url && c.url.startsWith(self.location.origin) && 'focus' in c
        );
        if (matching) return matching.focus();
        if (self.clients.openWindow) return self.clients.openWindow('/');
        return undefined;
      })()
    );
    return;
  }

  // Default body tap: focus or open app window
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const matching = clientList.find(
          (client) => client.url && client.url.startsWith(self.location.origin) && 'focus' in client
        );
        if (matching) {
          return matching.focus();
        }
        const anyFocusable = clientList.find((client) => 'focus' in client);
        if (anyFocusable) {
          return anyFocusable.focus();
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow('/');
        }
        return undefined;
      })
      .catch(() => undefined)
  );
});
