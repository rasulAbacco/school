// Mandatory updates. When a newer version is on the Play Store, Google Play's own
// "Update available" page opens over the app. Whoever closes it can only update or
// leave the app. No internet, or not installed from the Play Store: the app opens
// as usual.
package com.abacco.schoolapp;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;

import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

public class AppUpdater {
    private static final String TAG = "AppUpdater";
    private static final AppUpdateOptions IMMEDIATE =
            AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build();

    private final AppCompatActivity activity;
    private final AppUpdateManager play;
    private final ActivityResultLauncher<IntentSenderRequest> page;
    private boolean busy; // asking Google Play, or its page is open
    private boolean failed; // Play could not update: send the user to the store page
    private AlertDialog dialog;

    /** Create in onCreate */
    public AppUpdater(AppCompatActivity activity, AppUpdateManager play) {
        this.activity = activity;
        this.play = play;
        page = activity.registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(),
                result -> pageClosed(result.getResultCode()));
    }

    /** Call in every onResume: also finds an update that was interrupted */
    public void check() {
        check(false);
    }

    private void check(boolean tapped) {
        if (busy) return;
        busy = true;
        play.getAppUpdateInfo()
                .addOnSuccessListener(activity, info -> {
                    busy = false;
                    if (!isNeeded(info)) close();
                    else if (dialog == null || tapped) open(info);
                })
                .addOnFailureListener(activity, e -> {
                    busy = false;
                    Log.i(TAG, "no update check: " + e.getMessage());
                });
    }

    private static boolean isNeeded(AppUpdateInfo info) {
        int state = info.updateAvailability();
        return state == UpdateAvailability.UPDATE_AVAILABLE
                || state == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
    }

    private void open(AppUpdateInfo info) {
        if (info.isUpdateTypeAllowed(IMMEDIATE)) {
            try {
                busy = openPage(info, page);
            } catch (RuntimeException e) {
                Log.w(TAG, "update page did not open", e);
            }
        }
        if (busy) {
            close();
            return;
        }
        failed = true;
        askAgain();
    }

    protected boolean openPage(AppUpdateInfo info, ActivityResultLauncher<IntentSenderRequest> page) {
        return play.startUpdateFlowForResult(info, page, IMMEDIATE);
    }

    private void pageClosed(int result) {
        busy = false;
        if (result == Activity.RESULT_OK) return; // Play restarts the app
        failed = result != Activity.RESULT_CANCELED;
        askAgain();
    }

    private void askAgain() {
        if (dialog != null || activity.isFinishing()) return;
        dialog = new AlertDialog.Builder(activity)
                .setTitle(R.string.update_title)
                .setMessage(R.string.update_message)
                .setCancelable(false)
                .setPositiveButton(R.string.update_now, null)
                .setNegativeButton(R.string.update_close_app, (d, which) -> activity.finishAndRemoveTask())
                .create();
        dialog.show();
        // Set here, so that the dialog stays open until the update page is really there
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (failed) openStore();
            else check(true);
        });
    }

    private void openStore() {
        String id = activity.getPackageName();
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + id))
                    .setPackage("com.android.vending"));
        } catch (ActivityNotFoundException e) {
            try {
                activity.startActivity(new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=" + id)));
            } catch (ActivityNotFoundException none) {
                Log.w(TAG, "no Play Store and no browser");
            }
        }
    }

    /** In onDestroy, and when no update is needed any more */
    public void close() {
        if (dialog != null) dialog.dismiss();
        dialog = null;
    }
}
