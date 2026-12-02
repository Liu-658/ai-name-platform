'use strict';

/**
 * 起名历史查询接口（GET /api/history）
 * 从 Supabase 的 name_history 表读取最近记录，前端用来展示「历史记录」面板。
 */

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: '只支持 GET 请求' }));
    return;
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    res.statusCode = 200;
    res.end(JSON.stringify({ items: [], note: '未配置 SUPABASE_URL / SUPABASE_ANON_KEY，历史记录功能未启用' }));
    return;
  }

  let createClient;
  try {
    ({ createClient } = require('@supabase/supabase-js'));
  } catch {
    res.statusCode = 200;
    res.end(JSON.stringify({ items: [], note: '未安装 @supabase/supabase-js，请先执行 npm install' }));
    return;
  }

  const supabase = createClient(url, key);
  const { data, error } = await supabase
    .from('name_history')
    .select('id, user_requirement, name_result, model_name, created_at')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ items: [], error: error.message }));
    return;
  }

  res.statusCode = 200;
  res.end(JSON.stringify({ items: data || [] }));
};
