package com.silasloeffler.kora;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "KoraRestNotification")
public class KoraRestNotificationPlugin extends Plugin {

    private static WeakReference<KoraRestNotificationPlugin> activeInstance = new WeakReference<>(null);
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        KoraRestActionReceiver.ensureChannels(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance.get() == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }

    public static void emitActionToWeb(JSONObject payload) {
        if (payload == null) return;
        final KoraRestNotificationPlugin instance = activeInstance.get();
        if (instance == null) return;

        mainHandler.post(() -> {
            try {
                JSObject data = JSObject.fromJSONObject(payload);
                // retainUntilConsumed MUST stay false: SharedPreferences queue + drainPendingActions
                // handles cold/background delivery; retaining causes duplicate replays on re-subscribe.
                instance.notifyListeners("notificationAction", data, false);
            } catch (Exception ignored) {
            }
        });
    }

    private static long readLongParam(PluginCall call, String key, long fallback) {
        if (call.getData() != null && call.getData().has(key)) {
            long opted = call.getData().optLong(key, Long.MIN_VALUE);
            if (opted != Long.MIN_VALUE) {
                return opted;
            }
        }
        Long asLong = call.getLong(key);
        if (asLong != null) {
            return asLong;
        }
        Double asDouble = call.getDouble(key);
        if (asDouble != null) {
            return asDouble.longValue();
        }
        return fallback;
    }

    @PluginMethod
    public void initChannels(PluginCall call) {
        KoraRestActionReceiver.ensureChannels(getContext());
        call.resolve();
    }

    @PluginMethod
    public void scheduleRestTimer(PluginCall call) {
        long targetEndTimeMs = readLongParam(call, "targetEndTimeMs", 0L);
        if (targetEndTimeMs <= System.currentTimeMillis()) {
            call.reject("targetEndTimeMs must be in the future");
            return;
        }
        String exerciseName = call.getString("exerciseName", "");
        int restSeconds = call.getInt("restSeconds", 90);
        String nextActionLabel = call.getString("nextActionLabel", "→ Nächster Satz");
        String setProgress = call.getString("setProgress", "");

        KoraRestActionReceiver.scheduleRestTimer(
            getContext(),
            targetEndTimeMs,
            exerciseName,
            restSeconds,
            nextActionLabel,
            setProgress
        );
        call.resolve();
    }

    @PluginMethod
    public void cancelRestTimer(PluginCall call) {
        KoraRestActionReceiver.cancelRestTimer(getContext());
        call.resolve();
    }

    @PluginMethod
    public void scheduleFinishReminder(PluginCall call) {
        long targetTimeMs = readLongParam(call, "targetTimeMs", 0L);
        if (targetTimeMs <= System.currentTimeMillis()) {
            call.reject("targetTimeMs must be in the future");
            return;
        }
        String planName = call.getString("planName", "Training");
        int minutes = call.getInt("minutes", 30);

        KoraRestActionReceiver.scheduleFinishReminder(
            getContext(),
            targetTimeMs,
            planName,
            minutes
        );
        call.resolve();
    }

    @PluginMethod
    public void cancelFinishReminder(PluginCall call) {
        KoraRestActionReceiver.cancelFinishReminder(getContext());
        call.resolve();
    }

    @PluginMethod
    public void showImmediateNotification(PluginCall call) {
        String title = call.getString("title", "Kora Core");
        String body = call.getString("body", "");
        String tag = call.getString("tag", "kora-alert");
        boolean sent = KoraRestActionReceiver.showImmediateNotification(getContext(), title, body, tag);
        JSObject res = new JSObject();
        res.put("sent", sent);
        call.resolve(res);
    }

    @PluginMethod
    public void ackAction(PluginCall call) {
        String id = call.getString("id", "");
        KoraRestActionReceiver.removeActionById(getContext(), id);
        call.resolve();
    }

    @PluginMethod
    public void drainPendingActions(PluginCall call) {
        JSONArray queue = KoraRestActionReceiver.drainQueue(getContext());
        JSArray arr = new JSArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject obj = queue.optJSONObject(i);
            if (obj != null) {
                try {
                    arr.put(JSObject.fromJSONObject(obj));
                } catch (Exception ignored) {
                }
            }
        }
        JSObject res = new JSObject();
        res.put("actions", arr);
        call.resolve(res);
    }
}
