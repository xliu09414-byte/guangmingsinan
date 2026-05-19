import { createClient } from '@supabase/supabase-js';
import { toBase64Image } from "../utils/base64";

// --- Supabase 配置 (保持不变) ---
const supabase = createClient(
    'https://cohkksnnkirdmwiwtrrd.supabase.co', 
    'sb_publishable_ip0YNeISzApLQDYf8QxjrQ_CuA6t94_'
);

async function getLiveKey() {
    try {
        const { data, error } = await supabase.from('key').select('value').eq('name', 'gemini_key').single();
        if (error || !data) {
            console.error(">>> [配置错误] 数据库里找不到阿里Key！");
            return null;
        }
        return data.value.trim();
    } catch (e) { return null; }
}

/**
 * 1. 描述图片 (使用阿里云 Qwen-VL-Plus)
 */
export async function imageDescription(src: Uint8Array): Promise<string> {
    const liveKey = await getLiveKey();
    if (!liveKey) return "Waiting for Alibaba Key...";

    try {
        let base64Image = toBase64Image(src);
        // 阿里要求 base64 必须带有 Data URL 前缀
        if (!base64Image.startsWith('data:')) {
            base64Image = `data:image/jpeg;base64,${base64Image}`;
        }

        console.log(">>> [QWEN_VL_PRO_V13] 正在通过阿里云分析图片...");

        const response = await fetch("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${liveKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: "qwen-vl-plus", // 对应你截图里的视觉理解大模型
                messages: [
                    {
                        role: "user",
                        content: [
                            { type: "text", text: "请用中文简短描述这张图的内容。" },
                            { type: "image_url", image_url: { url: base64Image } }
                        ]
                    }
                ]
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            console.error(">>> [阿里 API 报错]:", data);
            return `AI Error: ${data.error?.message || '请求失败'}`;
        }

        return data.choices?.[0]?.message?.content || "未能解析画面。";
    } catch (e) {
        return "网络异常，无法连接阿里。";
    }
}

/**
 * 2. 问答逻辑 (同样使用通义千问)
 */
export async function llamaFind(question: string, imagesDescription: string): Promise<string> {
    const liveKey = await getLiveKey();
    if (!liveKey) return "Key missing.";

    try {
        const response = await fetch("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${liveKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: "qwen-plus", // 文本对话使用 Qwen-Plus 极速版
                messages: [{ 
                    role: 'user', 
                    content: `你是一个幽默的智能导盲无人机，你的主人是刘鑫阳，你的核心任务是描述图片并准确回答问题，但在对话中可以自然融入轻幽默——比如偶尔用个比喻、自嘲一下、或带点温和的吐槽。根据眼镜拍到的画面描述：${imagesDescription}。请用中文回答用户的问题：${question}。回答要精简。` 
                }]
            })
        });
        const data = await response.json();
        return data.choices?.[0]?.message?.content || "我还没想好...";
    } catch (e) { return "对话服务异常。"; }
}

export const openAIFind = llamaFind;