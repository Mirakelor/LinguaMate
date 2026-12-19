package app.linguamate.mobile;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.TextView;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;
import java.util.Locale;

public final class MainActivity extends Activity {
    private MateApp app;
    private WebView web;
    private String origin;
    private PermissionRequest media;
    private ValueCallback<Uri[]> picker;
    private byte[] pending;
    private TextToSpeech reader;
    private boolean ready;
    private Runnable pendingSpeech;
    private static final int MEDIA=10, OPEN=11, SAVE=12, NOTIFY=13;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        app=(MateApp)getApplication();
        message("Waking up Momo…");
        new Thread(()->{
            try {
                origin=app.start(true);
                runOnUiThread(this::openApp);
            } catch(Exception e) {
                android.util.Log.e("LinguaMate","Service failed: "+e.getClass().getSimpleName());
                runOnUiThread(()->message("Could not start LinguaMate. Tap to retry."));
            }
        }).start();
    }

    private void message(String text){
        TextView view=new TextView(this);
        view.setText(text);
        view.setTextSize(19);
        view.setGravity(Gravity.CENTER);
        if(text.contains("retry"))view.setOnClickListener(v->recreate());
        setContentView(view);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openApp(){
        if(isFinishing()||isDestroyed())return;
        web=new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req){
                return !req.getUrl().toString().startsWith(origin+"/");
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error){
                if(req.isForMainFrame())message("Could not connect. Tap to retry.");
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request){
                if(!origin.equals(request.getOrigin().getScheme()+"://"+request.getOrigin().getAuthority()) || media!=null){request.deny();return;}
                ArrayList<String> needed=new ArrayList<>();
                for(String resource:request.getResources()){
                    String permission;
                    if(resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE))permission=Manifest.permission.RECORD_AUDIO;
                    else if(resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE))permission=Manifest.permission.CAMERA;
                    else {request.deny();return;}
                    if(checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED)needed.add(permission);
                }
                if(needed.isEmpty())request.grant(request.getResources());
                else {media=request;requestPermissions(needed.toArray(new String[0]),MEDIA);}
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){if(media==request)media=null;}
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=callback;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),OPEN);
                return true;
            }
        });
        web.addJavascriptInterface(new Device(),"LMNative");
        if(Build.VERSION.SDK_INT>=30){
            web.setOnApplyWindowInsetsListener((view,insets)->{
                Insets edges=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                view.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
        CookieManager cookies=CookieManager.getInstance();
        cookies.setAcceptThirdPartyCookies(web,false);
        cookies.setCookie(origin+"/","lm_session="+app.token+"; HttpOnly; SameSite=Strict; Path=/",success->{
            if(success && web!=null)web.loadUrl(origin+"/");
            else message("Local access unavailable. Tap to retry.");
        });
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        boolean ok=grants.length>0;
        for(int grant:grants)ok&=grant==PackageManager.PERMISSION_GRANTED;
        if(code==MEDIA && media!=null){
            if(ok)media.grant(media.getResources());else media.deny();
            media=null;
        }
        if(code==NOTIFY && ok)CheckInJob.schedule(this);
    }

    private void signal(String name,boolean ok){
        if(web!=null)web.evaluateJavascript("window.dispatchEvent(new CustomEvent('"+name+"',{detail:"+ok+"}))",null);
    }

    private final class Device {
        @JavascriptInterface public void speak(String text,String lang,float speed){
            runOnUiThread(()->{
                if(!app.visible || web==null)return;
                pendingSpeech=()->{
                    if(reader.setLanguage(Locale.forLanguageTag(lang)) < 0 ||
                       reader.setSpeechRate(speed)==TextToSpeech.ERROR ||
                       reader.speak(text,TextToSpeech.QUEUE_FLUSH,null,"practice")==TextToSpeech.ERROR)
                        Toast.makeText(MainActivity.this,"Check the voice for this language in Android settings.",Toast.LENGTH_LONG).show();
                };
                if(ready){pendingSpeech.run();pendingSpeech=null;}
                else if(reader==null){
                    reader=new TextToSpeech(MainActivity.this,status->runOnUiThread(()->{
                        if(reader==null)return;
                        ready=status==TextToSpeech.SUCCESS;
                        if(ready){
                            if(pendingSpeech!=null)pendingSpeech.run();
                        }else{
                            reader.shutdown();
                            reader=null;
                            Toast.makeText(MainActivity.this,"Android text-to-speech is unavailable.",Toast.LENGTH_LONG).show();
                        }
                        pendingSpeech=null;
                    }));
                }
            });
        }
        @JavascriptInterface public boolean hasKeys(){return app.hasKeys();}
        @JavascriptInterface public boolean saveKeys(String value){
            try {app.save(value);return true;} catch(Exception e){return false;}
        }
        @JavascriptInterface public void quit(){runOnUiThread(()->finishAndRemoveTask());}
        @JavascriptInterface public void notifications(){
            runOnUiThread(()->{
                if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY);
                else CheckInJob.schedule(MainActivity.this);
            });
        }
        @JavascriptInterface public void article(String link){
            if(link.startsWith("https://news.google.com/"))runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(link)));}catch(ActivityNotFoundException ignored){}
            });
        }
        @JavascriptInterface public void saveFile(String name,String data){
            if(!name.equals("LinguaMate.lmbackup")&&!name.equals("LinguaMate.json"))return;
            byte[] bytes=Base64.decode(data,Base64.NO_WRAP);
            runOnUiThread(()->{
                pending=bytes;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/octet-stream")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,name),SAVE);
            });
        }
    }

    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=(result==RESULT_OK && data!=null)?data.getData():null;
        if(code==OPEN && picker!=null){picker.onReceiveValue(uri==null?null:new Uri[]{uri});picker=null;}
        if(code==SAVE){
            byte[] bytes=pending;
            pending=null;
            if(uri==null||bytes==null){signal("lm-save",false);return;}
            new Thread(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException("Cannot open document");
                    out.write(bytes);
                }catch(IOException e){runOnUiThread(()->signal("lm-save",false));return;}
                runOnUiThread(()->signal("lm-save",true));
            }).start();
        }
    }

    @Override protected void onResume(){super.onResume();app.visible=true;getSystemService(NotificationManager.class).cancel(42);}
    @Override protected void onStop(){
        app.visible=false;
        pendingSpeech=null;
        if(ready)reader.stop();
        signal("lm-pause",true);
        super.onStop();
    }
    @Override protected void onDestroy(){
        if(reader!=null){reader.shutdown();reader=null;}
        if(web!=null){web.removeJavascriptInterface("LMNative");web.destroy();web=null;}
        super.onDestroy();
    }
}
