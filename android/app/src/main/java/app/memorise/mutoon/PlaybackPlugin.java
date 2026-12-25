package app.memorise.mutoon;

import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lets the player keep going with the screen off. The memorisation loop itself
 * stays in the web code (src/player/); this only keeps the app awake and shows
 * the controls. The web side of it is src/player/background.ts.
 */
@CapacitorPlugin(name = "Playback")
public class PlaybackPlugin extends Plugin {

    @Override
    public void load() {
        PlaybackService.setListener((action) -> notifyListeners("action", new JSObject().put("action", action)));
    }

    @PluginMethod
    public void show(PluginCall call) {
        String title = call.getString("title", "");
        String subtitle = call.getString("subtitle", "");
        boolean playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        getActivity().runOnUiThread(() -> {
            try {
                PlaybackService.show(getContext(), title, subtitle, playing);
                call.resolve();
            } catch (IllegalStateException e) {
                // Android refuses to start the service while the app is in the background.
                call.reject("Background playback is not available right now.", e);
            }
        });
    }

    @PluginMethod
    public void hide(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            PlaybackService.hide();
            call.resolve();
        });
    }

    /**
     * A WebView that is told it is hidden slows its page down and may freeze it.
     * While something plays, tell it that it is still visible. Android sends its
     * own "hidden" just after onStop, so this waits a moment to come last.
     */
    @Override
    protected void handleOnStop() {
        WebView webView = getBridge().getWebView();
        webView.postDelayed(
            () -> {
                if (PlaybackService.isPlaying()) webView.dispatchWindowVisibilityChanged(View.VISIBLE);
            },
            500
        );
    }

    @Override
    protected void handleOnDestroy() {
        PlaybackService.setListener(null);
        PlaybackService.hide();
    }
}
