package app.memorise.mutoon;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Saves the sample zip where the learner chooses: a download link does nothing
 * inside an Android app. The web side of it is saveSampleZip() in src/actions.ts.
 */
@CapacitorPlugin(name = "SampleZip")
public class SampleZipPlugin extends Plugin {

    private static final String NAME = "memorise-sample.zip";

    @PluginMethod
    public void save(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, NAME);
        startActivityForResult(call, intent, "placeChosen");
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            call.resolve(); // they changed their mind
            return;
        }
        try (
            InputStream in = getContext().getAssets().open("public/" + NAME);
            OutputStream out = getContext().getContentResolver().openOutputStream(place)
        ) {
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("Couldn't save the file.", e);
        }
    }
}
