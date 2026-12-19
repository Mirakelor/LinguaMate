package app.linguamate.mobile;

import android.app.*;
import android.app.job.*;
import android.content.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public final class CheckInJob extends JobService {
    private static final String CHANNEL="companionship";
    private volatile boolean stopped;

    static void schedule(Context context) {
        NotificationManager notifications=context.getSystemService(NotificationManager.class);
        if (!notifications.areNotificationsEnabled()) return;
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL,"Momo check-ins",NotificationManager.IMPORTANCE_DEFAULT));
        context.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(42,new ComponentName(context,CheckInJob.class))
            .setPeriodic(15*60*1000L).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(JobParameters params) {
        stopped=false;
        MateApp app=(MateApp)getApplication();
        if (app.visible || !getSystemService(NotificationManager.class).areNotificationsEnabled()) return false;
        new Thread(()->{
            try {
                String origin=app.start(false);
                if(stopped||app.visible)return;
                HttpURLConnection conn=(HttpURLConnection)new URL(origin+"/api/tick").openConnection();
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(45000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type","application/json");
                conn.setRequestProperty("Authorization","Bearer "+app.token);
                try(OutputStream out=conn.getOutputStream()){out.write("{}".getBytes(StandardCharsets.UTF_8));}
                String line;
                try(BufferedReader in=new BufferedReader(new InputStreamReader(conn.getInputStream(),StandardCharsets.UTF_8))){
                    line=in.readLine();
                }finally{conn.disconnect();}
                JSONObject invite=new JSONObject(line).optJSONObject("invite");
                if(invite==null||app.visible||stopped)return;
                Intent intent=new Intent(this,MainActivity.class);
                PendingIntent tap=PendingIntent.getActivity(this,0,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
                Notification note=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.icon).setContentTitle("Momo wants to chat")
                    .setContentText("Open LinguaMate when you have a moment.").setAutoCancel(true).setContentIntent(tap)
                    .setVisibility(Notification.VISIBILITY_PRIVATE).build();
                if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) return;
                if (getSystemService(NotificationManager.class).areNotificationsEnabled())
                    getSystemService(NotificationManager.class).notify(42,note);
            } catch(Exception e) {android.util.Log.w("LinguaMate","Background check-in unavailable");}
            finally {if(!stopped)jobFinished(params,false);}
        }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params){stopped=true;return false;}
}
