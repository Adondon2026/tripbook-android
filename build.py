"""Build the offline Android client on Windows or a GitHub-hosted Linux runner."""
from pathlib import Path
import base64, contextlib, hashlib, os, re, shutil, subprocess, sys, tempfile, zipfile

here = Path(__file__).resolve().parent
env = os.environ
cloud = env.get("GITHUB_ACTIONS") == "true"
sdk = Path(env.get("ANDROID_HOME") or Path.home() / "AppData/Local/Android/Sdk")
tools = sdk / "build-tools/35.0.0"
jar = sdk / "platforms" / ("android-35" if cloud else env.get("TRIPBOOK_PLATFORM", "android-36.1")) / "android.jar"
ext = ".exe" if os.name == "nt" else ""
cert = "195deb5db117ef658401d352b1a0cc1f337abe118b85f13793c44abe4c53b915"
output = here / "dist"
output.mkdir(exist_ok=True)
manifest = (here / "AndroidManifest.xml").read_text(encoding="utf8")
if cloud:
    run_number = int(env["GITHUB_RUN_NUMBER"])
    manifest = re.sub(r'android:versionCode="\d+"', f'android:versionCode="{1+run_number}"', manifest)
    manifest = re.sub(r'android:versionName="[^"]+"', f'android:versionName="0.1.{run_number}"', manifest)
version = re.search(r'android:versionName="([^"]+)"', manifest)[1]
html = (here / "index.html").read_text(encoding="utf8")
for name in ("style.css", "ledger.js", "storage.js", "views.js", "spoken.js", "compose.js", "sharing.js", "batch.js", "lan.js", "app.js"):
    html = html.replace("<!--"+name+"-->", (here/name).read_text(encoding="utf8"))
html = html.replace("TRAIN_ART", base64.b64encode((here/"rail.svg").read_bytes()).decode())
html = html.replace("__VERSION__", version)
(output / "index.html").write_text(html, encoding="utf8")
if "--preview" in sys.argv:
    sys.exit()

def run(*args, **kwargs):
    subprocess.run(list(map(str,args)), check=True, **kwargs)

# Match the same ZXing release used by the desktop music companion.
zxing=output/"zxing.jar"
if not zxing.exists():
    import urllib.request
    with urllib.request.urlopen("https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar",timeout=45) as r:
        zxing.write_bytes(r.read())
if hashlib.sha256(zxing.read_bytes()).hexdigest()!="8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82":
    sys.exit("Unexpected ZXing binary")
# Never generate a replacement signing key. An unrelated key would break upgrades.
secret = env.pop("TRIPBOOK_SIGNING_KEY", None)
password = env.pop("TRIPBOOK_SIGNING_PASSWORD", None)
if cloud and not (secret and password):
    sys.exit("Missing release signing secrets")
with tempfile.TemporaryDirectory(prefix="tripbook-") as d, contextlib.chdir(d):
    shutil.copytree(here / "res", "res")
    Path("AndroidManifest.xml").write_text(manifest, encoding="utf8")
    Path("assets").mkdir()
    shutil.copyfile(here/"ZXing-LICENSE.txt","assets/ZXing-LICENSE.txt")
    shutil.copyfile(output / "index.html", "assets/index.html")
    run(tools/f"aapt2{ext}", "compile", "--dir", "res", "-o", "res.zip")
    run(tools/f"aapt2{ext}", "link", "-I", jar, "--manifest", "AndroidManifest.xml", "-A", "assets", "-o", "base.apk", "res.zip")
    run("javac", "--release", "8", "-encoding", "UTF-8", "-classpath", str(jar)+os.pathsep+str(zxing), "-d", "classes", here/"Main.java", here/"Lan.java", here/"Scan.java", here/"Updates.java", here/"Shares.java")
    run("java", "-cp", tools/"lib/d8.jar", "com.android.tools.r8.D8", "--min-api", "26", "--lib", jar, zxing, *sorted(Path("classes").rglob("*.class")))
    with zipfile.ZipFile("base.apk","a",compression=zipfile.ZIP_DEFLATED) as z:
        z.write("classes.dex")
    run(tools/f"zipalign{ext}", "-f", "4", "base.apk", "aligned.apk")
    key = Path.home()/".android/tripbook-demo.jks"
    if cloud:
        key = Path("signing.p12")
        key.write_bytes(base64.b64decode(secret, validate=True))
        key.chmod(0o600)
    signer = ["java", "-jar", str(tools/"lib/apksigner.jar")]
    run(*signer, "sign", "--ks", key, "--ks-pass", "env:KEY_PASS", "--v4-signing-enabled", "false", "--out", "signed.apk", "aligned.apk",
        env={**env,"KEY_PASS":password if cloud else "android"})
    details = subprocess.check_output([*signer,"verify","--print-certs","signed.apk"], encoding="utf8", errors="replace")
    if "certificate SHA-256 digest: " + cert not in details:
        sys.exit("Wrong Android signing certificate")
    apk = output / (f"tripbook-v{version}.apk" if cloud else "差旅记账本.apk")
    shutil.copyfile("signed.apk",apk)
    digest = hashlib.sha256(apk.read_bytes()).hexdigest()
    print(apk.name, digest)
    if cloud:
        (output/"SHA256SUMS").write_text(f"{digest}  {apk.name}\n",encoding="ascii")
