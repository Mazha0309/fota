# FOTA — Femboys On The Air

一个社区自办的业余无线电户外通联活动网站：带上电台出门设台，通联、报点、记日志、攒积分、拿奖状。  
把电台，带到户外。CQ FOTA！

- 线上地址：<https://fota.mazha0309.com> · <https://fota.mazha0309.top> · <https://fota.小南梁.com>（自定义域名绑定在 `wrangler.toml` 的 `routes` 中）
- 中文默认界面 + English 切换
- 账号注册 / 登录（呼号 + 密码 + 确认密码），第一位注册的用户自动成为管理员；登录后可在控制台修改密码，忘记密码可联系管理员重置
- 实时 **Spot 板**：默认 30 分钟过期（可选 30/60/120/240 分钟），任何登录用户可 Respot 续 30 分钟或 QRT 下线；支持最多提前 60 天发布**激活预告**
- **场地登记（仅管理员）**：公园 / 山顶 / 水边 / 街头 / 阳台，自动分配 `FOTA-CN-0001` 参考编号；普通用户可浏览并直接去 Spot
- **激活日志（规则 v2.1）**：单 UTC 日、单场地、≥10 条有效 QSO；必须上传 ADIF / CSV 日志（≤ 1 MB，存入 R2），需在激活结束后 14 天内提交；服务端解析 QSO 数量、自动去重、禁止未来日期与自通联；同一场地同一 UTC 日只允许一次激活；实时预览得分
- **猎人通联**：可自报 QSO 与可选日志（≤ 1 MB，存入 R2）；激活者日志解析后自动为匹配呼号的注册猎人记分；支持 **Park-to-Park（P2P）** 勾选与场地编号
- **成就系统**：FOTA 整活成就徽章（公园散步家 / 过膝袜探险家 / 串门王 / 跑场小野猫等，按不同激活 / 猎取场地数、P2P、Rover 单日多场地、常驻人口），控制台展示进度
- **排行榜 / 等级**：铜 → 银 → 金 → 白金，按规则 v2.1 自动计算
- **规则页**：双语 Markdown 渲染；管理员可在 `/admin` 在线编辑中英文规则，并管理用户（重置密码、设置 / 取消管理员）

技术栈：Vite + React 19 + TypeScript + React Router 7 + Hono 5 + Cloudflare Workers + D1 + KV + R2，样式为手写 CSS（无 Tailwind）。

---

## 本地开发

环境要求：Node.js ≥ 20、pnpm ≥ 11。Wrangler 的本地 D1 / KV 模拟数据保存在 `.wrangler/`（已 gitignore）。

```bash
pnpm install
pnpm db:migrate:local      # 建表并写入规则 v1.1（本地 D1）
pnpm dev:worker            # 终端 A：wrangler dev，监听 http://127.0.0.1:8787（API + dist 静态资源）
pnpm dev                   # 终端 B：Vite 开发服务器 http://localhost:5173，/api 代理到 8787
```

也可以单进程预览生产构建：

```bash
pnpm preview               # 先 pnpm build，再 wrangler dev --port 8787
```

打开 <http://127.0.0.1:8787>（或 Vite 的 5173）后，**第一个注册的账号自动成为管理员**。  
想重置本地数据：停止 wrangler dev，删除 `.wrangler/state`，再执行 `pnpm db:migrate:local`。

### 修改规则内容

- **线上推荐方式**：管理员登录后访问 `/admin`，直接编辑中文 / English Markdown 与版本号并保存，立即生效（缓存会在 5 分钟内自动刷新，保存时同时刷新）。
- **改初始种子**：编辑 `content/rules.zh.md` / `content/rules.en.md`，修改 `scripts/build-rules-migration.mjs` 里的 `version`，执行 `pnpm rules:build` 重新生成 `migrations/0002_rules_seed.sql`。该迁移只在全新数据库上首次执行时写入，不会覆盖线上已编辑的规则。

---

## 首次部署到 Cloudflare

