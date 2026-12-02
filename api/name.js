'use strict';

/**
 * AI 起名接口（Vercel Node Serverless Function）
 *
 * 设计要点：
 * 1. modelConfigMap：把 4 家模型的 baseURL / 环境变量名 / 默认 model 放在一张表里，
 *    4 家都提供 OpenAI 兼容网关，所以只写一段通用调用代码。
 * 2. 流式输出：上游 stream:true，本函数把 SSE 分片原样转发给浏览器。
 * 3. 历史记录：生成结束后写入 Supabase 的 name_history 表。
 * 4. 密钥：只从环境变量读取，代码里不出现任何 key。
 */

const modelConfigMap = {
  doubao: {
    label: '豆包（火山方舟）',
    baseURL: 'https://ark.cn-beijing.volces.com/api/v1',
    apiKeyEnv: 'DOUBAO_API_KEY',
    model: process.env.DOUBAO_MODEL || 'doubao-seed-1-6-250615'
  },
  deepseek: {
    label: 'DeepSeek',
    baseURL: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat'
  },
  qwen: {
    label: '通义千问 DashScope',
    // 注意：必须是 compatible-mode 地址，普通地址不兼容 OpenAI 格式
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyEnv: 'QWEN_API_KEY',
    model: process.env.QWEN_MODEL || 'qwen-plus'
  },
  kimi: {
    label: 'Kimi（月之暗面）',
    baseURL: 'https://api.moonshot.cn/v1',
    apiKeyEnv: 'KIMI_API_KEY',
    model: process.env.KIMI_MODEL || 'moonshot-v1-8k'
  }
};

const STYLE_HINTS = {
  guofeng: '国风（古典雅致，可取自诗经、楚辞、唐诗宋词的意象）',
  modern: '现代简约（干净好记，不堆砌生僻字）',
  english: '英文名（同时给出对应的中文音译与含义）',
  neutral: '中性风（男女通用，气质沉稳）'
};

function getConfig(modelKey) {
  const cfg = modelConfigMap[modelKey];
  if (!cfg) return null;
  const apiKey = process.env[cfg.apiKeyEnv] || '';
  return { key: modelKey, ...cfg, apiKey };
}

function buildMessages(requirement, styleKey) {
  const style = STYLE_HINTS[styleKey] || STYLE_HINTS.guofeng;
  return [
    {
      role: 'system',
      content:
        '你是一位资深起名顾问，擅长结合汉字含义、音韵美感和文化典故起名。' +
        '回答要求：直接给出 3 组名字方案，每组包含【名字】【读音/拼音】【寓意】三行；' +
        '寓意要具体，说明字义来源与整体气质，不要空泛套话；' +
        '不要输出与起名无关的开场白和结尾寒暄；用简洁的纯文本分点排版。'
    },
    {
      role: 'user',
      content: `起名需求：${requirement}\n风格偏好：${style}\n请给出 3 组名字方案。`
    }
  ];
}

