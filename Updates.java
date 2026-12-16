package cn.tripbook.pocket;
import android.app.*;
import android.content.*;
import android.security.keystore.*;
import android.text.InputType;
import android.util.Base64;
import android.widget.*;
import android.view.WindowManager;
import java.io.*;
import java.net.*;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import org.json.JSONArray;
import java.util.concurrent.atomic.AtomicBoolean;

/** Credentials stay in the native layer. Only status text reaches the local WebView. */
final class Updates {
 static final String REPO="Adondon2026/tripbook-android";
 private static final String ALIAS="tripbook.update.v1";
 private final Main activity;
 private final SharedPreferences prefs;
 private final AtomicBoolean busy=new AtomicBoolean();
 private volatile String message;
 private final String version;
 Updates(Main m){
  activity=m;
  prefs=m.getSharedPreferences("updates",0);
  String v="";
  try{v=m.getPackageManager().getPackageInfo(m.getPackageName(),0).versionName;}catch(Exception ignored){}
  version=v;
  if(!newer(prefs.getString("latest","")))prefs.edit().remove("latest").apply();
 }
 boolean newer(String tag){
  if(!tag.matches("v[0-9]{1,6}\\.[0-9]{1,6}\\.[0-9]{1,8}")||version.isEmpty())return false;
  String[] a=tag.substring(1).split("\\."),b=version.split("\\.");
  for(int i=0;i<3;i++){int diff=Integer.parseInt(a[i])-Integer.parseInt(b[i]);if(diff!=0)return diff>0;}
  return false;
 }
 private SecretKey deviceKey() throws Exception {
  KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
  if(store.containsAlias(ALIAS))return (SecretKey)store.getKey(ALIAS,null);
  KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
  return gen.generateKey();
 }
 private String seal(String token) throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,deviceKey());
  return Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(token.getBytes("UTF-8")),Base64.NO_WRAP);
 }
 private String open(String value)throws Exception{
  String[] pair=value.split(":");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.DECRYPT_MODE,deviceKey(),new GCMParameterSpec(128,Base64.decode(pair[0],Base64.NO_WRAP)));
  return new String(cipher.doFinal(Base64.decode(pair[1],Base64.NO_WRAP)),"UTF-8");
 }
 String status(){
  JSONObject j=new JSONObject();
  String label=message;
  if(label==null)label=!prefs.contains("key")?"私有仓库需要一次只读授权，点击设置开启。":prefs.getString("status","已开启 · 使用时每 6 小时检查");
  try{j.put("message",label);j.put("latest",prefs.getString("latest",""));}catch(Exception ignored){}
  return j.toString();
 }
 void configure(){
  EditText field=new EditText(activity);
  field.setHint("github_pat_…");
  field.setSingleLine(true);
  field.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
  field.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
  field.setSaveEnabled(false);
  AlertDialog dialog=new AlertDialog.Builder(activity).setTitle("自动检查更新")
   .setMessage("为 GitHub 私有仓库创建细粒度令牌。仅选 tripbook-android，Contents 只读。令牌加密保存在这台手机，用于打开应用时检查版本，最多每 6 小时一次。")
   .setView(field).setNegativeButton("取消",null)
   .setNeutralButton(prefs.contains("key")?"关闭并清除":"创建令牌",(d,i)->{
    if(prefs.contains("key")){prefs.edit().clear().apply();message=null;activity.updateUI();}
    else activity.openPage("https://github.com/settings/personal-access-tokens/new?name=Tripbook%20Updates&contents=read");
   })
   .setPositiveButton("启用",null).create();
  dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  dialog.show();
  dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
   String token=field.getText().toString().trim();
   if(!token.matches("github_pat_[a-zA-Z0-9_]{20,250}")){field.setError("请使用细粒度只读令牌");return;}
   try{
    prefs.edit().clear().putString("key",seal(token)).apply();
    field.setText("");dialog.dismiss();check(true);
   }catch(Exception e){activity.notifyUser("无法安全保存授权，请检查手机密钥设置");}
  });
 }
 void check(boolean manual){
  String encrypted=prefs.getString("key","");
  if(encrypted.isEmpty()){if(manual)configure();return;}
  long now=System.currentTimeMillis(),elapsed=now-prefs.getLong("attempt",0);
  if(!manual&&elapsed>=0&&elapsed<6*3600_000L)return;
  if(!busy.compareAndSet(false,true))return;
  prefs.edit().putLong("attempt",now).apply();
  message="正在检查版本…";activity.updateUI();
  new Thread(()->{
   HttpsURLConnection c=null;
   String result="网络不可用，请稍后重试。";
   String latest=null;
   try{
    c=(HttpsURLConnection)new URL("https://api.github.com/repos/"+REPO+"/releases/latest").openConnection();
    c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setConnectTimeout(8000);c.setReadTimeout(8000);
    c.setRequestProperty("Authorization","Bearer "+open(encrypted));
    c.setRequestProperty("User-Agent","Tripbook-Android");
    int code=c.getResponseCode();
    if(code==200){
     ByteArrayOutputStream bytes=new ByteArrayOutputStream();
     try(InputStream input=c.getInputStream()){
      byte[] buf=new byte[4096];int n;
      while((n=input.read(buf))!=-1){if(bytes.size()+n>1024*1024)throw new IOException();bytes.write(buf,0,n);}
     }
     JSONObject release=new JSONObject(bytes.toString("UTF-8"));
     String tag=release.getString("tag_name");JSONArray assets=release.getJSONArray("assets");
     boolean apk=false;
     for(int i=0;i<assets.length();i++)if(assets.getJSONObject(i).getString("name").equals("tripbook-"+tag+".apk"))apk=true;
     if(!apk)result="发布包尚未就绪，请稍后重试。";
     else {latest=newer(tag)?tag:"";result=latest.isEmpty()?"已是最新版本 · 自动检查已开启":"发现新版本 "+tag;}
    }else if(code==401||code==403||code==404)result="请检查令牌有效期和仓库只读权限。";
   }catch(Exception ignored){}
   finally{if(c!=null)c.disconnect();busy.set(false);}
   if(!encrypted.equals(prefs.getString("key","")))return;
   SharedPreferences.Editor e=prefs.edit().putString("status",result);
   if(latest!=null)e.putString("latest",latest);
   e.apply();message=result;activity.updateUI();
   if(manual||latest!=null&&!latest.isEmpty())activity.notifyUser(result);
  }).start();
 }
}
