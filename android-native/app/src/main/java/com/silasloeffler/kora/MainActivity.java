package com.silasloeffler.kora;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme_NoActionBar);
        registerPlugin(KoraRestNotificationPlugin.class);
        registerPlugin(KoraBackupPlugin.class);
        super.onCreate(savedInstanceState);
        handleKoraActionIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleKoraActionIntent(intent);
    }

    private void handleKoraActionIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra(KoraRestActionReceiver.EXTRA_KORA_ACTION);
        if (action == null || action.isEmpty()) return;

        intent.removeExtra(KoraRestActionReceiver.EXTRA_KORA_ACTION);
        JSONObject payload = KoraRestActionReceiver.enqueueAction(
            this,
            action,
            0,
            System.currentTimeMillis()
        );
        KoraRestNotificationPlugin.emitActionToWeb(payload);
    }
}
