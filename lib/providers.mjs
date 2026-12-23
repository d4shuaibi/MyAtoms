// Server only. Keep credentials and service URLs out of the public catalog.
function providers(env) {
  const workspace = env.QWEN_WORKSPACE_ID?.trim() || "";
  const region = env.QWEN_REGION?.trim() || "cn-beijing";
  const valid =
    /^[a-z0-9][a-z0-9-]{0,62}$/i.test(workspace) &&
    ["cn-beijing", "ap-southeast-1", "us-east-1", "ap-northeast-1"].includes(
      region,
    );
  const host = valid
    ? workspace + "." + region + ".maas.aliyuncs.com"
    : workspace
      ? ""
      : region === "cn-beijing"
        ? "dashscope.aliyuncs.com"
        : region === "ap-southeast-1"
          ? "dashscope-intl.aliyuncs.com"
          : "";
  const base =
    env.QWEN_BASE_URL?.trim().replace(/\/+$/, "") ||
    (host ? "https://" + host + "/compatible-mode/v1" : "");
  const allowed = host && base === "https://" + host + "/compatible-mode/v1";
  return [
    {
      id: "qwen",
      model: env.QWEN_MODEL?.trim() || "qwen3.6-plus",
      key: env.QWEN_API_KEY?.trim() || env.DASHSCOPE_API_KEY?.trim(),
      keyName: "QWEN_API_KEY 或 DASHSCOPE_API_KEY",
      url: allowed ? base + "/chat/completions" : "",
    },
    {
      id: "deepseek",
      model: env.DEEPSEEK_MODEL?.trim() || "deepseek-v4-pro",
      key: env.DEEPSEEK_API_KEY?.trim(),
      keyName: "DEEPSEEK_API_KEY",
      url: "https://api.deepseek.com/chat/completions",
    },
    {
      id: "openai",
      model: env.OPENAI_MODEL?.trim() || "gpt-5.4-mini",
      key: env.OPENAI_API_KEY?.trim(),
      keyName: "OPENAI_API_KEY",
      url: "https://api.openai.com/v1/responses",
    },
  ];
}
export function catalog(env = process.env) {
  return {
    preferred: env.AI_PROVIDER?.trim() || "qwen",
    providers: providers(env).map(({ id, model, key, url }) => ({
      id,
      model,
      enabled: !!(key && url),
    })),
  };
}
export function resolveProvider(id, env = process.env) {
  const target = id === undefined ? catalog(env).preferred : id;
  const config = providers(env).find((p) => p.id === target);
  if (!config) return { error: "模型服务商无效", status: 400 };
  if (!config.key) return { error: "请配置 " + config.keyName, status: 503 };
  if (!config.url)
    return {
      error: "请检查 QWEN_BASE_URL、QWEN_WORKSPACE_ID 和 QWEN_REGION",
      status: 503,
    };
  return { config };
}
function replayArgs(raw) {
  // Some endpoints reject a whole conversation if a past call contained invalid JSON.
  try {
    const args = JSON.parse(raw);
    if (args && typeof args === "object" && !Array.isArray(args)) return raw;
  } catch {}
  return "{}";
}
function chatBody({ id, model }, payload) {
  const messages = [
    {
      role: "system",
      content:
        payload.instructions +
        " Respond only with tool calls. Call finish with a summary when done.",
    },
  ];
  for (const item of payload.input) {
    if (item.type === "function_call") {
      if (messages.at(-1).role !== "assistant")
        messages.push({ role: "assistant", content: "", tool_calls: [] });
      messages.at(-1).tool_calls.push({
        id: item.call_id,
        type: "function",
        function: { name: item.name, arguments: replayArgs(item.arguments) },
      });
    } else if (item.type === "function_call_output") {
      messages.push({
        role: "tool",
        tool_call_id: item.call_id,
        content: item.output,
      });
    } else messages.push(item);
  }
  return {
    model,
    messages,
    tools: payload.tools.map(({ name, description, parameters }) => ({
      type: "function",
      function: { name, description, parameters },
    })),
    tool_choice:
      id === "deepseek" &&
      payload.tools.length === 1 &&
      payload.tools[0].name === "finish"
        ? { type: "function", function: { name: "finish" } }
        : "auto",
    max_tokens: payload.max_output_tokens,
    ...(id === "qwen"
      ? { enable_thinking: false }
      : { thinking: { type: "disabled" } }),
  };
}
export function createCaller(config, signal, emit = () => {}) {
  const { id, model, url, key } = config;
  let retried = false;
  return async (payload) => {
    const responses = id === "openai";
    const body = responses
      ? { ...payload, model, store: false }
      : chatBody(config, payload);
    const request = () =>
      fetch(url, {
        method: "POST",
        signal,
        redirect: "error",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    let res = await request();
    if (!retried && [502, 503, 504].includes(res.status)) {
      retried = true;
      emit({ toolError: model + " 暂时不可用，正在重试一次" });
      await res.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 600));
      signal.throwIfAborted();
      res = await request();
    }
    if (!res.ok) {
      const hint =
        {
          402: "，请检查账户余额",
          429: "，请求过于频繁，请稍后重试",
          403: "，请检查模型权限",
          400: "，请检查模型参数或缩短上下文",
        }[res.status] || "";
      throw Error(model + " 请求失败 HTTP " + res.status + hint);
    }
    const json = await res.json().catch(() => {
      throw Error(model + " 响应格式错误");
    });
    if (responses) return json;
    const choice = json?.choices?.[0];
    if (
      !choice?.message ||
      !["stop", "tool_calls"].includes(choice.finish_reason)
    )
      throw Error(model + " 生成中断，请简化需求后重试");
    const output = (choice.message.tool_calls || []).map((c) => {
      if (
        typeof c.id !== "string" ||
        !c.id ||
        typeof c.function?.name !== "string"
      )
        throw Error(model + " 工具调用格式错误");
      return {
        type: "function_call",
        call_id: c.id,
        name: c.function.name,
        arguments:
          typeof c.function.arguments === "object"
            ? JSON.stringify(c.function.arguments)
            : c.function.arguments,
      };
    });
    return { status: "completed", output };
  };
}
