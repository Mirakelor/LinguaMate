package app.linguamate.mobile;

import android.app.Application;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.TimeZone;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

public final class MateApp extends Application {
    private static final String ALIAS = "LinguaMate.credentials";
    final String token = UUID.randomUUID().toString() + UUID.randomUUID();
    volatile boolean visible;
    private String origin;
    private boolean reload;

    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }

    boolean hasKeys() { return getSharedPreferences("local", Context.MODE_PRIVATE).contains("data"); }

    synchronized void save(String value) throws Exception {
        var edit = getSharedPreferences("local", Context.MODE_PRIVATE).edit().clear();
        if (!value.equals("null")) {
            JSONObject input = new JSONObject(value);
            if (input.getString("moss").isEmpty() || !input.getString("region").matches("[a-zA-Z0-9-]+"))
                throw new IllegalArgumentException("Invalid settings");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            edit.putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP));
            edit.putString("data", Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP));
        }
        if (!edit.commit()) throw new IOException("Unable to store credentials");
        reload = true;
    }

    private JSONObject credentials() throws Exception {
        if (!hasKeys()) return new JSONObject();
        var settings = getSharedPreferences("local", Context.MODE_PRIVATE);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(settings.getString("iv", ""), Base64.NO_WRAP)));
        byte[] data = c.doFinal(Base64.decode(settings.getString("data", ""), Base64.NO_WRAP));
        return new JSONObject(new String(data, StandardCharsets.UTF_8));
    }

    private void copy(String path) throws IOException {
        String[] children = getAssets().list(path);
        File target = new File(getFilesDir(), path);
        if (children != null && children.length > 0) {
            if (!target.isDirectory() && !target.mkdirs()) throw new IOException("Cannot prepare UI");
            for (String child : children) copy(path + "/" + child);
        } else {
            try (InputStream in = getAssets().open(path); OutputStream out = new FileOutputStream(target)) {
                byte[] buffer = new byte[32768];
                int n;
                while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            }
        }
    }

    synchronized String start(boolean workspace) throws Exception {
        if (origin != null && (!workspace || !reload)) return origin;
        if (!Python.isStarted()) Python.start(new AndroidPlatform(this));
        var service = Python.getInstance().getModule("mobile");
        if (origin != null) {
            service.callAttr("stop");
            origin = null;
        }
        copy("dist");
        JSONObject keys = credentials();
        origin = service.callAttr("start", getFilesDir().getAbsolutePath(), new File(getFilesDir(),"dist").getAbsolutePath(),
            token, keys.optString("moss"), keys.optString("azure"), keys.optString("region","eastasia"),
            TimeZone.getDefault().getID()).toString();
        reload = false;
        return origin;
    }
}
