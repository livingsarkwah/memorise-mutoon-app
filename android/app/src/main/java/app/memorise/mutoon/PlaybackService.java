package app.memorise.mutoon;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Keeps the app running while a text plays with the screen off, and shows the
 * media controls (lock screen, notification, headset buttons).
 *
 * It makes no sound itself: the web player does. It also stays through the
 * silent pauses between segments, which is when Android would otherwise put the
 * app to sleep. Everything here runs on the main thread.
 */
public class PlaybackService extends Service {

    interface Listener {
        /** "play", "pause", "next" or "previous". */
        void onAction(String action);
    }

    private static final String CHANNEL = "playback";
    private static final String CLOSE = "close";
    private static final int NOTIFICATION_ID = 1000; // reminders use 1 and 100-106
    /** Paused this long: let the phone sleep and take the controls away. */
    private static final long PAUSED_LIMIT_MS = 10 * 60 * 1000;
    /** Renewed at every verse, so a page that hangs can't drain the battery. */
    private static final long WAKE_LIMIT_MS = 30 * 60 * 1000;

    private static Listener listener;
    private static PlaybackService running;
    private static boolean wanted;
    private static boolean playing;
    private static String title = "";
    private static String subtitle = "";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable stopAfterPause = PlaybackService::hide;
    private MediaSession session;
    private PowerManager.WakeLock wakeLock;

    /** Headphones pulled out or disconnected: don't go on through the speaker. */
    private final BroadcastReceiver unplugged = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            send("pause");
        }
    };

    static void setListener(Listener l) {
        listener = l;
    }

    static boolean isPlaying() {
        return wanted && playing;
    }

    /** Shows or updates the controls, starting the service the first time. */
    static void show(Context context, String newTitle, String newSubtitle, boolean nowPlaying) {
        title = newTitle;
        subtitle = newSubtitle;
        playing = nowPlaying;
        if (running != null) {
            wanted = true;
            running.refresh();
        } else if (nowPlaying) {
            context.startForegroundService(new Intent(context, PlaybackService.class));
            wanted = true;
        }
    }

    static void hide() {
        wanted = false;
        playing = false;
        // If it is still starting, onStartCommand sees that it is no longer wanted.
        if (running != null) running.stopSelf();
        running = null;
    }

    private static void send(String action) {
        if (listener != null) listener.onAction(action);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);

        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Memorise:playback");
        wakeLock.setReferenceCounted(false);

        session = new MediaSession(this, "Memorise");
        session.setCallback(
            new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    send("play");
                }

                @Override
                public void onPause() {
                    send("pause");
                }

                @Override
                public void onStop() {
                    send("pause");
                }

                @Override
                public void onSkipToNext() {
                    send("next");
                }

                @Override
                public void onSkipToPrevious() {
                    send("previous");
                }
            }
        );
        session.setActive(true);
        registerReceiver(unplugged, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Android requires this call after every startForegroundService, even to stop again.
        running = this;
        refresh();
        if (!wanted) {
            stopSelf();
        } else if (intent != null && CLOSE.equals(intent.getAction())) {
            send("pause");
            hide(); // the notification was swiped away
        } else if (intent != null && intent.getAction() != null) {
            send(intent.getAction()); // a button in the notification
        }
        return START_NOT_STICKY;
    }

    private void refresh() {
        session.setMetadata(
            new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle)
                .build()
        );
        session.setPlaybackState(
            new PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY |
                    PlaybackState.ACTION_PAUSE |
                    PlaybackState.ACTION_PLAY_PAUSE |
                    PlaybackState.ACTION_SKIP_TO_NEXT |
                    PlaybackState.ACTION_SKIP_TO_PREVIOUS
                )
                .setState(
                    playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                    PlaybackState.PLAYBACK_POSITION_UNKNOWN,
                    playing ? 1 : 0
                )
                .build()
        );

        // Stay in the foreground while paused too: once out of it, Android would
        // not let "play" on the lock screen start the service again.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification());
        }

        handler.removeCallbacks(stopAfterPause);
        if (playing) {
            wakeLock.acquire(WAKE_LIMIT_MS);
        } else {
            if (wakeLock.isHeld()) wakeLock.release();
            handler.postDelayed(stopAfterPause, PAUSED_LIMIT_MS);
        }
    }

    private Notification notification() {
        PendingIntent openApp = PendingIntent.getActivity(
            this,
            0,
            new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE
        );
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_memorise)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setContentIntent(openApp)
            .setDeleteIntent(button(CLOSE))
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(playing)
            .setShowWhen(false)
            .addAction(action(android.R.drawable.ic_media_previous, "Previous verse", "previous"))
            .addAction(
                playing
                    ? action(android.R.drawable.ic_media_pause, "Pause", "pause")
                    : action(android.R.drawable.ic_media_play, "Play", "play")
            )
            .addAction(action(android.R.drawable.ic_media_next, "Next verse", "next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
            .build();
    }

    private Notification.Action action(int icon, String label, String name) {
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label, button(name)).build();
    }

    private PendingIntent button(String name) {
        Intent intent = new Intent(this, PlaybackService.class).setAction(name);
        return PendingIntent.getService(this, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onDestroy() {
        if (running == this) {
            running = null;
            wanted = false;
        }
        handler.removeCallbacks(stopAfterPause);
        unregisterReceiver(unplugged);
        if (wakeLock.isHeld()) wakeLock.release();
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
