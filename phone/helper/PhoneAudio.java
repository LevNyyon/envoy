// The sound of a cellular call, run on the phone as the adb shell user. No app, no root.
//   adb shell -T CLASSPATH=/data/local/tmp/phoneaudio.jar app_process / PhoneAudio [check | voip <the app's uid>] [wait]
// voip: the call is an app's own (WhatsApp), not the SIM's. What the caller says comes the same way, in another mode. Our side goes to
// whatever microphone that app opens: WhatsApp changes from one kind to another when it hears nothing for three seconds.
// wait: started before anybody picked up. It loads, and opens the sound when the first byte comes in on stdin (that byte is not sound).
// stdout: what the caller says. stdin: what to say into the call. Both raw PCM16 mono 16 kHz.
// stderr: one line per event. Closing stdin ends it and puts the phone back.
//   ... PhoneAudio serve <port> <the app's public key, base64>
// The same for the Phone Line app, which has no adb pipe to talk through: it stays up and listens on this
// phone only. Every other app on the phone is kept out: we send 32 random bytes, and the answer must be one
// line, "ping <signature>" or "sound <signature>", signed with the app's key over "phoneline sound <verb> "
// and those bytes. Then for sound the same two streams. Nothing secret is ever handed to this program.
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
import java.io.Closeable;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

public class PhoneAudio {
    static final int RATE = 16000;
    static final int FRAME = RATE / 50 * 2; // 20 ms
    static final int MODE_CALL_REDIRECT = 5, MODE_COMMUNICATION_REDIRECT = 6; // the SIM's call, an app's call
    static final String PKG = "com.android.shell";

    public static void main(String[] args) throws Exception {
        AudioManager am = audioManager();
        boolean ok = interceptable(am);
        System.err.println("interceptable " + ok);
        if (args.length > 0 && args[0].equals("check")) System.exit(ok ? 0 : 2);
        // whatever ends us, the phone gets its own sound back
        Runtime.getRuntime().addShutdownHook(new Thread(() -> { if (busy) restore(am); }));
        if (args.length > 2 && args[0].equals("serve")) serve(am, Integer.parseInt(args[1]), args[2]);
        boolean voip = args.length > 0 && args[0].equals("voip");
        if (!ok && !voip) System.exit(2);
        InputStream in = new FileInputStream(FileDescriptor.in);
        if (args.length > 0 && args[args.length - 1].equals("wait")) {
            System.err.println("loaded");
            if (in.read() < 0) System.exit(0); // nobody picked up
        }
        sound(am, voip ? Integer.parseInt(args[1]) : 0, in, new FileOutputStream(FileDescriptor.out), () -> System.exit(0));
        System.exit(0);
    }

    static volatile boolean busy;
    static boolean oldMute;

    static boolean interceptable(AudioManager am) throws Exception {
        return (Boolean) AudioManager.class.getMethod("isPstnCallAudioInterceptable").invoke(am);
    }

    static void restore(AudioManager am) {
        busy = false;
        am.setMicrophoneMute(oldMute);
        am.setMode(AudioManager.MODE_NORMAL);
        System.err.println("restored");
    }

    // One call's sound: what the caller says goes to out, what arrives on in is said into the call.
    // It ends when in ends. gone is run when out can no longer be written. app: 0 for the SIM's call, or the uid of the app whose own call it is.
    static void sound(AudioManager am, int app, InputStream in, OutputStream out, Closeable gone) throws Exception {
        AudioRecord ear = null;
        AudioTrack mouth = null;
        oldMute = am.isMicrophoneMute();
        busy = true;
        try {
            am.setMode(app > 0 ? MODE_COMMUNICATION_REDIRECT : MODE_CALL_REDIRECT);
            if (app == 0) am.setMicrophoneMute(true); // an app's call hears our stream in place of the microphone, and a mute would silence that too
            ear = (AudioRecord) redirect(am, "getCallDownlinkExtractionAudioRecord", AudioFormat.CHANNEL_IN_MONO);
            mouth = app > 0 ? asMicrophoneOf(am, app) : (AudioTrack) redirect(am, "getCallUplinkInjectionAudioTrack", AudioFormat.CHANNEL_OUT_MONO);
            ear.startRecording();
            mouth.play();
            System.err.println("ready");

            final AudioRecord from = ear;
            Thread hear = new Thread(() -> {
                byte[] buf = new byte[FRAME];
                try {
                    int n;
                    while ((n = from.read(buf, 0, buf.length)) >= 0) { out.write(buf, 0, n); out.flush(); }
                    System.err.println("record stopped " + n);
                } catch (IOException | RuntimeException e) {
                    System.err.println("out closed");
                }
                try { gone.close(); } catch (IOException e) { /* already gone */ }
            });
            hear.setDaemon(true);
            hear.start();

            byte[] buf = new byte[FRAME];
            int n;
            while ((n = in.read(buf)) >= 0) {
                if (app > 0) hush(buf, n);
                mouth.write(buf, 0, n);
            }
        } catch (IOException e) {
            // the other side closed: the call is over
        } finally {
            if (ear != null) ear.release();
            if (mouth != null) mouth.release();
            restore(am);
        }
    }

