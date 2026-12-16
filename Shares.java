package cn.tripbook.pocket;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.UUID;

/** Only exposes individual, short-lived, read-only exports via Android URI grants. */
public final class Shares extends ContentProvider {
 static final String AUTH="cn.tripbook.pocket.share";
 static final long TTL=24*60*60*1000L;
 static File folder(Context c){return new File(c.getCacheDir(),"outbox");}
 static void clean(Context c){
  File[] files=folder(c).listFiles();
  if(files!=null)for(File f:files)if(System.currentTimeMillis()-f.lastModified()>TTL)f.delete();
 }
 static void send(Main a,String data,boolean full){
  new Thread(()->{
   try{
    clean(a);File dir=folder(a);
    if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
    File file=new File(dir,(full?"Tripbook-full-":"Tripbook-changes-")+UUID.randomUUID()+".json");
    try(FileOutputStream out=new FileOutputStream(file)){out.write(data.getBytes("UTF-8"));}
    Uri uri=new Uri.Builder().scheme("content").authority(AUTH).appendPath(file.getName()).build();
    Intent intent=new Intent(Intent.ACTION_SEND).setType("application/octet-stream")
      .putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    intent.setClipData(ClipData.newRawUri("差旅记账本",uri));
    a.runOnUiThread(()->{
     try{a.startActivity(new Intent(intent).setPackage("com.tencent.mm"));}
     catch(ActivityNotFoundException|SecurityException noWechat){
      try{
       a.notifyUser("微信暂不可用，请选择其他应用或返回保存文件");
       a.startActivity(Intent.createChooser(intent,"分享给自己"));
      }catch(Exception e){a.shareError();}
     }
    });
   }catch(Exception e){a.shareError();}
  }).start();
 }
 @Override public boolean onCreate(){return true;}
 private File resolve(Uri uri){
  String name=uri.getLastPathSegment();
  if(Updates.CACHE_NAME.equals(name)&&AUTH.equals(uri.getAuthority())&&uri.getPathSegments().size()==1){
   File apk=new File(getContext().getCacheDir(),name);
   return apk.isFile()?apk:null;
  }
  if(!AUTH.equals(uri.getAuthority())||uri.getPathSegments().size()!=1||name==null||!name.matches("Tripbook-(full|changes)-[a-f0-9-]{36}\\.json"))return null;
  File f=new File(folder(getContext()),name);
  return f.isFile()&&System.currentTimeMillis()-f.lastModified()<=TTL?f:null;
 }
 @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
  File f=resolve(uri);
  if(!"r".equals(mode)||f==null)throw new FileNotFoundException();
  return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
 }
 @Override public String getType(Uri uri){return resolve(uri)==null?null:Updates.CACHE_NAME.equals(uri.getLastPathSegment())?Updates.APK:"application/octet-stream";}
 @Override public Cursor query(Uri uri,String[] columns,String where,String[] args,String order){
  File f=resolve(uri);if(f==null)return null;
  if(columns==null)columns=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor c=new MatrixCursor(columns);
  MatrixCursor.RowBuilder row=c.newRow();
  for(String col:columns){
   if(OpenableColumns.DISPLAY_NAME.equals(col))row.add(f.getName());
   else if(OpenableColumns.SIZE.equals(col))row.add(f.length());
   else row.add(null);
  }
  return c;
 }
 @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
 @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
