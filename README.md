# AI 起名平台（多模型 · 流式输出 · Supabase 历史记录）

这是「练习三」要求的完整项目，已经写好并在本机跑通过。你不需要会写代码，按下面顺序操作即可。

## 一、项目里有什么

| 文件 | 作用 |
| --- | --- |
| `index.html` | 网页界面：起名需求输入、风格下拉框、**模型下拉框**、流式结果区、历史记录 |
| `api/name.js` | 后端核心：`modelConfigMap` + 一套通用调用代码，SSE 流式转发，写入 Supabase |
| `api/history.js` | 读取 Supabase 里最近的起名记录，给页面「历史记录」用 |
| `server.js` | 本地预览用的小服务器（没装 Vercel CLI 也能跑，`npm run dev`） |
| `supabase.sql` | 建表 SQL，复制到 Supabase 的 SQL 编辑器执行 |
| `.env.example` | 环境变量模板，复制成 `.env` 再填自己的密钥 |
| `.gitignore` | 已经把 `.env`、`node_modules` 排除，密钥不会被上传 |
| `package.json` | 依赖：`@supabase/supabase-js`、`dotenv` |

## 二、先在本机看效果（1 分钟）

1. 打开项目文件夹 `C:\Users\28779\Doubao\chats\2026-12-02\new-chat-1`。
2. 在地址栏输入 `powershell` 回车（或右键「在终端中打开」）。
3. 执行：

```powershell
npm install
npm run dev
```

4. 看到 `本机预览：http://localhost:3000` 后，浏览器打开这个地址。
5. 输入起名需求，点「开始起名」。

**现在没有密钥，会显示「演示模式」**：页面、流式逐字输出、模型切换都能看到，只是内容是内置示例。填上密钥后自动换成真实大模型输出。

关掉服务：在终端窗口按 `Ctrl + C`。

## 三、接上真实大模型（选一个就够）

1. 复制 `.env.example`，改名为 `.env`（和 `package.json` 放在同一层）。
2. 用记事本打开 `.env`，填密钥：
   - 豆包/火山方舟：`DOUBAO_API_KEY=...`，`DOUBAO_MODEL=` 填你在方舟控制台看到的**接入点 ID 或模型名**（例如 `doubao-seed-1-6-250615` 或 `ep-2025xxxx`）。
   - DeepSeek：`DEEPSEEK_API_KEY=sk-...`
   - 通义千问：`QWEN_API_KEY=sk-...`（模型填 `qwen-plus`，地址必须走 `compatible-mode`）
   - Kimi：`KIMI_API_KEY=sk-...`
3. 保存后重启 `npm run dev`，再点「开始起名」，徽标就不再显示「演示」。

密钥只在 `.env` 里，代码里一个都没有，`.gitignore` 也已排除，不会传到 GitHub。

## 四、建 Supabase 表（历史记录）

1. 登录 https://supabase.com ，新建项目（Region 选 Singapore 最快）。
2. 左侧 **SQL Editor → New query**，把 `supabase.sql` 全文粘进去，点 **Run**。
3. 左侧 **Project Settings → API**，复制：
   - `Project URL` → 填到 `.env` 的 `SUPABASE_URL`
   - `anon public` key → 填到 `.env` 的 `SUPABASE_ANON_KEY`
4. 重启 `npm run dev`，生成一次名字，底部提示变成「已保存到 Supabase 历史记录」，左侧列表出现记录。

`supabase.sql` 里默认帮你在调试期关掉了 RLS（课堂实验方便），正式上线的开启方式写在 SQL 的注释里。

## 五、推送到 GitHub

本仓库已由助手代推，内容与本地一致；后续改动你只需在 GitHub 网页上编辑，或在本地装 git 后 push。

本机目前**没装 git**，若想自己命令行推送，先装：https://git-scm.com/download/win （一路默认下一步）。装好后在项目文件夹执行：

```powershell
git init
git add .
git commit -m "AI 起名平台：多模型流式生成 + Supabase 历史记录"
git branch -M main
git remote add origin https://github.com/Liu-658/ai-name-platform.git
git push -u origin main
```

推送前确认一下：`git status` 里**看不到 `.env`**，只看到代码文件。

## 六、部署到 Vercel

1. 打开 https://vercel.com ，用 GitHub 账号登录。
2. **Add New → Project**，选 `ai-name-platform` 仓库，点 Import。
3. 展开 **Environment Variables**，把 `.env` 里的每一项原样填进去（名称必须一模一样）：
   `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`DOUBAO_API_KEY`、`DOUBAO_MODEL`、`DEEPSEEK_API_KEY`、`QWEN_API_KEY`、`KIMI_API_KEY` 等。
4. 点 **Deploy**，等 1 分钟左右，得到 `https://xxx.vercel.app`，外网可以直接访问。

注意：Vercel 上的环境变量改完，要 **Redeploy** 一次才生效。

## 七、常见问题

- **点了没反应 / 出错了**：看终端里的报错。切模型报错多半是 `baseURL` 或 `model` 名不对，回官方 curl 文档核对。
- **通义千问报 404**：地址必须带 `compatible-mode`。
- **提示「未写入数据库」**：看提示里的原因。SQL 没执行、anon key 填错、RLS 没关，是最常见的三种。
- **豆包报模型不存在**：`DOUBAO_MODEL` 要填方舟里「在线推理」页面看到的接入点 ID，不是随便写。
- **页面能开但接口 404**：`api/` 目录名和文件名不能改，Vercel 靠这个路径识别函数。

## 八、代码是怎么做到「一套代码切 4 个模型」的

`api/name.js` 顶部只有一张配置表：

```js
const modelConfigMap = {
  doubao:   { baseURL: 'https://ark.cn-beijing.volces.com/api/v1', apiKeyEnv: 'DOUBAO_API_KEY', model: '...' },
  deepseek: { baseURL: 'https://api.deepseek.com/v1', apiKeyEnv: 'DEEPSEEK_API_KEY', model: 'deepseek-chat' },
  qwen:     { baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1', apiKeyEnv: 'QWEN_API_KEY', model: 'qwen-plus' },
  kimi:     { baseURL: 'https://api.moonshot.cn/v1', apiKeyEnv: 'KIMI_API_KEY', model: 'moonshot-v1-8k' }
};
```

因为这 4 家的接口都是 OpenAI 兼容格式（`messages`、`stream:true`、`Authorization: Bearer`、`delta.content`），所以调用代码只写一段，`fetch` 到 `配置.baseURL + /chat/completions` 就行。新增模型 = 配置表里加一行，主流程一行不改。
