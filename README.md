# J1 Interview Simulator（J1 面试模拟）

v1.0：50 题面试练习（基金会 20 + 雇主 20 + 面签 10），朗读、录音作答、语音识别评分、进度统计，邮箱登录后进度同步云端。

在线版：https://j1-interview-simulator.pages.dev/

## 技术栈
- 前端：HTML / CSS / JavaScript（原生，无构建）
- 后端：Supabase（云数据库服务，PostgreSQL + Auth 登录 + RLS 行级安全）
- 部署：Cloudflare Pages（静态网站托管）

## 文件
- `index.html` — 页面 + 题库 + 录音评分
- `auth-sync.js` — 邮箱登录弹窗 + 云端进度拉取/合并/推送
- `config.js` — Supabase 配置（占位符，填自己的项目 URL 和 anon 公开钥匙）
- `schema.sql` — 建表 + RLS + 触发器（Supabase SQL Editor 整份运行）
- `grants-fix.sql` — 表级授权修复（拉取云端报 permission denied 时运行）
- `README-配置说明.md` — 详细配置步骤

注：朗读音频 assets/ 未随仓库分发（体积原因），无音频时页面其余功能正常，朗读按钮无声。

## 安全
- 仓库不含任何真实姓名、学校、邮箱和真实钥匙；`config.js` 只有占位符。
- anon（公开）钥匙可放前端，数据安全靠 RLS；绝不要把 service_role（管理员）钥匙放进前端。

## License
MIT
