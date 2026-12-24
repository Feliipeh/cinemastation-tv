package com.cinemastation.tv;

import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name = "CsPlayer")
public class PlayerPlugin extends Plugin {
    @PluginMethod
    public void play(PluginCall call) {
        Intent i = new Intent(getContext(), PlayerActivity.class);
        i.putExtra("data", call.getData().toString());
        startActivityForResult(call, i, "done");
    }

    @ActivityCallback
    private void done(PluginCall call, ActivityResult r) {
        if (call == null) return;
        Intent d = r.getData();
        JSObject o = new JSObject();
        o.put("t", d == null ? 0 : d.getLongExtra("t", 0) / 1000.0);
        o.put("d", d == null ? 0 : d.getLongExtra("d", 0) / 1000.0);
        o.put("failed", d != null && d.getBooleanExtra("failed", false));
        call.resolve(o);
    }
}
