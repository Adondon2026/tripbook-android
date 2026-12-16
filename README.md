# 差旅记账本

[下载最新 Android 版](https://github.com/Adondon2026/tripbook-android/releases/latest) · [查看自动构建](https://github.com/Adondon2026/tripbook-android/actions/workflows/release.yml)

用有权访问私有仓库的 GitHub 账号登录手机浏览器。在最新发布页的 Assets 中下载 tripbook-v开头的 APK。打开后选择更新，保留旧应用。支持 Android 8 起的系统，需要较新的 Android System WebView。

自 v0.1.1 起，点右上角「设置与备份」中的「查看最新版本」可打开发布页。升级前建议导出备份。手机若提示签名不兼容，请先核对安装来源，避免卸载导致账本丢失。

## 如何收到升级提醒

- 在 GitHub 仓库右上角选 Watch → Custom → Releases，按[官方通知说明](https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications)设置接收方式。
- 如需定期自动检查，可将仓库添加到 [Obtainium](https://github.com/ImranR98/Obtainium)。私有仓库需要单独授权。只在自己的设备上配置仅限本仓库、Contents 只读的细粒度凭据。参考[来源设置](https://wiki.obtainium.imranr.dev/sources/)和[GitHub Release 权限](https://docs.github.com/en/rest/releases/releases)。是否需要点击确认安装由设备和安装器决定。

## 从一笔支出开始

1. 点「设置初始经费」填开始记账前可用的钱。后续收到导师拨款，点输入框右侧箭头，将类型选为「经费拨入」。
2. 用输入法输入「打车 36 元 个人垫付」，看一眼金额与付款人后点箭头。识别规则支持阿拉伯数字和常见关键词，可点「修改」。普通支出默认经费支付，未说明报销状态则留待判断。含多个数字的句子请复核金额。
3. 点已记的消费补凭证、改进度。每笔可附一张 JPG、PNG、WebP 图或 PDF，单份不超过 4 MB。票据仅存档，暂不识别内容。报销回款后改原支出为「已收回」，不用再新增拨款。个人垫付和其他收入不改变经费余额。
4. 「行程」按起止日期估算组内补贴。当天仅一趟在途时自动关联，可改回日常。补贴不会自动回补经费。没有支付票据的行程也能记录。

## 备份和限制

右上角「设置与备份」可导出带凭证的明文 JSON。只给自己保管，不发给财务老师。恢复备份会替换当前应用账本。卸载、换机、清理手机数据前先导出。安卓试用版适合少量记录，附件和记录合计建议不超过 12 MB，浏览器存储限额可能更小。无账号、联网、麦克风权限及电脑端自动同步。输入法的语音服务由输入法本身提供。

## 构建

推送应用代码到 main 后，GitHub Actions 会执行网页交互测试、构建、签名、核对签名证书及校验和，最后在私有 Releases 发布 APK 与 SHA256SUMS。只改 Markdown 不发版。也可在 Actions 的 Android release 工作流手动运行。版本名为 0.1.运行序号，Android 版本号为运行序号加一。请保持工作流文件名，避免重置序号。

签名只使用 TRIPBOOK_SIGNING_KEY 和 TRIPBOOK_SIGNING_PASSWORD 两个仓库 Secrets。仅授予受信任人员写权限，推送前检查构建脚本与工作流。保留电脑原签名密钥的安全备份，不能从仓库源码恢复密钥。

本机使用 Python 3.13、JDK、Android SDK Build Tools 35.0.0 和平台 android-36.1。执行 `python -X utf8 build.py --preview` 生成独立网页 dist/index.html。去掉 --preview 可使用本机原签名生成测试 APK。使用 `python -X utf8 smoke.py` 运行 Playwright Chromium 测试。正式试用请以 Releases 的 APK 为准。
