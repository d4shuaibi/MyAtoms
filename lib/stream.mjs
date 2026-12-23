export function stepFrom(message) {
  if (message.tasks)
    return { label: "任务计划", detail: message.tasks.join("\n") };
  if (message.analysis) return { label: "分析需求", detail: message.analysis };
  if (message.design)
    return {
      label: "匹配设计系统",
      detail:
        message.design.product +
        " · " +
        message.design.style +
        " · " +
        message.design.palette.primary,
    };
  if (message.round)
    return { label: "请求模型", detail: "第 " + message.round + " 轮" };
  if (message.lookup) return { label: "检索设计库", detail: message.lookup };
  if (message.file) return { label: "写入文件", detail: message.file };
  if (message.review)
    return {
      label: "静态检查",
      detail: message.review.join(" · ") || "主色、焦点样式与响应式规则已找到",
      warning: !!message.review.length,
    };
  if (message.toolError)
    return { label: "工具反馈", detail: message.toolError, warning: true };
}
export async function readBuild(response, signal, onStep) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.error || "请求失败 HTTP " + response.status);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      buf += value || "";
      const lines = buf.split("\n");
      buf = done ? "" : lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.error) throw Error(msg.error);
        const step = stepFrom(msg);
        if (step) onStep(step, msg.file ? msg.content : undefined);
        if (msg.result) {
          const result = msg.result;
          if (!result.files?.["/App.tsx"] || !result.design)
            throw Error("缺少应用入口或设计方案");
          return result;
        }
      }
      if (done) throw Error("连接中断，请重试");
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
