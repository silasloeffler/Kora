package com.silasloeffler.kora;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONArray;
import org.json.JSONObject;

public class KoraRestActionReceiver extends BroadcastReceiver {

    public static final String CHANNEL_REST_EXPIRED = "kora_rest_timer_v2";
    public static final String CHANNEL_REST_LIVE = "kora_rest_live";
    public static final String CHANNEL_COACH = "kora_coach_v2";

    public static final int NOTIF_ID_REST_EXPIRED = 2001;
    public static final int NOTIF_ID_REST_LIVE = 2002;
    public static final int NOTIF_ID_FINISH_REMINDER = 2003;
    public static final int NOTIF_ID_IMMEDIATE = 2004;
    public static final int NOTIF_ID_TEST = 2005;

    public static final String ACTION_TIMER_EXPIRED = "com.silasloeffler.kora.ACTION_TIMER_EXPIRED";
    public static final String ACTION_EXTEND_30 = "com.silasloeffler.kora.ACTION_EXTEND_30";
    public static final String ACTION_NEXT_SET = "com.silasloeffler.kora.ACTION_NEXT_SET";
    public static final String ACTION_FINISH_REMINDER = "com.silasloeffler.kora.ACTION_FINISH_REMINDER";
    public static final String ACTION_SNOOZE_FINISH = "com.silasloeffler.kora.ACTION_SNOOZE_FINISH";
    public static final String EXTRA_KORA_ACTION = "kora_action";

    private static final String PREFS_NAME = "kora_notif_actions";
    private static final String KEY_QUEUE = "queue";
    private static final String KEY_REST_META = "last_rest_meta";
    private static final String KEY_FINISH_META = "last_finish_meta";
    private static final String KEY_LAST_EXPIRED_TARGET_MS = "last_expired_target_ms";
    private static final String KEY_LAST_NEXT_SET_MS = "last_next_set_ms";
    private static final long NEXT_SET_DEBOUNCE_MS = 650L;

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static Runnable pendingInProcessExpiry = null;

