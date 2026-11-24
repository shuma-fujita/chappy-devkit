/**
 * Build the monitor's primary content as plain HTML.
 * This is intentional: iOS document previews can suppress JavaScript.
 * Inputs are separately validated by the dashboard refresher.
 */
const TITLES = Object.freeze({
  'file-scout/validation/benchmark-2026-11-22.md':'既知ファイル5件の取得',
  'file-scout/validation/benchmark-discovery-2026-11-22.md':'モック関連ファイル6件の探索',
  'file-scout/validation/benchmark-guide-2026-11-22.md':'建物エディター関連3件の探索',
});
const ROOT='https://github.com/shuma-fujita/chappy-devkit/blob/main/';
const esc = value => String(value).replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;',
})[c]);
const pct = (a,b) => a>0 ? Math.round((a-b)/a*1000)/10 : null;
const number = (value,metric) => metric==='time' ? (value/1000).toFixed(2)+'秒' : value+'回';
const comparable = c => c.same_commit===true && c.same_scope===true &&
  c.quality_checked===true && c.baseline.relevant_total>0 &&
  c.baseline.relevant_total===c.candidate.relevant_total &&
  c.candidate.relevant_found>=c.baseline.relevant_found &&
  c.candidate.errors<=c.baseline.errors;

function metricBlock(cases,metric){
  const heading = metric==='api'?'API操作回数':'処理時間';
  const description = metric==='api'
    ? '同じ取得対象のAPI操作を比べた検証値。実際の開発全体の生産性向上率ではありません。'
    : '各方式につき1回の処理時間。通信条件で変動するため、安定した高速化率とは区別します。';
  let html='<div class="metric-section"><h3>'+heading+'</h3>';
  for (const c of cases) {
    const a=metric==='api'?c.baseline.api_requests:c.baseline.elapsed_ms;
    const b=metric==='api'?c.candidate.api_requests:c.candidate.elapsed_ms;
    const delta=pct(a,b);
    const kind=delta===null?'same':delta>0?'better':delta<0?'worse':'same';
    const diff=delta===null?'比較不可':delta===0?'変化なし':Math.abs(delta).toFixed(1)+'% '+(delta>0?'削減':'増加');
    html+='<article class="compare"><div class="compare-head"><div><b>'+esc(TITLES[c.source]||'検証タスク')+
      '</b><span class="tag">'+(c.task_kind==='discovery'?'関連ファイル探索':'既知ファイル')+
      '</span></div><span class="delta '+kind+'">'+diff+'</span></div>';
    const max=Math.max(a,b,1);
    for(const pair of [['従来',a],['改善',b]]) {
      const name=pair[0],val=pair[1],width=(val/max*100).toFixed(1)+'%';
      html+='<div class="pair"><span class="which">'+name+'</span><div class="track"><div class="fill '+(name==='改善'?'after':'')+
        '" style="width:'+width+'"></div></div><span class="value">'+number(val,metric)+'</span></div>';
    }
    html+='</article>';
  }
  return html+'<p class="metric-note">'+description+'</p></div>';
}
function usageHistory(events){
  if(!events.length)return '<p class="empty">利用記録はまだありません。</p>';
  let html='';
  for(const e of [...events].reverse()){
    const method=e.kind==='node_file_scout_executed'?'Node版File Scoutの実行':
      e.kind==='connector_workflow_observed'?'GitHub連携の実利用 · 直接確認':'devkit手順の活用 · ユーザー報告';
    const details=[];
    if(e.api_requests!==undefined)details.push('API '+e.api_requests+'回');
    if(e.files_read!==undefined)details.push('ファイル '+e.files_read+'件');
    if(e.elapsed_ms!==undefined)details.push('処理 '+(e.elapsed_ms/1000).toFixed(2)+'秒');
    html+='<div class="history-item"><time>'+esc(e.date)+'</time><div><strong>'+esc(e.task)+
      '</strong><span class="method">'+method+'</span>'+
      (details.length?'<span class="usage-metric">'+esc(details.join(' ／ '))+'</span>':'')+
      '</div><a href="'+esc(ROOT+e.evidence)+'" target="_blank" rel="noreferrer">記録を見る</a></div>';
  }
  return html;
}