    static void serve(AudioManager am, int port, String appKey) throws Exception {
        PublicKey app = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(appKey)));
        // 127.0.0.1 by number: Android's "loopback address" is ::1
        ServerSocket server = new ServerSocket(port, 4, InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }));
        System.err.println("serving " + port);
        for (;;) {
            try (Socket s = server.accept()) {
                s.setTcpNoDelay(true);
                s.setSoTimeout(3000); // for the first line only
                InputStream in = s.getInputStream();
                OutputStream out = s.getOutputStream();
                byte[] once = new byte[32];
                new SecureRandom().nextBytes(once);
                out.write(once);
                StringBuilder line = new StringBuilder();
                for (int c; (c = in.read()) >= 0 && c != '\n' && line.length() < 600;) line.append((char) c);
                String[] said = line.toString().split(" ");
                if (said.length != 2) continue;
                Signature check = Signature.getInstance("SHA256withRSA");
                check.initVerify(app);
                check.update(("phoneline sound " + said[0] + " ").getBytes());
                check.update(once);
                if (!check.verify(Base64.getDecoder().decode(said[1]))) continue;
                s.setSoTimeout(0);
                if (said[0].equals("ping")) out.write(("ok " + interceptable(am) + " v2\n").getBytes()); // v2: knows "state"
                else if (said[0].equals("state")) out.write((callState() + "\n").getBytes());
                else if (said[0].equals("sound")) sound(am, 0, in, out, s);
            } catch (Exception e) {
                System.err.println("connection: " + e);
            }
        }
    }

    // What the phone is doing with calls: idle, ringing, dialing, or active (the call is picked up). Only the phone's
    // own debugging identity may read that, so the app asks here. The same reading as phone.mjs on a computer.
    static String callState() throws Exception {
        java.lang.Process p = new ProcessBuilder("dumpsys", "telephony.registry").redirectErrorStream(true).start();
        java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        for (int n; (n = p.getInputStream().read(buf)) > 0;) all.write(buf, 0, n);
        String dump = all.toString();
        if (java.util.regex.Pattern.compile("mCallState=1\\b").matcher(dump).find()) return "ringing";
        if (java.util.regex.Pattern.compile("Foreground call state: 1\\b").matcher(dump).find()) return "active";
        if (java.util.regex.Pattern.compile("mCallState=2\\b").matcher(dump).find()) return "dialing";
        return "idle";
    }

    // A real microphone is never perfectly silent, and an app takes one that is for broken: a noise floor nobody can hear.
    static int seed = 1;
    static void hush(byte[] pcm, int n) {
        for (int i = 0; i + 1 < n; i += 2) {
            if (pcm[i] != 0 || pcm[i + 1] != 0) continue;
            seed = seed * 1103515245 + 12345;
            int v = ((seed >>> 16) % 9) - 4;
            pcm[i] = (byte) v;
            pcm[i + 1] = (byte) (v >> 8);
        }
    }

    // A track that one app hears as its microphone: an audio policy (hidden, open to the shell user) with one rule, that app's uid.
    static AudioTrack asMicrophoneOf(AudioManager am, int uid) throws Exception {
        String at = "android.media.audiopolicy.";
        Class<?> ruleType = Class.forName(at + "AudioMixingRule"), mixType = Class.forName(at + "AudioMix"), policyType = Class.forName(at + "AudioPolicy");
        Class<?> ruleMaker = Class.forName(at + "AudioMixingRule$Builder"), mixMaker = Class.forName(at + "AudioMix$Builder"), policyMaker = Class.forName(at + "AudioPolicy$Builder");
        Object rule = ruleMaker.getConstructor().newInstance();
        ruleMaker.getMethod("setTargetMixRole", int.class).invoke(rule, ruleType.getField("MIX_ROLE_INJECTOR").getInt(null));
        ruleMaker.getMethod("addMixRule", int.class, Object.class).invoke(rule, ruleType.getField("RULE_MATCH_UID").getInt(null), uid);
        Object mix = mixMaker.getConstructor(ruleType).newInstance(ruleMaker.getMethod("build").invoke(rule));
        mixMaker.getMethod("setFormat", AudioFormat.class).invoke(mix, new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build());
        mixMaker.getMethod("setRouteFlags", int.class).invoke(mix, mixType.getField("ROUTE_FLAG_LOOP_BACK").getInt(null));
        mix = mixMaker.getMethod("build").invoke(mix);
        Object policy = policyMaker.getConstructor(Context.class).newInstance(new Object[]{ null });
        policyMaker.getMethod("addMix", mixType).invoke(policy, mix);
        policy = policyMaker.getMethod("build").invoke(policy);
        int no = (Integer) AudioManager.class.getMethod("registerAudioPolicy", policyType).invoke(am, policy);
        if (no != 0) throw new IllegalStateException("the phone refused the microphone rule: " + no);
        return (AudioTrack) policyType.getMethod("createAudioTrackSource", mixType).invoke(policy, mix);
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