    private static final int REQ_TIMER_EXPIRED_ALARM = 3101;
    private static final int REQ_EXTEND_30 = 3102;
    private static final int REQ_NEXT_SET = 3103;
    private static final int REQ_FINISH_ALARM = 3104;
    private static final int REQ_SNOOZE_FINISH = 3105;
    private static final int REQ_OPEN_APP = 3106;
    private static final int REQ_FINISH_OPEN = 3107;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null || intent.getAction() == null) {
            return;
        }
        ensureChannels(context);
        String action = intent.getAction();

        if (ACTION_TIMER_EXPIRED.equals(action)) {
            handleTimerExpired(context, intent);
        } else if (ACTION_EXTEND_30.equals(action)) {
            handleExtend30(context);
        } else if (ACTION_NEXT_SET.equals(action)) {
            handleNextSet(context);
        } else if (ACTION_FINISH_REMINDER.equals(action)) {
            handleFinishReminder(context, intent);
        } else if (ACTION_SNOOZE_FINISH.equals(action)) {
            handleSnoozeFinish(context);
        }
    }

    private void handleTimerExpired(Context context, Intent intent) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONObject meta = readJsonObject(prefs.getString(KEY_REST_META, "{}"));
        String exerciseName = intent.getStringExtra("exerciseName");
        if (exerciseName == null || exerciseName.isEmpty()) {
            exerciseName = meta.optString("exerciseName", "");
        }
        String nextActionLabel = intent.getStringExtra("nextActionLabel");
        if (nextActionLabel == null || nextActionLabel.isEmpty()) {
            nextActionLabel = meta.optString("nextActionLabel", "→ Nächster Satz");
        }
        String setProgress = intent.getStringExtra("setProgress");
        if (setProgress == null || setProgress.isEmpty()) {
            setProgress = meta.optString("setProgress", "");
        }
        long targetEndTimeMs = intent.getLongExtra("targetEndTimeMs", meta.optLong("targetEndTimeMs", 0L));
        fireRestTimerExpired(context, targetEndTimeMs, exerciseName, nextActionLabel, setProgress);
    }

    public static synchronized void fireRestTimerExpired(
        Context context,
        long targetEndTimeMs,
        String exerciseName,
        String nextActionLabel,
        String setProgress
    ) {
        if (context == null) {
            return;
        }
        ensureChannels(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_REST_LIVE);
        }
        if (!canNotify(context) || nm == null) {
            return;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (targetEndTimeMs > 0L) {
            long lastExpired = prefs.getLong(KEY_LAST_EXPIRED_TARGET_MS, 0L);
            if (lastExpired == targetEndTimeMs) {
                return;
            }
            prefs.edit().putLong(KEY_LAST_EXPIRED_TARGET_MS, targetEndTimeMs).apply();
        }

        String safeName = exerciseName != null ? exerciseName.trim() : "";
        String safeProgress = setProgress != null ? setProgress.trim() : "";
        String safeNextLabel = (nextActionLabel != null && !nextActionLabel.trim().isEmpty())
            ? nextActionLabel.trim()
            : "→ Nächster Satz";

        String nameWithProgress = !safeName.isEmpty() && !safeProgress.isEmpty()
            ? safeName + " (" + safeProgress + ")"
            : safeName;
        String body = !nameWithProgress.isEmpty()
            ? "Weiter geht's mit " + nameWithProgress + " — nächster Satz!"
            : "Deine Pause ist um — bereit für den nächsten Satz!";

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_REST_EXPIRED)
            .setSmallIcon(R.drawable.ic_stat_kora)
            .setColor(0xFFFA2D48)
            .setContentTitle("Satzpause beendet 💪")
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setSound(soundUri)
            .setVibrate(new long[]{0L, 300L, 120L, 300L})
            .setAutoCancel(true)
            .setContentIntent(createOpenAppIntent(context))
            .addAction(0, "+30s Pause", createBroadcastAction(context, ACTION_EXTEND_30, REQ_EXTEND_30))
            .addAction(0, safeNextLabel, createBroadcastAction(context, ACTION_NEXT_SET, REQ_NEXT_SET));

        nm.notify(NOTIF_ID_REST_EXPIRED, builder.build());
    }

    public static boolean showImmediateNotification(
        Context context,
        String title,
        String body,
        String tag
    ) {
        if (context == null) {
            return false;
        }
        ensureChannels(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (!canNotify(context) || nm == null) {
            return false;
        }

        String safeTag = tag != null ? tag : "kora-alert";
        String channelId = safeTag.contains("timer") ? CHANNEL_REST_EXPIRED : CHANNEL_COACH;
        int notifId = safeTag.contains("timer")
            ? NOTIF_ID_REST_EXPIRED
            : safeTag.contains("test")
                ? NOTIF_ID_TEST
                : NOTIF_ID_IMMEDIATE;

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_kora)
            .setColor(0xFFFA2D48)
            .setContentTitle(title != null && !title.isEmpty() ? title : "Kora Core")
            .setContentText(body != null ? body : "")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setSound(soundUri)
            .setVibrate(new long[]{0L, 250L, 100L, 250L})
            .setAutoCancel(true)
            .setContentIntent(createOpenAppIntent(context));

        nm.notify(notifId, builder.build());
        return true;
    }

    private void handleExtend30(Context context) {
        long now = System.currentTimeMillis();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONObject meta = readJsonObject(prefs.getString(KEY_REST_META, "{}"));

        long currentEnd = meta.optLong("targetEndTimeMs", 0L);
        long nextEnd = (currentEnd > now ? currentEnd : now) + 30_000L;
        String exerciseName = meta.optString("exerciseName", "");
        int restSeconds = meta.optInt("restSeconds", 90);
        String nextActionLabel = meta.optString("nextActionLabel", "→ Nächster Satz");
        String setProgress = meta.optString("setProgress", "");

        scheduleRestTimer(context, nextEnd, exerciseName, restSeconds, nextActionLabel, setProgress);
        JSONObject payload = enqueueAction(context, "extend_30", 30, now);
        KoraRestNotificationPlugin.emitActionToWeb(payload);
    }

    private void handleNextSet(Context context) {
        long now = System.currentTimeMillis();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long lastNextSetMs = prefs.getLong(KEY_LAST_NEXT_SET_MS, 0L);
        if (now - lastNextSetMs >= 0L && now - lastNextSetMs < NEXT_SET_DEBOUNCE_MS) {
            return;
        }
        prefs.edit().putLong(KEY_LAST_NEXT_SET_MS, now).apply();

        JSONObject meta = readJsonObject(prefs.getString(KEY_REST_META, "{}"));
        String exerciseName = meta.optString("exerciseName", "");
        int restSeconds = Math.max(15, meta.optInt("restSeconds", 90));
        String nextActionLabel = meta.optString("nextActionLabel", "→ Nächster Satz");
        String setProgress = meta.optString("setProgress", "");

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_REST_EXPIRED);
            nm.cancel(NOTIF_ID_REST_LIVE);
        }

        // Start fallback rest countdown right away so lockscreen stays updated even if WebView is frozen;
        // if JS is awake, it immediately replaces/cancels this via scheduleRestTimer/cancelRestTimer.
        scheduleRestTimer(context, now + restSeconds * 1000L, exerciseName, restSeconds, nextActionLabel, setProgress);

        JSONObject payload = enqueueAction(context, "next_set", 0, now);
        KoraRestNotificationPlugin.emitActionToWeb(payload);
    }

    private void handleFinishReminder(Context context, Intent intent) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (!canNotify(context) || nm == null) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONObject meta = readJsonObject(prefs.getString(KEY_FINISH_META, "{}"));
        String planName = intent.getStringExtra("planName");
        if (planName == null || planName.isEmpty()) {
            planName = meta.optString("planName", "Training");
        }
        int minutes = intent.getIntExtra("minutes", meta.optInt("minutes", 30));

        Intent finishLaunch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (finishLaunch == null) {
            finishLaunch = new Intent(context, MainActivity.class);
        }
        finishLaunch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        finishLaunch.putExtra(EXTRA_KORA_ACTION, "finish_workout");
        PendingIntent finishPi = PendingIntent.getActivity(
            context,
            REQ_FINISH_OPEN,
            finishLaunch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_COACH)
            .setSmallIcon(R.drawable.ic_stat_kora)
            .setColor(0xFFFA2D48)
            .setContentTitle("Training noch aktiv ⏱️")
            .setContentText(planName + " läuft seit über " + minutes + " Min — jetzt abschließen?")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setSound(soundUri)
            .setAutoCancel(true)
            .setContentIntent(finishPi)
            .addAction(0, "Abschließen", finishPi)
            .addAction(0, "+30 Min", createBroadcastAction(context, ACTION_SNOOZE_FINISH, REQ_SNOOZE_FINISH));

        nm.notify(NOTIF_ID_FINISH_REMINDER, builder.build());
    }

    private void handleSnoozeFinish(Context context) {
        long now = System.currentTimeMillis();
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_FINISH_REMINDER);
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONObject meta = readJsonObject(prefs.getString(KEY_FINISH_META, "{}"));
        String planName = meta.optString("planName", "Training");
        scheduleFinishReminder(context, now + 30 * 60_000L, planName, 30);

        JSONObject payload = enqueueAction(context, "snooze_finish_30", 0, now);
        KoraRestNotificationPlugin.emitActionToWeb(payload);
    }

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) {
            return;
        }

        Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes timerAudio = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        AudioAttributes coachAudio = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        NotificationChannel expiredChannel = new NotificationChannel(
            CHANNEL_REST_EXPIRED,
            "Satzpausen-Timer",
            NotificationManager.IMPORTANCE_HIGH
        );
        expiredChannel.setDescription("Benachrichtigung mit Ton wenn die Satzpause endet");
        expiredChannel.setSound(soundUri, timerAudio);
        expiredChannel.enableVibration(true);
        expiredChannel.setVibrationPattern(new long[]{0L, 300L, 120L, 300L});
        expiredChannel.enableLights(true);
        expiredChannel.setLightColor(0xFFFA2D48);
        expiredChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(expiredChannel);

        NotificationChannel liveChannel = new NotificationChannel(
            CHANNEL_REST_LIVE,
            "Aktive Satzpause (Live)",
            NotificationManager.IMPORTANCE_LOW
        );
        liveChannel.setDescription("Laufender Countdown mit +30s und Nächster-Satz Buttons");
        liveChannel.setShowBadge(false);
        liveChannel.setSound(null, null);
        nm.createNotificationChannel(liveChannel);

        NotificationChannel coachChannel = new NotificationChannel(
            CHANNEL_COACH,
            "Kora KI-Coach & Erinnerungen",
            NotificationManager.IMPORTANCE_HIGH
        );
        coachChannel.setDescription("Proaktive Check-ins & Workout-Abschluss-Erinnerungen");
        coachChannel.setSound(soundUri, coachAudio);
        coachChannel.enableVibration(true);
        coachChannel.setVibrationPattern(new long[]{0L, 250L, 100L, 250L});
        coachChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(coachChannel);
    }

    public static boolean canNotify(Context context) {
        if (Build.VERSION.SDK_INT >= 33) {
            return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static void scheduleRestTimer(
        Context context,
        long targetEndTimeMs,
        String exerciseName,
        int restSeconds,
        String nextActionLabel,
        String setProgress
    ) {
        ensureChannels(context);
        cancelRestTimer(context);

        long now = System.currentTimeMillis();
        if (targetEndTimeMs <= now) {
            return;
        }

        String safeName = exerciseName != null ? exerciseName.trim() : "";
        String safeProgress = setProgress != null ? setProgress.trim() : "";
        String safeNextLabel = (nextActionLabel != null && !nextActionLabel.trim().isEmpty())
            ? nextActionLabel.trim()
            : "→ Nächster Satz";

        try {
            JSONObject meta = new JSONObject();
            meta.put("exerciseName", safeName);
            meta.put("restSeconds", Math.max(15, restSeconds));
            meta.put("nextActionLabel", safeNextLabel);
            meta.put("setProgress", safeProgress);
            meta.put("targetEndTimeMs", targetEndTimeMs);
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_REST_META, meta.toString())
                .putLong(KEY_LAST_EXPIRED_TARGET_MS, 0L)
                .apply();
        } catch (Exception ignored) {
        }

        // 1) Ongoing silent countdown notification with instant background controls
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && canNotify(context) && targetEndTimeMs - now > 1500L) {
            String title = safeName.isEmpty()
                ? "Satzpause läuft"
                : (!safeProgress.isEmpty() ? "Pause • " + safeName + " (" + safeProgress + ")" : "Pause • " + safeName);
            NotificationCompat.Builder liveBuilder = new NotificationCompat.Builder(context, CHANNEL_REST_LIVE)
                .setSmallIcon(R.drawable.ic_stat_kora)
                .setColor(0xFFFA2D48)
                .setContentTitle(title)
                .setContentText("Direkt verlängern oder nächsten Satz abhaken")
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setWhen(targetEndTimeMs)
                .setShowWhen(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setContentIntent(createOpenAppIntent(context))
                .addAction(0, "+30s Pause", createBroadcastAction(context, ACTION_EXTEND_30, REQ_EXTEND_30))
                .addAction(0, safeNextLabel, createBroadcastAction(context, ACTION_NEXT_SET, REQ_NEXT_SET));

            nm.notify(NOTIF_ID_REST_LIVE, liveBuilder.build());
        }

        // 2) In-process handler backup (fires reliably while process stays alive, deduplicated with AlarmManager)
        final Context appContext = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        long delayMs = Math.max(0L, targetEndTimeMs - now);
        Runnable expiryRunnable = () -> fireRestTimerExpired(appContext, targetEndTimeMs, safeName, safeNextLabel, safeProgress);
        pendingInProcessExpiry = expiryRunnable;
        MAIN_HANDLER.postDelayed(expiryRunnable, delayMs);

        // 3) Exact alarm when rest expires (fires even if app is backgrounded or process frozen)
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        Intent alarmIntent = new Intent(context, KoraRestActionReceiver.class);
        alarmIntent.setAction(ACTION_TIMER_EXPIRED);
        alarmIntent.putExtra("exerciseName", safeName);
        alarmIntent.putExtra("nextActionLabel", safeNextLabel);
        alarmIntent.putExtra("setProgress", safeProgress);
        alarmIntent.putExtra("targetEndTimeMs", targetEndTimeMs);
        PendingIntent alarmPi = PendingIntent.getBroadcast(
            context,
            REQ_TIMER_EXPIRED_ALARM,
            alarmIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        scheduleExactOrFallback(alarmManager, targetEndTimeMs, alarmPi);
    }

    public static void cancelRestTimer(Context context) {
        if (pendingInProcessExpiry != null) {
            MAIN_HANDLER.removeCallbacks(pendingInProcessExpiry);
            pendingInProcessExpiry = null;
        }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_LAST_EXPIRED_TARGET_MS, 0L)
            .apply();

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_REST_LIVE);
            nm.cancel(NOTIF_ID_REST_EXPIRED);
        }
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            Intent alarmIntent = new Intent(context, KoraRestActionReceiver.class);
            alarmIntent.setAction(ACTION_TIMER_EXPIRED);
            PendingIntent alarmPi = PendingIntent.getBroadcast(
                context,
                REQ_TIMER_EXPIRED_ALARM,
                alarmIntent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (alarmPi != null) {
                alarmManager.cancel(alarmPi);
                alarmPi.cancel();
            }
        }
    }

    public static void scheduleFinishReminder(
        Context context,
        long targetTimeMs,
        String planName,
        int minutes
    ) {
        ensureChannels(context);
        cancelFinishReminder(context);
        if (targetTimeMs <= System.currentTimeMillis()) {
            return;
        }

        String safePlan = (planName != null && !planName.trim().isEmpty()) ? planName.trim() : "Training";
        try {
            JSONObject meta = new JSONObject();
            meta.put("planName", safePlan);
            meta.put("minutes", minutes);
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FINISH_META, meta.toString())
                .apply();
        } catch (Exception ignored) {
        }

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) {
            return;
        }
        Intent alarmIntent = new Intent(context, KoraRestActionReceiver.class);
        alarmIntent.setAction(ACTION_FINISH_REMINDER);
        alarmIntent.putExtra("planName", safePlan);
        alarmIntent.putExtra("minutes", minutes);
        PendingIntent alarmPi = PendingIntent.getBroadcast(
            context,
            REQ_FINISH_ALARM,
            alarmIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        scheduleExactOrFallback(alarmManager, targetTimeMs, alarmPi);
    }

    public static void cancelFinishReminder(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_FINISH_REMINDER);
        }
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null) {
            Intent alarmIntent = new Intent(context, KoraRestActionReceiver.class);
            alarmIntent.setAction(ACTION_FINISH_REMINDER);
            PendingIntent alarmPi = PendingIntent.getBroadcast(
                context,
                REQ_FINISH_ALARM,
                alarmIntent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
            );
            if (alarmPi != null) {
                alarmManager.cancel(alarmPi);
                alarmPi.cancel();
            }
        }
    }

    public static synchronized JSONObject enqueueAction(
        Context context,
        String action,
        int seconds,
        long timestamp
    ) {
        JSONObject item = new JSONObject();
        try {
            item.put("id", timestamp + "_" + System.nanoTime());
            item.put("action", action);
            if (seconds > 0) {
                item.put("seconds", seconds);
            }
            item.put("timestamp", timestamp);

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(KEY_QUEUE, "[]"));
            arr.put(item);
            prefs.edit().putString(KEY_QUEUE, arr.toString()).apply();
        } catch (Exception ignored) {
        }
        return item;
    }

    public static synchronized void removeActionById(Context context, String actionId) {
        if (context == null || actionId == null || actionId.isEmpty()) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_QUEUE, "[]");
        try {
            JSONArray arr = new JSONArray(raw);
            JSONArray kept = new JSONArray();
            boolean changed = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj != null && actionId.equals(obj.optString("id", ""))) {
                    changed = true;
                    continue;
                }
                if (obj != null) {
                    kept.put(obj);
                }
            }
            if (changed) {
                prefs.edit().putString(KEY_QUEUE, kept.toString()).apply();
            }
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray drainQueue(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_QUEUE, "[]");
        prefs.edit().putString(KEY_QUEUE, "[]").apply();
        try {
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void scheduleExactOrFallback(
        AlarmManager alarmManager,
        long triggerAtMillis,
        PendingIntent pendingIntent
    ) {
        try {
            boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
            if (canExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
            }
        } catch (SecurityException e) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent);
        }
    }

    private static PendingIntent createBroadcastAction(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, KoraRestActionReceiver.class);
        intent.setAction(action);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createOpenAppIntent(Context context) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch == null) {
            launch = new Intent(context, MainActivity.class);
        }
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            REQ_OPEN_APP,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static JSONObject readJsonObject(String raw) {
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return new JSONObject();
        }
    }
}