> 以下命令均在你自己的终端中运行（`wrangler login` 需要浏览器交互授权）。

```bash
# 1. 登录 Cloudflare
pnpm wrangler login
pnpm wrangler whoami

# 2. 创建 D1 数据库、KV 命名空间、R2 存储桶（需先在控制台开通 R2）
pnpm wrangler d1 create fota-db
pnpm wrangler kv namespace create KV
pnpm wrangler r2 bucket create fota-logs
```

把命令输出的真实 ID 填进 `wrangler.toml`：

```toml
[[d1_databases]]
binding = "DB"
database_name = "fota-db"
database_id = "<d1 create 输出的 database_id>"
migrations_dir = "migrations"

[[kv_namespaces]]
binding = "KV"
id = "<kv namespace create 输出的 id>"
```

可选：在 `wrangler.toml` 的 `[vars]` 中把 `ADMIN_CALLSIGNS` 设为逗号分隔的呼号，例如 `"BG2ABC,BG7XYZ"`。这些呼号注册时会直接获得管理员权限（第一位注册用户始终是管理员）。

```bash
# 3. 对线上 D1 执行迁移（建表 + 写入规则 v1.1）
pnpm db:migrate:remote

# 4. 构建并部署
pnpm build
pnpm deploy
```

部署完成后，终端会打印 `https://fota.<你的子域>.workers.dev`（或你在 Cloudflare 绑定的自定义域名）。打开站点注册第一个账号即可开始使用。

---

## 通过 GitHub 自动部署

仓库已包含 `.github/workflows/deploy.yml`：每次推送到 `main`（或手动触发 workflow_dispatch）都会：

1. 安装依赖并构建前端 + 类型检查
2. 检查 `wrangler.toml` 中是否仍为占位 ID
3. 执行 `wrangler d1 migrations apply fota-db --remote`
4. 执行 `wrangler deploy`

### 1. 创建 GitHub 仓库并推送

```bash
gh repo create Mazha0309/fota --public --source . --remote origin --push
# 或者手动在 GitHub 建空仓库后：
# git remote add origin git@github.com:Mazha0309/fota.git && git push -u origin main
```

### 2. 配置仓库 Secrets

在 Cloudflare 控制台 **My Profile → API Tokens → Create Token** 创建自定义 Token，至少授予以下权限：

- Account · Workers Scripts · Edit
- Account · D1 · Edit
- Account · Workers KV Storage · Edit
- Account · Workers R2 Storage · Edit
- Account · Account Settings · Read（用于 `whoami` / 账号校验）

然后写入 GitHub 仓库 Secrets：

```bash
gh secret set CLOUDFLARE_API_TOKEN --repo Mazha0309/fota
gh secret set CLOUDFLARE_ACCOUNT_ID --repo Mazha0309/fota
```

- `CLOUDFLARE_API_TOKEN`：上一步创建的 Token
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 控制台 URL 中的 Account ID，或 `pnpm wrangler whoami` 输出里的 Account ID

配置好后推送任意提交到 `main`，在 GitHub 仓库的 **Actions** 页即可看到部署进度。

> 提示：
> - 必须先在上面的「首次部署」中创建好 D1 / KV 并把真实 ID 提交到 `wrangler.toml`，否则 workflow 会在「检查 Cloudflare 资源 ID」这一步主动报错退出。
> - 如果 Secrets 还没配置，workflow 会正常完成构建并跳过部署步骤（不会报红）；配置好 Secrets 后重新推送或在 Actions 页手动点击 **Run workflow** 即可自动部署。
> - 如需绑定自定义域名，在 `wrangler.toml` 中添加 `routes = [{ pattern = "fota.example.com", custom_domain = true }]`（域名需已接入同一 Cloudflare 账号）。

---

## 项目结构

