package com.enggclusterpune.hr;

import android.content.Context;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The few things the web page cannot do itself: printing, spotting a fake-location app, and the app lock switch. */
@CapacitorPlugin(name = "ClusterDevice")
public class DevicePlugin extends Plugin {

    private WebView printing; // held until the print job has read it

    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        getActivity().runOnUiThread(() -> {
            if (html == null) {
                send(getBridge().getWebView());
            } else {
                WebView page = new WebView(getContext()); // scripts stay off
                page.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        send(view);
                    }
                });
                page.loadDataWithBaseURL("https://hr.enggclusterpune.com/", html, "text/html", "utf-8", null);
                printing = page;
            }
            call.resolve();
        });
    }

    private void send(WebView view) {
        PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
        manager.print("ClusterHR", view.createPrintDocumentAdapter("ClusterHR"), null);
    }

    // shortcut: reads the last known fixes, which catches the common fake-location apps but not a rooted phone.
    @PluginMethod
    public void mockLocation(PluginCall call) {
        boolean mock = false;
        LocationManager manager = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        for (String provider : manager.getProviders(true)) {
            try {
                Location at = manager.getLastKnownLocation(provider);
                if (at == null || System.currentTimeMillis() - at.getTime() > 120_000) continue;
                if (Build.VERSION.SDK_INT >= 31 ? at.isMock() : at.isFromMockProvider()) mock = true;
            } catch (SecurityException ignored) {
                // Location not allowed yet: nothing to report.
            }
        }
        call.resolve(new JSObject().put("mock", mock));
    }

    @PluginMethod
    public void appLock(PluginCall call) {
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("app", Context.MODE_PRIVATE);
        Boolean on = call.getBoolean("on");
        if (on != null) prefs.edit().putBoolean("lock", on).apply();
        call.resolve(new JSObject().put("on", prefs.getBoolean("lock", false)));
    }
}