function writeSSE(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/* ---------------- 演示模式：没配置密钥时也能看到完整效果 ---------------- */

const DEMO_POOL = {
  guofeng: [
    ['清和', 'qīng hé', '取自「清和」时节，天清气朗、和风徐来，寓性情温和、前程顺遂。'],
    ['怀瑾', 'huái jǐn', '「怀瑾握瑜」出自《楚辞》，指怀抱美玉，喻品德高洁、内心有光。'],
    ['昭华', 'zhāo huá', '「昭华」为古玉名，光华外显，寓才华明朗、气质出众。']
  ],
  modern: [
    ['唯安', 'wéi ān', '唯一而安，字形简洁好写，寓专注、踏实、内心安定。'],
    ['亦辰', 'yì chén', '「亦」表从容，「辰」为星辰与时运，寓不张扬却有光。'],
    ['初言', 'chū yán', '初心之言，干净通透，寓真诚表达、行事有分寸。']
  ],
  english: [
    ['Ethan', '伊森', '希伯来语「坚定、稳固」，音韵利落，适合沉稳上进的性格。'],
    ['Iris', '艾瑞斯', '希腊神话中的彩虹女神，也是鸢尾花之名，寓温柔而有力量。'],
    ['Leo', '利奥', '拉丁语「狮子」，寓勇敢、热忱与领导力。']
  ],
  neutral: [
    ['知遇', 'zhī yù', '知而后遇，寓善解人意、贵人相助，男女皆宜。'],
    ['望舒', 'wàng shū', '《楚辞》中为月神驾车者，寓清朗、从容、有格局。'],
    ['晏宁', 'yàn níng', '「晏」为安宁和悦，寓性格舒展、一生平和顺遂。']
  ]
};

function buildDemoText(requirement, styleKey) {
  const pool = DEMO_POOL[styleKey] || DEMO_POOL.guofeng;
  const lines = [`【演示模式】未检测到该模型的环境变量密钥，下面是为「${requirement}」生成的示例方案：`, ''];
  pool.forEach(([name, pinyin, meaning], i) => {
    lines.push(`方案${i + 1}`);
    lines.push(`名字：${name}`);
    lines.push(`读音：${pinyin}`);
    lines.push(`寓意：${meaning}`);
    lines.push('');
  });
  lines.push('配置真实密钥后，这里会换成大模型实时生成的内容。');
  return lines.join('\n');
}

async function streamDemo(res, text) {
  const step = 6;
  for (let i = 0; i < text.length; i += step) {
    if (res.writableEnded) return false;
    writeSSE(res, 'delta', { text: text.slice(i, i + step) });
    await new Promise((r) => setTimeout(r, 45));
  }
  return true;
}

/* ---------------- Supabase 写入（可选，没配置就跳过） ---------------- */

async function saveHistory(record) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return { saved: false, reason: '未配置 SUPABASE_URL / SUPABASE_ANON_KEY' };

  let createClient;
  try {
    ({ createClient } = require('@supabase/supabase-js'));
  } catch (e) {
    return { saved: false, reason: '未安装 @supabase/supabase-js，请先执行 npm install' };
  }

  const supabase = createClient(url, key);
  const { data, error } = await supabase
    .from('name_history')
    .insert(record)
    .select('id')
    .single();

  if (error) return { saved: false, reason: error.message };
  return { saved: true, id: data && data.id };
}

/* ---------------- 上游 SSE 解析 ---------------- */

async function streamFromModel(cfg, messages, res) {
  const endpoint = `${cfg.baseURL.replace(/\/$/, '')}/chat/completions`;
  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({ model: cfg.model, messages, stream: true, temperature: 0.8 })
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    throw new Error(`模型接口返回 ${upstream.status}：${detail.slice(0, 300)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let full = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;

      let chunk;
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = chunk.choices && chunk.choices[0] && chunk.choices[0].delta;
      const text = delta && delta.content;
      if (text) {
        full += text;
        if (!res.writableEnded) writeSSE(res, 'delta', { text });
      }
    }
  }

  return full;
}

/* ---------------- 入口 ---------------- */

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '只支持 POST 请求' }));
    return;
  }

  const body = req.body || {};
  const requirement = String(body.requirement || '').trim();
  const modelKey = String(body.model || 'doubao');
  const styleKey = String(body.style || 'guofeng');

  if (!requirement) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '请先填写起名需求' }));
    return;
  }
  if (requirement.length > 300) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '起名需求请控制在 300 字以内' }));
    return;
  }

  const cfg = getConfig(modelKey);
  if (!cfg) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: `未知模型：${modelKey}` }));
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  const isDemo = !cfg.apiKey;
  writeSSE(res, 'meta', {
    model: modelKey,
    modelLabel: cfg.label,
    modelName: cfg.model,
    style: styleKey,
    demo: isDemo,
    message: isDemo
      ? `演示模式：环境变量 ${cfg.apiKeyEnv} 未配置，先给你看完整效果`
      : `调用 ${cfg.label}（${cfg.model}）`
  });

  let full = '';
  try {
    if (isDemo) {
      full = buildDemoText(requirement, styleKey);
      const finished = await streamDemo(res, full);
      if (!finished) {
        res.end();
        return;
      }
    } else {
      full = await streamFromModel(cfg, buildMessages(requirement, styleKey), res);
    }
  } catch (err) {
    writeSSE(res, 'error', {
      message: `调用失败：${err.message || err}`,
      hint: '请到该模型官方 curl 文档核对 baseURL、密钥和 model 名称'
    });
    res.end();
    return;
  }

  const save = isDemo
    ? { saved: false, reason: '演示模式不写入数据库' }
    : await saveHistory({
        user_requirement: requirement,
        name_result: full,
        model_name: `${modelKey === cfg.key ? cfg.label : modelKey} / ${cfg.model}`
      });

  writeSSE(res, 'done', { saved: save.saved, saveReason: save.reason, id: save.id });
  res.end();
};