```
content/                 规则 Markdown 源文件（zh / en，v1.1）
migrations/              D1 迁移：0001_init.sql 建表，0002_rules_seed.sql 规则种子
scripts/                 从 content 生成规则迁移脚本
shared/scoring.ts        积分与等级计算（前端预览与 Worker 共用）
worker/
  index.ts               Hono 应用入口，/api/* 路由与 SPA 静态资源回退
  auth.ts                PBKDF2-SHA256 密码哈希、KV 会话、鉴权中间件
  routes/                auth / rules / stats / spots / sites / activations / hunter / dashboard / leaderboard
src/
  pages/                 Home / Spots / Sites / Rules / Leaderboard / Dashboard / Admin / AuthPages
  components/            Layout / SpotCard / Badges / Logo
  lib/                   api、i18n、format
  styles/                base / components / pages / dashboard / responsive
```

### 数据与缓存说明

- 会话：KV `sess:<token>`，有效期 30 天，HttpOnly + SameSite=Lax Cookie `fota_session`（HTTPS 下自动带 Secure）
- 规则、站点 / Spot 统计等热点数据缓存在 KV（`cache:*`，短 TTL）；写操作会主动清除相关缓存
- 激活 / 猎人日志文件存入 R2 存储桶 `fota-logs`（键 `logs/activations/...` 与 `logs/hunters/...`，单文件 ≤ 1 MB），仅本人或管理员可下载 / 删除；旧版 D1 BLOB 表 `activation_logs` / `hunter_logs` 保留为兼容回退
- 激活者日志解析结果会自动写入 `hunter_qsos`（`source = 'activator_log'`），删除激活记录时同步撤销；猎人自报同一 QSO 会升级该记录而不会重复计分
- 删除场地不会级联删除历史激活记录（积分保留），但该参考编号无法再被新 Spot / 激活使用

### API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/register` / `/login` / `/logout` | 注册 / 登录 / 退出 |
| GET | `/api/auth/me` | 当前登录用户 |
| POST | `/api/auth/change-password` | 修改自己的密码（其他设备会被登出） |
| GET | `/api/admin/users` | 用户列表（管理员） |
| PUT | `/api/admin/users/:id/password` | 重置用户密码（管理员） |
| PUT | `/api/admin/users/:id/role` | 设置 / 取消管理员（管理员，不能改自己） |
| GET / PUT | `/api/rules` | 读取（公开）/ 更新（管理员）规则 |
| GET / POST | `/api/spots` | 当前有效 Spot 列表 / 发布 Spot（默认 30 分钟，可选 30–240 分钟，需登录） |
| POST | `/api/spots/:id/respot` | Respot 续期 30 分钟（需登录） |
| DELETE | `/api/spots/:id` | QRT 下线自己的 Spot（管理员可删全部） |
| GET / POST | `/api/schedules` | 激活预告列表 / 发布预告（需登录，最多提前 60 天） |
| DELETE | `/api/schedules/:id` | 删除自己的预告（管理员可删全部） |
| GET / POST | `/api/sites` | 搜索场地 / 登记场地（仅管理员） |
| DELETE | `/api/sites/:ref` | 删除场地（管理员） |
| GET | `/api/activations/mine` | 我的激活记录 |
| POST | `/api/activations` | 提交激活（multipart；`log_file` 必填，解析 ADIF/CSV 自动统计 QSO 并给猎人自动记分） |
| GET / DELETE | `/api/activations/:id[/log]` | 下载日志 / 删除激活记录 |
| GET | `/api/hunter-qsos/mine` | 我的猎人通联记录 |
| POST | `/api/hunter-qsos` | 提交猎人通联（multipart，可选 `log_file`、`p2p`、`p2p_ref`；需登录） |
| GET | `/api/hunter-qsos/:id/log` | 下载猎人通联日志（本人或管理员） |
| DELETE | `/api/hunter-qsos/:id` | 删除猎人通联 |
| GET | `/api/dashboard` | 控制台统计、等级进度与成就徽章 |
| GET | `/api/leaderboard` | 排行榜 |
| GET | `/api/stats` | 首页总览统计 |
