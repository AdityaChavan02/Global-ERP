package com.enggclusterpune.hr;

import android.app.KeyguardManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final long GRACE_MS = 60_000; // coming back within a minute (camera, share sheet) does not lock

    private long leftAt = -GRACE_MS;
    private boolean unlocked;
    private boolean asking;
    private ActivityResultLauncher<android.content.Intent> unlock;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DevicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Keeps the page clear of the status bar, the notch, the navigation buttons and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content), (view, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        unlock = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            asking = false;
            if (result.getResultCode() == RESULT_OK) {
                unlocked = true;
                show(true);
            } else {
                moveTaskToBack(true);
            }
        });
    }

    @Override
    public void onStart() {
        super.onStart();
        if (asking) return;
        if (!getSharedPreferences("app", MODE_PRIVATE).getBoolean("lock", false)) return;
        if (unlocked && SystemClock.elapsedRealtime() - leftAt < GRACE_MS) return;
        KeyguardManager keyguard = getSystemService(KeyguardManager.class);
        // No screen lock on the phone: there is nothing to check against.
        if (!keyguard.isDeviceSecure()) return;
        unlocked = false;
        asking = true;
        show(false);
        unlock.launch(keyguard.createConfirmDeviceCredentialIntent("ClusterHR", "Unlock to continue"));
    }

    @Override
    public void onStop() {
        super.onStop();
        if (!asking) leftAt = SystemClock.elapsedRealtime();
    }

    private void show(boolean visible) {
        findViewById(android.R.id.content).setVisibility(visible ? View.VISIBLE : View.INVISIBLE);
    }
}
