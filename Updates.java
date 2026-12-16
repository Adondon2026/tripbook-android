package cn.tripbook.pocket;
import android.app.AlertDialog;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.Settings;
import java.io.*;
import java.net.*;
import java.security.*;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Public GitHub Release client. Never sends a token, device ID, or ledger data. */
final class Updates {
 static final String REPO="Adondon2026/tripbook-android";
 static final String SITE="https://github.com/"+REPO+"/releases/";
 static final String APK="application/vnd.android.package-archive";
 static final String CACHE_NAME="tripbook-update.apk";
 private static final Pattern SUM=Pattern.compile("([0-9a-f]{64})\\s+tripbook-(v[0-9]{1,6}\\.[0-9]{1,6}\\.[0-9]{1,8})\\.apk");
 private static final long SIX_HOURS=21600000L;
 private final Main activity;
 private final SharedPreferences prefs;
 private final AtomicBoolean busy=new AtomicBoolean();
 private final File cached;
 private final PackageInfo self;
 private volatile String message;
 private boolean waitingForPermission;

 Updates(Main m){
  activity=m;
  // Remove any encrypted credential left behind by the pre-public client.
  SharedPreferences old=m.getSharedPreferences("updates",0);
  if(!old.getAll().isEmpty())old.edit().clear().apply();
  prefs=m.getSharedPreferences("public_release",0);
  cached=new File(m.getCacheDir(),CACHE_NAME);
  try{self=m.getPackageManager().getPackageInfo(m.getPackageName(),PackageManager.GET_SIGNATURES);}
  catch(PackageManager.NameNotFoundException e){throw new IllegalStateException(e);}
  if(!self.versionName.equals(prefs.getString("current",""))){
   cached.delete();
   prefs.edit().remove("ready").remove("checked").remove("lastAttempt").remove("status")
    .putString("current",self.versionName).apply();
  }
 }
 static boolean newer(String tag,String installed){
  String[] a=tag.substring(1).split("\\."),b=installed.split("\\.");
  if(a.length!=3||b.length!=3)return false;
  for(int i=0;i<3;i++){int diff=Integer.parseInt(a[i])-Integer.parseInt(b[i]);if(diff!=0)return diff>0;}
  return false;
 }
 static String[] parseManifest(String text)throws IOException{
  Matcher m=SUM.matcher(text.trim());
  if(!m.matches())throw new IOException("Invalid release manifest");
  return new String[]{m.group(1),m.group(2)};
 }
 private boolean enabled(){return prefs.getBoolean("auto",true);}
 private String available(){return cached.isFile()?prefs.getString("ready",""):"";}
 String status(){
  JSONObject obj=new JSONObject();
  try{
   obj.put("auto",enabled()).put("latest",available()).put("busy",busy.get())
    .put("message",message==null?prefs.getString("status","尚未检查"):message);
  }catch(Exception ignored){}
  return obj.toString();
 }
 void configure(){
  boolean next=!enabled();
  prefs.edit().putBoolean("auto",next).apply();
  activity.updateUI();
  if(next)check(true);
 }
 private static void fetch(String path,OutputStream out,int limit)throws IOException{
  URL url=new URL(SITE+path);
  for(int i=0;i<6;i++){
   String host=url.getHost();
   if(!url.getProtocol().equals("https")||!(host.equals("github.com")||host.endsWith(".githubusercontent.com")))throw new IOException("Unexpected host");
   HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
   c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setConnectTimeout(10000);c.setReadTimeout(15000);
   c.setRequestProperty("User-Agent","Tripbook-Android");
   try{
    int status=c.getResponseCode();
    if(status>=300&&status<400){
     String location=c.getHeaderField("Location");
     if(location==null)throw new IOException();
     url=new URL(url,location);continue;
    }
    if(status!=200)throw new IOException("Release unavailable");
    try(InputStream stream=c.getInputStream()){
     byte[] buffer=new byte[8192];int n,count=0;
     while((n=stream.read(buffer))!=-1){
      count+=n;if(count>limit)throw new IOException("Oversize");
      out.write(buffer,0,n);
     }
    }
    return;
   }finally{c.disconnect();}
  }
  throw new IOException("Too many redirects");
 }
 private void verify(File f,String hash,String tag)throws Exception{
  MessageDigest digest=MessageDigest.getInstance("SHA-256");
  try(InputStream in=new FileInputStream(f)){
   byte[] b=new byte[8192];int n;
   while((n=in.read(b))!=-1)digest.update(b,0,n);
  }
  StringBuilder actual=new StringBuilder();
  for(byte b:digest.digest())actual.append(Integer.toHexString((b&255)+256).substring(1));
  if(!actual.toString().equals(hash))throw new SecurityException();
  PackageInfo next=activity.getPackageManager().getPackageArchiveInfo(f.getPath(),PackageManager.GET_SIGNATURES);
  if(next==null||!self.packageName.equals(next.packageName)||!tag.equals("v"+next.versionName)
    ||next.versionCode<=self.versionCode||self.signatures==null||self.signatures.length==0
    ||!Arrays.equals(self.signatures,next.signatures))throw new SecurityException();
 }
 void resume(){
  if(waitingForPermission){
   waitingForPermission=false;
   if(activity.getPackageManager().canRequestPackageInstalls())install();
   else activity.notifyUser("没有安装权限，仍可正常记账");
  }else check(false);
 }
 void check(boolean manual){
  long now=System.currentTimeMillis();
  long since=now-prefs.getLong("checked",0),retry=now-prefs.getLong("lastAttempt",0);
  if(!manual&&(!enabled()||(since>=0&&since<SIX_HOURS)||(retry>=0&&retry<900000L)))return;
  if(!busy.compareAndSet(false,true))return;
  prefs.edit().putLong("lastAttempt",now).apply();
  message="正在检查更新…";activity.updateUI();
  new Thread(()->{
   File part=new File(activity.getCacheDir(),"new-version.apk");
   String result;
   try{
    ByteArrayOutputStream buf=new ByteArrayOutputStream();
    fetch("latest/download/SHA256SUMS",buf,4096);
    String[] data=parseManifest(buf.toString("UTF-8"));
    String hash=data[0],tag=data[1];
    if(newer(tag,self.versionName)){
     message="正在下载 "+tag+"…";activity.updateUI();
     if(!tag.equals(available())||!hash.equals(prefs.getString("hash",""))){
      try(OutputStream out=new FileOutputStream(part)){
       fetch("download/"+tag+"/tripbook-"+tag+".apk",out,16*1024*1024);
      }
      verify(part,hash,tag);
      if(!part.renameTo(cached))throw new IOException();
      prefs.edit().putString("ready",tag).putString("hash",hash).apply();
     }
     result=tag+" 已下载并验证";
    }else{
     prefs.edit().remove("ready").apply();cached.delete();
     result="已是最新版本";
    }
    prefs.edit().putLong("checked",System.currentTimeMillis()).apply();
   }catch(SecurityException e){result="安装包校验失败，已阻止安装";}
   catch(Exception e){result="暂时无法获取更新，稍后会重试";}
   finally{part.delete();}
   prefs.edit().putString("status",result).apply();
   message=null;busy.set(false);activity.updateUI();
   if(manual)activity.notifyUser(result);
  }).start();
 }
 void install(){
  if(busy.get())return;
  if(available().isEmpty()){check(true);return;}
  if(!activity.getPackageManager().canRequestPackageInstalls()){
   new AlertDialog.Builder(activity).setTitle("允许安装差旅记账本更新")
    .setMessage("在安卓设置中允许此来源安装应用，返回后由系统请你确认更新。")
    .setNegativeButton("稍后",null).setPositiveButton("去设置",(d,i)->{
     try{
      waitingForPermission=true;
      activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+self.packageName)));
     }catch(Exception e){waitingForPermission=false;activity.openPage(SITE+"latest");}
    }).show();
   return;
  }
  try{verify(cached,prefs.getString("hash",""),available());}
  catch(Exception e){
   prefs.edit().remove("ready").remove("checked").remove("lastAttempt").putString("status","请重新检查更新").apply();
   cached.delete();activity.updateUI();activity.notifyUser("安装包校验失败，请重新下载");return;
  }
  Uri uri=Uri.parse("content://"+Shares.AUTH+"/"+CACHE_NAME);
  Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,APK).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
  try{activity.startActivity(intent);}
  catch(ActivityNotFoundException|SecurityException e){activity.openPage(SITE+"latest");}
 }
}
