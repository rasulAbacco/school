package com.abacco.busdriver;

import android.os.Bundle;

import com.abacco.busalerts.BusVoicePlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BusVoicePlugin.class); // "Next stop, …"
        super.onCreate(savedInstanceState);
    }
}
