// The sound of a cellular call, run on the phone as the adb shell user. No app, no root.
//   adb shell -T CLASSPATH=/data/local/tmp/phoneaudio.jar app_process / PhoneAudio [check]
// stdout: what the caller says. stdin: what to say into the call. Both raw PCM16 mono 16 kHz.
// stderr: one line per event. Closing stdin ends it and puts the phone back.
// The context set-up follows what scrcpy's server does (github.com/Genymobile/scrcpy, Apache 2.0).

import android.app.Application;
import android.content.AttributionSource;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.pm.ApplicationInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.os.Looper;
import android.os.Process;

import java.io.FileInputStream;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

public class PhoneAudio {
    static final int RATE = 16000;
    static final int FRAME = RATE / 50 * 2; // 20 ms
    static final int MODE_CALL_REDIRECT = 5;
    static final String PKG = "com.android.shell";

    public static void main(String[] args) throws Exception {
        AudioManager am = audioManager();
        boolean ok = (Boolean) AudioManager.class.getMethod("isPstnCallAudioInterceptable").invoke(am);
        System.err.println("interceptable " + ok);
        if (args.length > 0 && args[0].equals("check")) System.exit(ok ? 0 : 2);
        if (!ok) System.exit(2);

        int oldMode = am.getMode();
        boolean oldMute = am.isMicrophoneMute();
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            am.setMicrophoneMute(oldMute);
            am.setMode(AudioManager.MODE_NORMAL);
            System.err.println("restored (mode was " + oldMode + ")");
        }));
        am.setMode(MODE_CALL_REDIRECT);
        am.setMicrophoneMute(true);

        AudioRecord ear = (AudioRecord) redirect(am, "getCallDownlinkExtractionAudioRecord", AudioFormat.CHANNEL_IN_MONO);
        AudioTrack mouth = (AudioTrack) redirect(am, "getCallUplinkInjectionAudioTrack", AudioFormat.CHANNEL_OUT_MONO);
        ear.startRecording();
        mouth.play();
        System.err.println("ready");

        Thread hear = new Thread(() -> {
            byte[] buf = new byte[FRAME];
            try (FileOutputStream out = new FileOutputStream(FileDescriptor.out)) {
                int n;
                while ((n = ear.read(buf, 0, buf.length)) >= 0) out.write(buf, 0, n);
                System.err.println("record stopped " + n);
            } catch (IOException e) {
                System.err.println("out closed");
            }
            System.exit(0);
        });
        hear.setDaemon(true);
        hear.start();

        byte[] buf = new byte[FRAME];
        FileInputStream in = new FileInputStream(FileDescriptor.in);
        int n;
        while ((n = in.read(buf)) >= 0) mouth.write(buf, 0, n);
        System.exit(0);
    }

    static Object redirect(AudioManager am, String method, int channel) throws Exception {
        AudioFormat format = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(RATE)
                .setChannelMask(channel)
                .build();
        return AudioManager.class.getMethod(method, AudioFormat.class).invoke(am, format);
    }

    // app_process has no app around it: make just enough of one, named as the shell package.
    static AudioManager audioManager() throws Exception {
        Looper.prepareMainLooper();
        Class<?> at = Class.forName("android.app.ActivityThread");
        Constructor<?> make = at.getDeclaredConstructor();
        make.setAccessible(true);
        Object thread = make.newInstance();
        set(at, null, "sCurrentActivityThread", thread);
        // Samsung asks for the screen's configuration while making the system context.
        Class<?> controller = Class.forName("android.app.ConfigurationController");
        Constructor<?> makeController = controller.getDeclaredConstructor(Class.forName("android.app.ActivityThreadInternal"));
        makeController.setAccessible(true);
        set(at, thread, "mConfigurationController", makeController.newInstance(thread));
        Method system = at.getDeclaredMethod("getSystemContext");
        system.setAccessible(true);
        Context context = new ContextWrapper((Context) system.invoke(thread)) {
            @Override public String getPackageName() { return PKG; }
            @Override public String getOpPackageName() { return PKG; }
            @Override public Context getApplicationContext() { return this; }
            @Override public AttributionSource getAttributionSource() {
                return new AttributionSource.Builder(Process.SHELL_UID).setPackageName(PKG).build();
            }
        };

        ApplicationInfo info = new ApplicationInfo();
        info.packageName = PKG;
        Class<?> bind = Class.forName("android.app.ActivityThread$AppBindData");
        Constructor<?> makeBind = bind.getDeclaredConstructor();
        makeBind.setAccessible(true);
        Object data = makeBind.newInstance();
        set(bind, data, "appInfo", info);
        set(at, thread, "mBoundApplication", data);
        Application app = new Application();
        Method attach = ContextWrapper.class.getDeclaredMethod("attachBaseContext", Context.class);
        attach.setAccessible(true);
        attach.invoke(app, context);
        set(at, thread, "mInitialApplication", app);

        Constructor<AudioManager> audio = AudioManager.class.getDeclaredConstructor(Context.class);
        audio.setAccessible(true);
        return audio.newInstance(context);
    }

    static void set(Class<?> type, Object on, String field, Object value) throws Exception {
        Field f = type.getDeclaredField(field);
        f.setAccessible(true);
        f.set(on, value);
    }
}
