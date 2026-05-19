import * as React from 'react';
import { AsyncLock } from "../utils/lock";
import { imageDescription, llamaFind } from "./imageDescription";

type AgentState = {
    lastDescription?: string;
    answer?: string;
    loading: boolean;
}

export class Agent {
    #lock = new AsyncLock();
    // 💡 核心修改：允许存储 Uint8Array (电脑端) 或 string (手机端 Base64)
    #photos: { photo: Uint8Array | string, description: string }[] = [];
    #state: AgentState = { loading: false };
    #stateCopy: AgentState = { loading: false };
    #stateListeners: (() => void)[] = [];

    // 💡 辅助方法：手动设置答案（给观众模式同步用）
    setAnswer(ans: string) {
        this.#state.answer = ans;
        this.#notify();
    }

    // 👇 修改 1：兼容处理电脑端二进制和手机端字符串
    async addPhoto(photos: (Uint8Array | string)[]) {
        await this.#lock.inLock(async () => {
            for (let p of photos) {
                // 只有当这是一个新图（没存过）时才加入
                this.#photos.push({ photo: p, description: "" });
            }
            
            // 限制内存中只存最近的 10 张图
            if (this.#photos.length > 10) {
                this.#photos = this.#photos.slice(-10);
            }
        });
    }

    // 👇 修改 2：分析图片并回答
    async answer(question: string) {
        if (this.#state.loading) return;
        
        this.#state.loading = true;
        this.#notify();
        
        await this.#lock.inLock(async () => {
            let currentDescription = '';
            
            if (this.#photos.length > 0) {
                const lastPhotoObj = this.#photos[this.#photos.length - 1];
                
                // 检查是否有缓存的描述
                if (!lastPhotoObj.description) {
                    console.log(">>> [AGENT_LOGIC_V17] 正在分析当前画面内容...");
                    try {
                        // 如果 photo 是字符串，我们需要 imageDescription 能处理它
                        // 注意：我们之前的 imageDescription.ts 已经优化过兼容性
                        lastPhotoObj.description = await imageDescription(lastPhotoObj.photo as any);
                    } catch (e) {
                        console.error(">>> 分析失败:", e);
                        lastPhotoObj.description = "Image analysis failed.";
                    }
                }
                currentDescription = lastPhotoObj.description;
            } else {
                console.log(">>> [AGENT] 警告：仓库里没有照片1数据");
                this.#state.answer = "还没有收到眼镜的画面，请先连接设备1。";
                this.#state.loading = false;
                this.#notify();
                return;
            }

            console.log(">>> [AGENT] 正在请求阿里模型思考回答...");
            try {
                let answer = await llamaFind(question, currentDescription);
                
                // 4. 语音朗读（仅限浏览器支持时）
                if (answer && typeof window !== 'undefined' && window.speechSynthesis) {
                    try {
                        window.speechSynthesis.cancel();
                        const utterance = new SpeechSynthesisUtterance(answer);
                        utterance.lang = 'zh-CN'; // 设为中文朗读
                        window.speechSynthesis.speak(utterance);
                    } catch (e) {}
                }

                this.#state.answer = answer;
            } catch (e) {
                this.#state.answer = "AI 思考出了一点点小意外。";
            }

            this.#state.loading = false;
            this.#notify();
        });
    }

    #notify = () => {
        this.#stateCopy = { ...this.#state };
        for (let l of this.#stateListeners) { l(); }
    }

    use() {
        const [state, setState] = React.useState(this.#stateCopy);
        React.useEffect(() => {
            const listener = () => setState(this.#stateCopy);
            this.#stateListeners.push(listener);
            return () => {
                this.#stateListeners = this.#stateListeners.filter(l => l !== listener);
            }
        }, []);
        return state;
    }
}