package cn.tripbook.pocket;

import android.app.*;
import android.content.*;
import android.os.*;
import android.hardware.Camera;
import android.view.*;
import android.widget.*;
import android.graphics.*;
import android.content.pm.PackageManager;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.io.InputStream;

public class Scan extends Activity implements SurfaceHolder.Callback {
  Camera camera;
  SurfaceHolder holder;
  TextView caption;
  boolean visible,done;
  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    LinearLayout box=new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);box.setPadding(32,90,32,90);
    caption=new TextView(this);
    caption.setText("扫描电脑端「手机同步」中的二维码");
    caption.setTextSize(18);caption.setPadding(0,25,0,32);box.addView(caption);
    SurfaceView preview=new SurfaceView(this);
    preview.getHolder().addCallback(this);
    box.addView(preview,new LinearLayout.LayoutParams(-1,0,1));
    Button file=new Button(this);file.setText("从图片中识别配对码");
    file.setOnClickListener(v->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*"),2));
    file.setBackgroundColor(0xff7056c4);file.setTextColor(Color.WHITE);box.addView(file);
    Button cancel=new Button(this);cancel.setText("取消");cancel.setOnClickListener(v->finish());box.addView(cancel);
    cancel.setBackgroundColor(0xffeee8f7);
    setContentView(box);
    if(checkSelfPermission("android.permission.CAMERA")!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{"android.permission.CAMERA"},1);
  }
  public void onRequestPermissionsResult(int r,String[] p,int[] g){open();}
  public void surfaceCreated(SurfaceHolder h){holder=h;open();}
  public void surfaceChanged(SurfaceHolder h,int f,int w,int t){}
  public void surfaceDestroyed(SurfaceHolder h){close();holder=null;}
  public void onPause(){visible=false;close();super.onPause();}
  public void onResume(){super.onResume();visible=true;open();}
  void close(){if(camera!=null){camera.setPreviewCallback(null);camera.stopPreview();camera.release();camera=null;}}
  void open(){
    if(!visible||holder==null||camera!=null||checkSelfPermission("android.permission.CAMERA")!=PackageManager.PERMISSION_GRANTED)return;
    try{
      camera=Camera.open();
      Camera.Parameters p=camera.getParameters();
      if(p.getSupportedFocusModes().contains("continuous-picture")){p.setFocusMode("continuous-picture");camera.setParameters(p);}
      camera.setDisplayOrientation(90);
      camera.setPreviewDisplay(holder);
      camera.setPreviewCallback((bytes,cam)->{
        Camera.Size s=cam.getParameters().getPreviewSize();
        decode(new PlanarYUVLuminanceSource(bytes,s.width,s.height,0,0,s.width,s.height,false));
      });
      camera.startPreview();
    }catch(Exception e){close();caption.setText("相机不可用，可选择二维码图片");}
  }
  boolean decode(LuminanceSource source){
    if(done)return true;
    try{
      String text=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
      if(!text.startsWith("TB1|"))return false;
      done=true;
      setResult(RESULT_OK,new Intent().putExtra("code",text));finish();return true;
    }catch(Exception ignored){return false;}
  }
  @Override protected void onActivityResult(int r,int result,Intent data){
    super.onActivityResult(r,result,data);
    if(r!=2||result!=RESULT_OK)return;
    try(InputStream in=getContentResolver().openInputStream(data.getData())){
      BitmapFactory.Options options=new BitmapFactory.Options();
      options.inJustDecodeBounds=true;
      BitmapFactory.decodeStream(in,null,options);
      options.inJustDecodeBounds=false;
      options.inSampleSize=1;
      while(Math.max(options.outWidth,options.outHeight)/options.inSampleSize>2400)options.inSampleSize*=2;
      Bitmap b;
      try(InputStream again=getContentResolver().openInputStream(data.getData())){b=BitmapFactory.decodeStream(again,null,options);}
      int w=b.getWidth(),h=b.getHeight();
      int[] pixels=new int[w*h];b.getPixels(pixels,0,w,0,0,w,h);
      if(decode(new RGBLuminanceSource(w,h,pixels)))return;
    }catch(Exception ignored){}
    caption.setText("未识别，请选择清晰完整的差旅簿配对码");
  }
}
