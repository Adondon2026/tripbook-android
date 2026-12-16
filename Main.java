package cn.tripbook.pocket;
import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public final class Main extends Activity {
 private WebView web;
 private ValueCallback<Uri[]> files;
 private volatile String exporting;
 private static final String HOME="https://book.invalid/index.html";
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  FrameLayout root=new FrameLayout(this);
  root.setBackgroundColor(Color.rgb(247,246,252));
  web=new WebView(this);
  root.addView(web);
  setContentView(root);
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  if(Build.VERSION.SDK_INT>=30) {
   getWindow().setDecorFitsSystemWindows(false);
   root.setOnApplyWindowInsetsListener((v,in)->{
    android.graphics.Insets i=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
    v.setPadding(i.left,i.top,i.right,i.bottom);
    return WindowInsets.CONSUMED;
   });
  }
  WebSettings settings=web.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  settings.setBlockNetworkLoads(true);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if(HOME.equals(r.getUrl().toString()))try{
     return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
    }catch(IOException ignored){}
    return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
   }
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onJsConfirm(WebView view,String url,String message,JsResult result){
    new AlertDialog.Builder(Main.this).setTitle("差旅记账本").setMessage(message)
     .setNegativeButton("取消",(d,w)->result.cancel()).setPositiveButton("确定",(d,w)->result.confirm())
     .setOnCancelListener(d->result.cancel()).show();
    return true;
   }
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(files!=null)files.onReceiveValue(null);
    files=callback;
    Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
    try{startActivityForResult(pick,1);}catch(ActivityNotFoundException e){callback.onReceiveValue(null);files=null;}
    return true;
   }
  });
  web.addJavascriptInterface(new Store(),"Pocket");
  web.loadUrl(HOME);
 }
 private final class Store {
  @JavascriptInterface public void releases(){
   runOnUiThread(()->{
    Uri page=Uri.parse("https://github.com/Adondon2026/tripbook-android/releases/latest");
    try{startActivity(new Intent(Intent.ACTION_VIEW,page));}
    catch(ActivityNotFoundException e){notifyUser("请在浏览器打开 GitHub 发布页");}
   });
  }
  @JavascriptInterface public String read(){return getSharedPreferences("book",0).getString("data","");}
  @JavascriptInterface public boolean save(String data){
   if(data.length()>18000000)return false;
   return getSharedPreferences("book",0).edit().putString("data",data).commit();
  }
  @JavascriptInterface public void exportBook(String data){
   runOnUiThread(()->{
    if(exporting!=null)return;
    exporting=data;
    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
     .putExtra(Intent.EXTRA_TITLE,"Tripbook-"+System.currentTimeMillis()+".json");
    try{startActivityForResult(i,2);}catch(ActivityNotFoundException e){exporting=null;notifyUser("无法打开保存窗口");}
   });
  }
 }
 void notifyUser(String s){runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show());}
 @Override protected void onActivityResult(int code,int result,Intent i){
  super.onActivityResult(code,result,i);
  Uri u=result==RESULT_OK&&i!=null?i.getData():null;
  if(code==1&&files!=null){files.onReceiveValue(u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);files=null;}
  if(code==2){
   String data=exporting;exporting=null;
   if(u==null)return;
   if(data==null){notifyUser("请重新导出");return;}
   new Thread(()->{
    try(OutputStream out=getContentResolver().openOutputStream(u,"wt")){
     out.write(data.getBytes(StandardCharsets.UTF_8));
    }catch(Exception e){notifyUser("保存失败，请检查可用空间");return;}
    notifyUser("备份已保存");
   }).start();
  }
 }
 @Override public void onBackPressed(){
  web.evaluateJavascript("window.backPage && backPage()",result->{if(!"true".equals(result))moveTaskToBack(true);});
 }
}
