package com.abacco.schoolapp;

import android.content.pm.ApplicationInfo;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;

import com.abacco.busalerts.BusVoicePlugin;
import com.getcapacitor.BridgeActivity;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;

public class MainActivity extends BridgeActivity {

    private AppUpdater updater;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BusVoicePlugin.class); // reads bus alerts aloud
        super.onCreate(savedInstanceState);
        updater = new AppUpdater(this, AppUpdateManagerFactory.create(this));
    }

    @Override
    public void onResume() {
        super.onResume();
        updater.check(); // a new version on the Play Store must be installed
    }

    @Override
    public void onDestroy() {
        updater.close();
        super.onDestroy();
    }

    @Override
    public void onStart() {
        super.onStart();

        if (getBridge() != null) {

            // Allow mixed content ONLY when the app is running
            // as a debuggable build.
            //
            // This allows local testing with:
            // http://10.0.2.2:5001
            //
            // Production/release builds will NOT enable this.
            boolean isDebuggable =
                    (getApplicationInfo().flags &
                    ApplicationInfo.FLAG_DEBUGGABLE) != 0;

            if (isDebuggable) {
                WebSettings webSettings =
                        getBridge().getWebView().getSettings();

                webSettings.setMixedContentMode(
                        WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                );
            }

            // Preserve existing microphone/camera permission handling
            getBridge().getWebView().setWebChromeClient(
                new WebChromeClient() {
                    @Override
                    public void onPermissionRequest(
                            PermissionRequest request) {
                        request.grant(request.getResources());
                    }
                }
            );
        }
    }
}