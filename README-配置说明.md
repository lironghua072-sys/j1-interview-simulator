# J1 面试模拟 · Supabase 邮箱登录 + 云端进度

现状：代码已完整可部署，但**还没有 Supabase 项目凭据**，所以云端登录默认未启用，
页面自动退回纯本地模式（进度存 localStorage，原功能不受影响）。
邮箱验证码走 Supabase 自带邮件，免费、无需短信服务商。

## 文件
- `index.html` — 工具本体（脱敏版 50 题，已加登录栏 + 进度桥 `window.J1Progress`）
- `config.js` — 只填 Supabase Project URL + anon/publishable key（见第 3 步）
- `auth-sync.js` — 邮箱 OTP 登录、云端拉取合并、防抖推送、退出登录
- `schema.sql` — `profiles` / `progress` 表 + RLS + 注册触发器（SQL Editor 整份运行）
- `assets/` — 音频（软链到 `../j1-deploy-public/assets`，部署时拷真实目录，见第 4 步）

## 第 1 步：建 Supabase 项目
1. 打开 https://supabase.com 注册/登录 → New project，选离用户近的区域（如 Singapore）。
2. 记下数据库密码（只在建项目时用，前端不用，别写进代码）。

## 第 2 步：建表 + 开邮箱登录
1. 左侧 SQL Editor → New query → 粘贴 `schema.sql` 全文 → Run。成功后 Table Editor 能看到 `profiles`、`progress` 两张表，RLS 均为 enabled。
2. Authentication → Providers → Email → Enable（默认通常已开）。
3. **关键**：Authentication → Emails → Templates → Magic Link 模板里必须包含 `{{ .Token }}`，
   否则邮件里只有登录链接、没有 6 位验证码。建议模板正文：
   `<h2>登录验证码</h2><p>你的验证码是：<strong>{{ .Token }}</strong></p><p>1 小时内有效，没请求过就忽略。</p>`
   Confirm signup 模板同样加上 `{{ .Token }}`（新邮箱首次登录可能走这个模板）。
   前端也兼容点链接登录（`emailRedirectTo` 指回本站），但验证码更稳。
4. Authentication → URL Configuration：Site URL 填站点域名，
   Redirect URLs 加站点域名（如 `https://j1-interview-simulator.pages.dev/**`）。
5. 注意：Supabase 自带邮件有发送频率/额度限制（免费版较低），只适合小流量；
   量大再接自定义 SMTP。验证码 60 秒内只能发一次、1 小时过期。

## 第 3 步：填前端配置
Project Settings → API（或 Data API）里抄两样，填进 `config.js`：
- Project URL → `url`
- anon / publishable key → `anonKey`

anon key 是设计给浏览器公开用的，数据安全靠 `schema.sql` 的 RLS（每人只能读写自己那行）。
**绝不要**把 `service_role` key 或数据库密码放进前端/仓库。

## 第 4 步：部署
静态站即可（Cloudflare Pages 现有方式）：把 `index.html`、`config.js`、`auth-sync.js`
和真实 `assets/` 目录一起部署（软链在本地预览用，上传时换成真目录，
或直接把这三个文件拷进现有 `j1-deploy-public` 再走原部署流程）。
部署后确认第 2 步的 URL Configuration 已加站点域名。

## 同步规则（已实现）
- 未登录/未配置/断网：进度只存本机，照常练。
- 登录瞬间：云端与本机合并——已练完取并集、每题最高分取更高、练习次数取更多、音色以云端为准——合并结果写回本机并推云端，不丢任何一边。
- 登录后每次标记练完/出分：800ms 防抖自动推云端；页面登录栏显示同步状态。
- 退出登录：本机进度保留，云端数据不动，下次登录再合并。

## 安全/隐私
- 前端不含任何真实姓名、学校、邮箱；登录邮箱只进 Supabase Auth，`profiles` 表不重复存，界面只显示打码邮箱。
- 录音不上传（仍只在本页内存），云端只有 done/scores/音色三个字段。
- 上线前自查：用自己邮箱登录 → 练一题 → 换浏览器/无痕窗口同邮箱登录 → 进度应在；再用另一个邮箱登录 → 应看不到前一个号的进度（验证 RLS）。
