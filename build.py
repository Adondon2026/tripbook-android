"""Build a standalone Android demo using the installed Android SDK and JDK."""
from pathlib import Path
import contextlib,os,subprocess,tempfile,zipfile,shutil,base64
here=Path(__file__).resolve().parent
sdk=Path(os.environ.get("ANDROID_HOME",Path(os.environ["LOCALAPPDATA"])/"Android/Sdk"))
tools=sdk/"build-tools/35.0.0"
jar=sdk/"platforms/android-36.1/android.jar"
output=here/"dist"
output.mkdir(exist_ok=True)
html=(here/"index.html").read_text(encoding="utf8")
for name in ("style.css","app.js"):
    html=html.replace("<!--"+name+"-->",(here/name).read_text(encoding="utf8"))
html=html.replace("TRAIN_ART",base64.b64encode((here/"rail.svg").read_bytes()).decode())
(output/"index.html").write_text(html,encoding="utf8")
if "--preview" in __import__('sys').argv:quit()
key=Path.home()/".android/tripbook-demo.jks"
key.parent.mkdir(exist_ok=True)
def run(*args):
    subprocess.run(list(map(str,args)),check=True)
if not key.exists():
    run("keytool","-genkeypair","-keystore",key,"-storepass","android","-keypass","android","-alias","demo","-dname","CN=Tripbook Demo","-keyalg","RSA","-keysize","2048","-validity","7300")
with tempfile.TemporaryDirectory(prefix="tripbook-") as d, contextlib.chdir(d):
    shutil.copytree(here/"res","res")
    shutil.copyfile(here/"AndroidManifest.xml","AndroidManifest.xml")
    Path("assets").mkdir()
    shutil.copyfile(output/"index.html","assets/index.html")
    run(tools/"aapt2.exe","compile","--dir","res","-o","res.zip")
    run(tools/"aapt2.exe","link","-I",jar,"--manifest","AndroidManifest.xml","-A","assets","-o","base.apk","res.zip")
    run("javac","--release","8","-encoding","UTF-8","-classpath",jar,"-d","classes",here/"Main.java")
    run("java","-cp",tools/"lib/d8.jar","com.android.tools.r8.D8","--min-api","26","--lib",jar,*Path("classes").rglob("*.class"))
    with zipfile.ZipFile("base.apk","a",compression=zipfile.ZIP_DEFLATED) as z:z.write("classes.dex")
    run(tools/"zipalign.exe","-f","4","base.apk","aligned.apk")
    signer=["java","-jar",tools/"lib/apksigner.jar"]
    run(*signer,"sign","--ks",key,"--ks-pass","pass:android","--v4-signing-enabled","false","--out","demo.apk","aligned.apk")
    run(*signer,"verify","--verbose","demo.apk")
    shutil.copyfile("demo.apk",output/"差旅记账本.apk")
    os.chdir(here)
