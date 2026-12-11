// Lets the web part of the app use BusSpeaker (client/src/shared/push/parentPush.js).
// Registered in MainActivity.
package com.abacco.busalerts;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BusVoice")
public class BusVoicePlugin extends Plugin {
    @Override
    public void load() {
        BusSpeaker.get(getContext()); // connecting takes a second: be ready for the first alert
    }

    /**
     * { id?, lines: [{ lang, text }], interrupt? } — answers when it was said.
     * interrupt = the parent pressed a button, so it is spoken on a silent phone too.
     */
    @PluginMethod
    public void speak(PluginCall call) {
        boolean asked = Boolean.TRUE.equals(call.getBoolean("interrupt", false));
        if (!asked && BusSpeaker.get(getContext()).isPhoneSilent()) {
            call.resolve();
            return;
        }
        String lines = call.getArray("lines") == null ? "[]" : call.getArray("lines").toString();
        BusSpeaker.get(getContext()).speak(
                call.getString("id"),
                BusSpeaker.parse(lines),
                asked,
                call::resolve);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        BusSpeaker.get(getContext()).stop();
        call.resolve();
    }

    /** Also used when the app is closed */
    @PluginMethod
    public void setEnabled(PluginCall call) {
        BusSpeaker.get(getContext()).setOn(Boolean.TRUE.equals(call.getBoolean("on", true)));
        call.resolve();
    }

    /** { en, hi, te } → can the phone speak it?  silent → phone on silent or vibrate */
    @PluginMethod
    public void status(PluginCall call) {
        status(call, 10);
    }

    private void status(PluginCall call, int tries) {
        BusSpeaker speaker = BusSpeaker.get(getContext());
        if (!speaker.isReady() && tries > 0) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> status(call, tries - 1), 400);
            return;
        }
        JSObject out = new JSObject();
        for (String lang : new String[] { "en", "hi", "te" }) out.put(lang, speaker.isReady() && speaker.hasVoice(lang));
        out.put("silent", speaker.isPhoneSilent());
        call.resolve(out);
    }

    /** Opens the phone's page for downloading voices */
    @PluginMethod
    public void installVoices(PluginCall call) {
        boolean google = BusSpeaker.get(getContext()).hasGoogleVoices();
        Intent[] pages = google
                ? new Intent[] {
                    new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).setPackage(BusSpeaker.GOOGLE_TTS),
                    new Intent("com.android.settings.TTS_SETTINGS"),
                }
                : new Intent[] {
                    new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + BusSpeaker.GOOGLE_TTS)),
                    new Intent("com.android.settings.TTS_SETTINGS"),
                };
        for (Intent page : pages) {
            try {
                getContext().startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                call.resolve();
                return;
            } catch (Exception e) {
                // not on this phone: try the next page
            }
        }
        call.reject("No page for voices on this phone");
    }
}
