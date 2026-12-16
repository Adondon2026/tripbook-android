# 差旅记账本

[下载最新 Android 版](https://github.com/Adondon2026/tripbook-android/releases/latest) · [查看自动构建](https://github.com/Adondon2026/tripbook-android/actions/workflows/release.yml)

用有权访问私有仓库的 GitHub 账号登录手机浏览器。在最新发布页的 Assets 中下载 tripbook-v开头的 APK。打开后选择更新，保留旧应用。支持 Android 8 起的系统，需要较新的 Android System WebView。

自 v0.1.1 起，点右上角「设置与备份」中的「查看最新版本」可打开发布页。升级前建议导出备份。手机若提示签名不兼容，请先核对安装来源，避免卸载导致账本丢失。

## 自动检查更新

v0.1.2 起，手机右上角「设置与备份 → 自动检查更新 → 设置」可以开启。私有仓库需要一次性配置。使用手机浏览器登录仓库所属账号，在 [GitHub 细粒度令牌](https://github.com/settings/personal-access-tokens/new) 选 Only select repositories，只选 tripbook-android，Repository permissions 的 Contents 设为 Read-only。令牌仅粘贴到本机的授权框内，请勿发到聊天或提交到仓库。

授权使用 Android Keystore 加密保存在手机内，不进入备份。打开或切回应用时每六小时最多自动检查一次，也可点「立即检查」。只访问 GitHub 的最新版本接口，发现新版后设置图标提示。用「打开发布页」下载更新。到期重新授权，或从同一设置入口关闭并清除。应用关闭时不运行常驻后台服务。

## 从一笔支出开始

1. 点「设置初始经费」填开始记账前可用的钱。后续收到导师拨款，点输入框右侧箭头，将类型选为「经费拨入」。
2. 在账本底栏输入「苏州调研打车27块6 个人垫付」，直接修改预览的金额、事项、行程和报销状态，点击「记账」。同名行程需选定。打开具体行程后，底栏固定归入这一趟。输入法决定何时送入文字，应用按每次文本变化本地解析，不录音。
3. 点已记的消费补凭证、改进度。每笔可附一张 JPG、PNG、WebP 图或 PDF，单份不超过 4 MB。票据仅存档，暂不识别内容。报销回款后改原支出为「已收回」，不用再新增拨款。个人垫付和其他收入不改变经费余额。
4. 「行程」按起止日期估算组内补贴。当天仅一趟在途时自动关联，可改回日常。补贴不会自动回补经费。没有支付票据的行程也能记录。

## 备份和限制

右上角「设置与备份 → 导出与分享」可打开微信选收件人或保存文件。两种模式都会包含相关凭证，文件是明文，建议发给自己的文件传输助手。

- 「只发变更」导出自上次确认以来新增或修改的记录、相关行程名及删除的记录 ID。第一次包含已有记录。该 JSON 用于对账，不能单独恢复完整账本。
- 「完整备份」始终包含全部记录。换机或卸载前导出，恢复会替换本机当前账本。
- 安卓本机保存成功后自动记下本次范围。微信不能可靠报告收件状态，核实发出后点「已发送，记住本次范围」。没有确认时下次仍包含这些记录。不会删除账本中的旧记录。
- 附件和记录建议合计不超过 12 MB，浏览器试用页上限可能更低。不自动同步到电脑端。

## 构建

推送应用代码到 main 后，GitHub Actions 会执行网页交互测试、构建、签名、核对签名证书及校验和，最后在私有 Releases 发布 APK 与 SHA256SUMS。只改 Markdown 不发版。也可在 Actions 的 Android release 工作流手动运行。版本名为 0.1.运行序号，Android 版本号为运行序号加一。请保持工作流文件名，避免重置序号。

签名只使用 TRIPBOOK_SIGNING_KEY 和 TRIPBOOK_SIGNING_PASSWORD 两个仓库 Secrets。仅授予受信任人员写权限，推送前检查构建脚本与工作流。保留电脑原签名密钥的安全备份，不能从仓库源码恢复密钥。

本机使用 Python 3.13、JDK、Android SDK Build Tools 35.0.0 和平台 android-36.1。执行 `python -X utf8 build.py --preview` 生成独立网页 dist/index.html。去掉 --preview 可使用本机原签名生成测试 APK。使用 `python -X utf8 smoke.py` 运行 Playwright Chromium 测试。正式试用请以 Releases 的 APK 为准。
