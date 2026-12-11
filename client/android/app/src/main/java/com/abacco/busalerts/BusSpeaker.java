// Reads bus alerts aloud, in English and then in the parent's language. The one
// speaker for the whole app: used by the open app (BusVoicePlugin) and by
// BusAlertMessagingService when the app is closed, so nothing is said twice.
package com.abacco.busalerts;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public final class BusSpeaker {
    private static final String TAG = "BusAlerts";
    // The voices many phone makers ship have no Telugu, or a poor one
    static final String GOOGLE_TTS = "com.google.android.tts";
    private static final int MAX_REMEMBERED = 60;
    private static final long PAUSE_MS = 350;
    private static final long WATCH_MS = 1500;
    private static final long TOO_LONG_MS = 30_000;
    private static BusSpeaker instance;

    static final class Line {
        final String lang;
        final String text;

        Line(String lang, String text) {
            this.lang = lang;
            this.text = text;
        }
    }

    private static final class Job {
        final List<Line> lines;
        final Runnable done;
        boolean again;

        Job(List<Line> lines, Runnable done) {
            this.lines = lines;
            this.done = done;
        }
    }

    static synchronized BusSpeaker get(Context context) {
        if (instance == null) instance = new BusSpeaker(context.getApplicationContext());
        return instance;
    }

    /** [{ "lang": "en", "text": "…" }, …] */
    static List<Line> parse(String json) {
        List<Line> out = new ArrayList<>();
        try {
            JSONArray list = new JSONArray(json);
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.getJSONObject(i);
                String text = o.optString("text", "").trim();
                if (!text.isEmpty()) out.add(new Line(o.optString("lang", "en"), text));
            }
        } catch (Exception e) {
            // no or old format: the caller uses the plain message
        }
        return out;
    }

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Job> jobs = new ArrayDeque<>();
    private final Set<String> said = Collections.synchronizedSet(new LinkedHashSet<>());
    private final AudioAttributes audio = new AudioAttributes.Builder()
            // Same volume as music and navigation, and lowers them while speaking
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build();
    private TextToSpeech tts;
    private boolean ready;
    private Job current;
    private AudioFocusRequest focus;

    private BusSpeaker(Context context) {
        this.context = context;
        main.post(() -> connect(hasGoogleVoices() ? GOOGLE_TTS : null));
    }

    boolean hasGoogleVoices() {
        try {
            context.getPackageManager().getPackageInfo(GOOGLE_TTS, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private void connect(String engine) {
        tts = new TextToSpeech(context, status -> main.post(() -> {
            if (status == TextToSpeech.SUCCESS) {
                ready = true;
                tts.setAudioAttributes(audio);
                tts.setOnUtteranceProgressListener(progress);
                next();
            } else if (engine != null) {
                connect(null); // Google voices are switched off: use the phone's own
            } else {
                Log.w(TAG, "this phone has no text-to-speech");
                Job job;
                while ((job = jobs.poll()) != null) job.done.run();
                synchronized (BusSpeaker.class) {
                    instance = null; // try again with the next alert
                }
            }
        }), engine);
    }

    // ── Settings kept for the closed app ─────────────────────────────────────
    private SharedPreferences settings() {
        return context.getSharedPreferences("bus_alerts", Context.MODE_PRIVATE);
    }

    boolean isOn() {
        return settings().getBoolean("voice", true);
    }

    void setOn(boolean on) {
        settings().edit().putBoolean("voice", on).apply();
    }

    /** Silent or vibrate: the parent does not want a talking phone now */
    boolean isPhoneSilent() {
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        return am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL;
    }

    // ── Speaking ─────────────────────────────────────────────────────────────
    /** Alerts wait for each other. done is always called, also when nothing was said. */
    void speak(String alertId, List<Line> lines, boolean interrupt, Runnable done) {
        if (alertId != null && !alertId.isEmpty()) {
            synchronized (said) {
                if (!said.add(alertId)) {
                    done.run();
                    return;
                }
                if (said.size() > MAX_REMEMBERED) said.remove(said.iterator().next());
            }
        }
        main.post(() -> {
            if (interrupt) stopNow();
            jobs.add(new Job(lines, done));
            next();
        });
    }

    void stop() {
        main.post(this::stopNow);
    }

    private void stopNow() {
        List<Job> dropped = new ArrayList<>(jobs);
        jobs.clear();
        if (current != null) dropped.add(current);
        current = null;
        if (ready) tts.stop();
        releaseFocus();
        for (Job job : dropped) job.done.run();
    }

    private void next() {
        if (!ready || current != null) return;
        current = jobs.poll();
        if (current == null) {
            releaseFocus();
            return;
        }
        takeFocus();
        String last = null;
        for (Line line : current.lines) {
            if (!useLanguage(line.lang)) continue;
            if (last != null) tts.playSilentUtterance(PAUSE_MS, TextToSpeech.QUEUE_ADD, "pause");
            String id = System.identityHashCode(current) + "-" + line.lang;
            if (tts.speak(line.text, TextToSpeech.QUEUE_ADD, new Bundle(), id) == TextToSpeech.SUCCESS) {
                last = id;
                Log.i(TAG, "speaking " + line.lang);
            }
        }
        lastId = last;
        Job job = current;
        if (last == null) failed(job);
        else main.postDelayed(() -> watch(job, 1, 0), WATCH_MS);
    }

    /** The speech engine can crash or be stopped by Android, and then never answers */
    private void watch(Job job, int round, int silent) {
        if (current != job) return; // finished
        int quiet = tts.isSpeaking() ? 0 : silent + 1;
        if (quiet >= 2 || round * WATCH_MS > TOO_LONG_MS) failed(job);
        else main.postDelayed(() -> watch(job, round + 1, quiet), WATCH_MS);
    }

    /** Start the engine again and try once more */
    private void failed(Job job) {
        current = null;
        ready = false;
        tts.shutdown();
        if (job.again) {
            job.done.run();
        } else {
            job.again = true;
            jobs.addFirst(job);
        }
        Log.w(TAG, "speech engine did not answer: starting it again");
        connect(hasGoogleVoices() ? GOOGLE_TTS : null);
    }

    private String lastId;

    private void finish() {
        Job job = current;
        current = null;
        if (job != null) job.done.run();
        next();
    }

    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        @Override public void onStart(String id) { }
        @Override public void onDone(String id) { ended(id); }
        @Override public void onError(String id) { ended(id); }
        private void ended(String id) {
            main.post(() -> { if (id.equals(lastId)) finish(); });
        }
    };

    static Locale localeOf(String lang) {
        return new Locale("hi".equals(lang) || "te".equals(lang) || "kn".equals(lang) ? lang : "en", "IN");
    }

    private boolean useLanguage(String lang) {
        Locale locale = localeOf(lang);
        if (tts.setLanguage(locale) < TextToSpeech.LANG_AVAILABLE) return false;
        Voice best = bestVoice(locale);
        if (best != null) tts.setVoice(best);
        tts.setSpeechRate("te".equals(lang) || "kn".equals(lang) ? 0.9f : 0.95f);
        return true;
    }

    /** The best voice that is on the phone; one from the internet only if there is no other */
    private Voice bestVoice(Locale locale) {
        Voice best = null;
        int bestScore = Integer.MIN_VALUE;
        try {
            for (Voice v : tts.getVoices()) {
                if (!v.getLocale().getLanguage().equals(locale.getLanguage())) continue;
                int score = v.getQuality();
                if (v.getLocale().getCountry().equals(locale.getCountry())) score += 250;
                if (v.isNetworkConnectionRequired()) score -= 600;
                Set<String> features = v.getFeatures();
                if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) score -= 900;
                if (score > bestScore) {
                    best = v;
                    bestScore = score;
                }
            }
        } catch (Exception e) {
            return null; // some phone makers' engines fail here: keep the default voice
        }
        return best;
    }

    /** Can this phone speak the language without the internet? */
    boolean hasVoice(String lang) {
        if (!ready) return true; // not known yet
        Locale locale = localeOf(lang);
        if (tts.isLanguageAvailable(locale) < TextToSpeech.LANG_AVAILABLE) return false;
        Voice v = bestVoice(locale);
        return v == null || v.getFeatures() == null
                || !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
    }

    boolean isReady() {
        return ready;
    }

    private void takeFocus() {
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (am == null || Build.VERSION.SDK_INT < 26 || focus != null) return;
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(audio)
                .build();
        am.requestAudioFocus(focus);
    }

    private void releaseFocus() {
        AudioManager am = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (am != null && focus != null && Build.VERSION.SDK_INT >= 26) am.abandonAudioFocusRequest(focus);
        focus = null;
    }
}
