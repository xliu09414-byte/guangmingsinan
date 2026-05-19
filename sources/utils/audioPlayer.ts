// sources/utils/audioPlayer.ts

const muLawToPcmMap = new Int16Array(256);
for (let i = 0; i < 256; i++) {
    let sign = (i & 0x80) ? -1 : 1;
    let exponent = (i >> 4) & 0x07;
    let mantissa = (i & 0x0F);
    let sample = ((mantissa << 1) + 33) << (12 - exponent);
    muLawToPcmMap[i] = sign * (0x2000 - sample);
}

export class AudioStreamPlayer {
    audioContext: AudioContext | null = null;
    nextStartTime: number = 0;
    
    // 录音相关变量
    isRecording: boolean = false;
    recordedChunks: Int16Array[] = [];

    constructor() {
        if (typeof window !== 'undefined') {
            const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
            if (AudioContextClass) {
                this.audioContext = new AudioContext();
            }
        }
    }

    processChunk(data: Uint8Array) {
        if (!this.audioContext) return;

        // 1. 解码
        const pcmData = new Int16Array(data.length);
        for (let i = 0; i < data.length; i++) {
            pcmData[i] = muLawToPcmMap[~data[i] & 0xff];
        }

        // 2. 播放 (让你能听到)
        this.playPcmChunk(pcmData);

        // 3. 录音 (如果你按下了录音键)
        if (this.isRecording) {
            this.recordedChunks.push(pcmData);
        }
    }

    playPcmChunk(pcmData: Int16Array) {
        if (!this.audioContext) return;
        const buffer = this.audioContext.createBuffer(1, pcmData.length, 8000);
        const channelData = buffer.getChannelData(0);
        for (let i = 0; i < pcmData.length; i++) {
            channelData[i] = pcmData[i] / 32768.0;
        }
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioContext.destination);
        const currentTime = this.audioContext.currentTime;
        if (this.nextStartTime < currentTime) this.nextStartTime = currentTime;
        source.start(this.nextStartTime);
        this.nextStartTime += buffer.duration;
    }
    
    resume() {
        if (this.audioContext?.state === 'suspended') {
            this.audioContext.resume();
        }
    }

    // --- 新增：录音控制 ---

    startRecording() {
        this.recordedChunks = [];
        this.isRecording = true;
        console.log("开始录制 ESP32 音频...");
    }

    stopRecording(): Blob | null {
        this.isRecording = false;
        if (this.recordedChunks.length === 0) return null;

        console.log("录制结束，正在打包...");
        // 1. 合并所有片段
        let totalLength = 0;
        this.recordedChunks.forEach(chunk => totalLength += chunk.length);
        const combinedPcm = new Int16Array(totalLength);
        let offset = 0;
        this.recordedChunks.forEach(chunk => {
            combinedPcm.set(chunk, offset);
            offset += chunk.length;
        });

        // 2. 转换成 WAV 文件 (Add WAV Header)
        return this.encodeWAV(combinedPcm);
    }

    // 简单的 WAV 编码器
    encodeWAV(samples: Int16Array) {
        const buffer = new ArrayBuffer(44 + samples.length * 2);
        const view = new DataView(buffer);

        // RIFF chunk descriptor
        this.writeString(view, 0, 'RIFF');
        view.setUint32(4, 36 + samples.length * 2, true);
        this.writeString(view, 8, 'WAVE');
        // fmt sub-chunk
        this.writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM
        view.setUint16(22, 1, true); // Mono
        view.setUint32(24, 8000, true); // Sample Rate (8kHz)
        view.setUint32(28, 8000 * 2, true); // Byte Rate
        view.setUint16(32, 2, true); // Block Align
        view.setUint16(34, 16, true); // Bits per sample
        // data sub-chunk
        this.writeString(view, 36, 'data');
        view.setUint32(40, samples.length * 2, true);

        // Write PCM samples
        let offset = 44;
        for (let i = 0; i < samples.length; i++) {
            view.setInt16(offset, samples[i], true);
            offset += 2;
        }

        return new Blob([view], { type: 'audio/wav' });
    }

    writeString(view: DataView, offset: number, string: string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }
}