function renderNetEfficiency(efficiency){
  const items=efficiency.cases;
  const comparable=items.filter(item=>['net_faster','net_slower','net_equal'].includes(item.status));
  const totalSaved=comparable.reduce((n,item)=>n+item.net_time.saved_ms,0);
  const saved=comparable.length===0?'未算定':
    (totalSaved>=0?'':'−')+(Math.abs(totalSaved)/1000).toFixed(2)+'秒';
  const headline=comparable.length===0?'比較可能な実測 0件':
    '記録済みの比較 '+comparable.length+'件';
  let details='';
  for (const item of items) {
    const valid=['net_faster','net_slower','net_equal'].includes(item.status);
    const label=item.task_kind==='discovery'?'関連ファイル探索':
      item.task_kind==='known_files'?'既知ファイル':'その他の開発調査';
    const message=item.status==='quality_regression'?'取得漏れ・エラー悪化のため改善として扱わない':
      item.status==='overhead_unmeasured'?'計測・記録の追加コスト未測定':
      item.status==='not_comparable'?'比較条件が揃っていない':
      item.status==='net_faster'?'記録コストを差し引いて短縮':
      item.status==='net_slower'?'記録コストを含むと遅延':'差し引き時間は同じ';
    const cost=item.recording_overhead;
    const time=item.net_time;
    const text=valid ? '<span class="usage-metric">調査 '+(item.work_time.baseline_ms/1000).toFixed(2)+'秒 → '+
      (item.work_time.candidate_ms/1000).toFixed(2)+'秒 ｜ 追加計測・記録 '+(cost.baseline_ms/1000).toFixed(2)+'秒 → '+
      (cost.candidate_ms/1000).toFixed(2)+'秒 ｜ 正味 '+(time.baseline_ms/1000).toFixed(2)+'秒 → '+
      (time.candidate_ms/1000).toFixed(2)+'秒</span><span class="usage-metric">総API操作 '+
      item.net_api.baseline+'回 → '+item.net_api.candidate+'回（追加記録分込み）</span>' : '';
    details+='<div class="compare"><div class="compare-head"><div><b>'+esc(label)+' · '+esc(item.task_id)+
      '</b><span class="tag">'+esc(message)+'</span></div><span class="delta '+(item.status==='net_faster'?'better':item.status==='net_slower'?'worse':'same')+'">'+
      (valid ? (time.saved_ms>=0?'+':'−')+(Math.abs(time.saved_ms)/1000).toFixed(2)+'秒':'算定対象外')+
      '</span></div>'+text+'<div class="usage-metric"><a href="'+esc(ROOT+item.source)+
      '" target="_blank" rel="noreferrer">実測の根拠を見る</a></div></div>';
  }
  return '<section aria-label="記録コストを含む実効率"><div class="section-top"><div><h2>記録コスト込みの作業効率</h2>'+
    '<p class="hint">調査時間 ＋ 計測・記録時間。品質を落とした調査は改善として数えない</p></div></div>'+
    '<div class="panel"><div class="net-summary"><div><span class="tag">実測ケース</span>'+
    '<div class="number small-number">'+comparable.length+'件</div></div><div><span class="tag">正味の合計短縮</span>'+
    '<div class="number small-number">'+saved+'</div></div></div>'+
    (details || '<p class="empty">記録コストまで測った比較はまだありません。過去の検証3件は、調査だけの数値なのでここには加えていません。</p>')+
    '<p class="metric-note">同じ条件で測れた記録だけを表示。合計短縮は記録された作業分のみで、通常開発の平均改善率ではありません。</p></div></section>';
}

export function renderStaticView(measurements,usage,summary,efficiency){
  const cases=measurements.cases;
  const discovery=cases.filter(c=>c.task_kind==='discovery' && comparable(c) && c.baseline.api_requests>c.candidate.api_requests);
  const percentages=discovery.map(c=>pct(c.baseline.api_requests,c.candidate.api_requests));
  const range=percentages.length===0?'未算定':
    percentages.length===1?percentages[0].toFixed(1)+'%':
    Math.min(...percentages).toFixed(1)+'–'+Math.max(...percentages).toFixed(1)+'%';
  const api=summary.observed_api_requests;
  const subtitle=api.known_runs?'API操作 '+api.total+'回を計測（'+api.known_runs+'件）':'直接観測したワークフロー';
  return '<div class="cards" aria-label="利用状況">'+
    '<div class="card"><div class="eyebrow">File Scout 本体の実行</div><div class="number">'+summary.node_executions+
    ' 件</div><div class="sub">直接確認できたNode実行の件数</div></div>'+
    '<div class="card accent"><div class="eyebrow">GitHub連携の実利用</div><div class="number">'+summary.observed_connector_workflows+
    ' 件</div><div class="sub">'+subtitle+'</div></div>'+
    '<div class="card"><div class="eyebrow">別チャットからの利用報告</div><div class="number">'+summary.reported_guidance_uses+
    ' 件</div><div class="sub">報告と直接観測した利用は別集計</div></div>'+
    '<div class="card"><div class="eyebrow">探索でのAPI操作削減</div><div class="number unknown">'+range+
    '</div><div class="sub">検証'+discovery.length+'件。実開発全体の生産性向上は未算定</div></div></div>'+
    '<section aria-label="比較した作業"><div class="section-top"><div><h2>検証タスクの効率比較 <span class="mini-stat">（'+cases.length+
    '件）</span></h2><p class="hint">API操作回数と処理時間を両方表示</p></div></div><div class="panel">'+
    metricBlock(cases,'api')+metricBlock(cases,'time')+'</div></section>'+
    renderNetEfficiency(efficiency)+
    '<section aria-label="利用された記録"><div class="section-top"><div><h2>確認できた利用履歴</h2>'+
    '<p class="hint">比較検証と実際の利用記録は別集計</p></div></div><div class="panel"><div class="history">'+
    usageHistory(usage.events)+'</div></div></section>';
}
