// ═══════════════════════════════════════════════════════════════════════════════
// Receives Firebase bus alerts on Android — also when the app is CLOSED — and
//   1. shows a notification ("School bus has started", "Your stop is next" …)
//   2. reads the message aloud in English and then in the parent's language
//      (see BusSpeaker.java), unless the phone is silent or on vibrate.
//
// It extends the Capacitor push plugin's service, so the JS side
// (@capacitor/push-notifications) keeps working exactly as before.
// When the app is open on screen the app itself shows the alert.
//
// Registered in AndroidManifest.xml (see AndroidManifest.busalerts.xml).
// The package name here does NOT need to match your app id.
// ═══════════════════════════════════════════════════════════════════════════════
package com.abacco.busalerts;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class BusAlertMessagingService extends MessagingService {
    private static final String TAG = "BusAlerts";
    private static final String CHANNEL_ID = "bus_alerts";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        super.onMessageReceived(message); // keep Capacitor JS events working

        Map<String, String> data = message.getData();
        if (data == null || !"bus_alert".equals(data.get("kind"))) return;
        String title = nonEmpty(data.get("title"), "School bus");
        String body = nonEmpty(data.get("message"), "");
        String bodyEn = nonEmpty(data.get("messageEn"), body);
        String lang = nonEmpty(data.get("lang"), "en");
        String alertId = nonEmpty(data.get("alertId"), String.valueOf(System.currentTimeMillis()));

        // English first, then the parent's language
        List<BusSpeaker.Line> lines = BusSpeaker.parse(nonEmpty(data.get("speech"), "[]"));
        if (lines.isEmpty()) { // server from before the two-language alerts
            lines.add(new BusSpeaker.Line("en", bodyEn));
            if (!"en".equals(lang)) lines.add(new BusSpeaker.Line(lang, body));
        }

        // The open app shows the alert itself. It speaks it too, but may have no
        // live connection just now: whoever comes first speaks.
        if (!isAppInForeground()) showNotification(title, body, alertId);
        if (!"0".equals(data.get("speak"))) speak(alertId, lines);
    }

    // ── Notification ───────────────────────────────────────────────────────────
    private void showNotification(String title, String body, String alertId) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "School bus alerts", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Bus started, your stop is next, bus arriving");
                ch.enableVibration(true);
                NotificationManager nm = getSystemService(NotificationManager.class);
                if (nm != null) nm.createNotificationChannel(ch);
            }
            Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (open != null) open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = open != null ? PendingIntent.getActivity(this, 0, open, flags) : null;

            int icon = getResources().getIdentifier("ic_stat_bus", "drawable", getPackageName());
            if (icon == 0) icon = getApplicationInfo().icon;

            NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setSmallIcon(icon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setAutoCancel(true);
            if (pi != null) b.setContentIntent(pi);

            NotificationManagerCompat nmc = NotificationManagerCompat.from(this);
            if (nmc.areNotificationsEnabled()) nmc.notify(alertId.hashCode(), b.build());
        } catch (Exception e) {
            Log.w(TAG, "notification failed", e);
        }
    }

    // ── Voice (waits until spoken, so that Android does not stop us halfway) ─────
    private void speak(String alertId, List<BusSpeaker.Line> lines) {
        BusSpeaker speaker = BusSpeaker.get(this);
        if (lines.isEmpty() || !speaker.isOn() || speaker.isPhoneSilent()) return;
        CountDownLatch done = new CountDownLatch(1);
        speaker.speak(alertId, lines, false, done::countDown);
        try {
            done.await(25, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private boolean isAppInForeground() {
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (am == null) return false;
        List<ActivityManager.RunningAppProcessInfo> procs = am.getRunningAppProcesses();
        if (procs == null) return false;
        for (ActivityManager.RunningAppProcessInfo p : procs) {
            if (getPackageName().equals(p.processName)) {
                return p.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
            }
        }
        return false;
    }

    private static String nonEmpty(String v, String d) {
        return v == null || v.isEmpty() ? d : v;
    }
}