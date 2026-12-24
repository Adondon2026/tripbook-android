package cn.tripbook.pocket;
import java.io.*;
import java.net.*;
import javax.net.ssl.*;
import java.security.MessageDigest;
import java.security.cert.*;
import org.json.JSONObject;
import java.util.concurrent.atomic.AtomicBoolean;

final class Lan {
  private volatile Client client;
  private final AtomicBoolean busy=new AtomicBoolean();
  static String hex(byte[] bytes){
    StringBuilder s=new StringBuilder();
    for(byte b:bytes)s.append(String.format("%02x",b & 255));
    return s.toString();
  }
  static class Client {
    final String base,pin,token;
    final SSLContext tls;
    Client(String endpoint,String fingerprint,String key)throws Exception{
      base=endpoint;
      pin=fingerprint;
      token=key;
      tls=SSLContext.getInstance("TLS");
      tls.init(null,new TrustManager[]{new X509TrustManager(){
        public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
        public void checkClientTrusted(X509Certificate[] chain,String type)throws CertificateException{throw new CertificateException();}
        public void checkServerTrusted(X509Certificate[] chain,String type)throws CertificateException{
          try{
            if(chain.length>0&&pin.equals(hex(MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded()))))return;
          }catch(Exception e){throw new CertificateException(e);}
          throw new CertificateException("证书不匹配");
        }
      }},null);
    }
    HttpsURLConnection open(String path)throws Exception{
      HttpsURLConnection c=(HttpsURLConnection)new URL(base+path).openConnection(Proxy.NO_PROXY);
      c.setSSLSocketFactory(tls.getSocketFactory());
      // The QR code carries the exact certificate fingerprint, independent of LAN IP.
      c.setHostnameVerifier((host,session)->{
        try{return pin.equals(hex(MessageDigest.getInstance("SHA-256").digest(session.getPeerCertificates()[0].getEncoded())));}
        catch(Exception e){return false;}
      });
      c.setInstanceFollowRedirects(false);
      c.setConnectTimeout(5000);c.setReadTimeout(25000);
      if(!token.isEmpty())c.setRequestProperty("Authorization",token);
      return c;
    }
    JSONObject post(String path,JSONObject data)throws Exception{
      HttpsURLConnection c=open(path);
      try{
        c.setRequestProperty("Content-Type","application/json");
        c.setDoOutput(true);
        try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes("UTF-8"));}
        int code=c.getResponseCode();
        if(code==401||code==403)throw new IllegalArgumentException("配对已失效，请刷新电脑二维码重新扫码");
        if(code!=200)throw new IOException("HTTP "+code);
        try(InputStream in=c.getInputStream();ByteArrayOutputStream b=new ByteArrayOutputStream()){
          byte[] block=new byte[32768];int n;
          while((n=in.read(block))!=-1){if(b.size()+n>2000000)throw new IOException();b.write(block,0,n);}
          return new JSONObject(b.toString("UTF-8"));
        }
      }finally{c.disconnect();}
    }

  }
  void exchange(Main main,String code,String body){
    if(!busy.compareAndSet(false,true))return;
    new Thread(()->{
      JSONObject reply=new JSONObject();
      try{
        if(code!=null){
          client=null;
          String[] p=code.split("\\|",-1);
          if(p.length!=5||!p[0].equals("TB1")||!p[1].matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")
             ||!InetAddress.getByName(p[1]).isSiteLocalAddress()||!p[2].equals("17827")||
             !p[3].matches("[0-9a-f]{64}")||!p[4].matches("[0-9a-f]{48}"))throw new IOException();
          String base="https://"+p[1]+":"+p[2];
          JSONObject data=new Client(base,p[3],p[4]).post("/pair",new JSONObject());
          client=new Client(base,p[3],data.getString("token"));
          reply.put("offers",data.getJSONArray("trips")).put("ip",p[1]);
        }else{
          if(client==null||body==null)throw new IOException();
          JSONObject data=client.post("/transfer",new JSONObject(body));
          reply.put("added",data.getInt("added")).put("updated",data.getInt("updated"));
        }
      }catch(Exception e){
        try{reply.put("error",e instanceof IllegalArgumentException?"配对已失效，请重新开启同步并扫码。":"连接失败，请检查同一局域网、电脑地址和防火墙。");}catch(Exception ignored){}
      }finally{
        busy.set(false);
        main.runOnUiThread(()->{if(!main.isDestroyed())main.webReply(reply.toString());});
      }
    }).start();
  }
}
