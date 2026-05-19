import * as React from 'react';
import { ActivityIndicator, Image, ScrollView, Text, TextInput, View, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { rotateImage } from '../modules/imaging';
import { toBase64Image } from '../utils/base64';
import { Agent } from '../agent/Agent';

const supabase = createClient('https://cohkksnnkirdmwiwtrrd.supabase.co', 'sb_publishable_ip0YNeISzApLQDYf8QxjrQ_CuA6t94_');

// --- 💡 3D 组件：全平台通用版本 ---
const Drone3D = () => {
    // 自动识别 GitHub 路径
    const modelUrl = "./robot.glb";

    return (
        <View style={styles.threeDContainer}>
            {/* @ts-ignore */}
            <model-viewer
                src={modelUrl}
                ar              // 💡 开启手机 AR 模式
                ar-modes="webxr scene-viewer quick-look"
                camera-controls // 允许手指旋转缩放
                autoplay        // 播放 Blender 动画
                auto-rotate     // 闲置时自动旋转
                shadow-intensity="0" // 移动端禁用阴影提高流畅度
                loading="eager" // 强制优先下载
                style={{ width: '100%', height: '100%', backgroundColor: '#050505' }}
            >
                {/* 💡 只有手机端会看到的 AR 按钮 */}
                <button slot="ar-button" style={styles.arBtn}>
                    👋 在现实中查看 AR
                </button>
            </model-viewer>
        </View>
    );
};

export const DeviceView = React.memo((props: { device?: BluetoothRemoteGATTServer }) => {
    const { width, height } = useWindowDimensions();
    const isMobile = width < height;
    
    const [localPhotos, setLocalPhotos] = React.useState<Uint8Array[]>([]);
    const [remotePhoto, setRemotePhoto] = React.useState<string | null>(null);
    const [displayAnswer, setDisplayAnswer] = React.useState("Ready...");
    
    const agent = React.useMemo(() => new Agent(), []);
    const agentState = agent.use();
    const [inputText, setInputText] = React.useState('');

    // 同步照片给 AI
    React.useEffect(() => {
        if (props.device && localPhotos.length > 0) agent.addPhoto(localPhotos); 
        if (!props.device && remotePhoto) agent.addPhoto([remotePhoto] as any); 
    }, [localPhotos, remotePhoto]);

    // 蓝牙接收 (播主端)
    React.useEffect(() => {
        if (!props.device || !navigator.bluetooth) return;
        let photoBuffer = new Uint8Array(0);
        (async () => {
            try {
                const service = await props.device!.getPrimaryService('19B10000-E8F2-537E-4F6C-D104768A1214'.toLowerCase());
                const photoChar = await service.getCharacteristic('19b10005-e8f2-537e-4f6c-d104768a1214');
                await photoChar.startNotifications();
                photoChar.addEventListener('characteristicvaluechanged', (e: any) => {
                    const array = new Uint8Array(e.target.value.buffer);
                    if (array[0] === 0xff && array[1] === 0xff) {
                        if (photoBuffer.length > 0) {
                            rotateImage(photoBuffer, '270').then((rotated) => {
                                setLocalPhotos([rotated]);
                                const b64 = toBase64Image(rotated);
                                supabase.from('openglass_sync').insert([{ type: 'photo', content: b64 }]).then();
                            });
                        }
                        photoBuffer = new Uint8Array(0);
                    } else {
                        const chunk = array.slice(2);
                        const combined = new Uint8Array(photoBuffer.length + chunk.length);
                        combined.set(photoBuffer); combined.set(chunk, photoBuffer.length);
                        photoBuffer = combined;
                    }
                });
                const controlChar = await service.getCharacteristic('19b10006-e8f2-537e-4f6c-d104768a1214');
                await controlChar.writeValue(new Uint8Array([0x05]));
            } catch (e) {}
        })();
    }, [props.device]);

    // 云端同步监听 (观众端)
    React.useEffect(() => {
        const channel = supabase.channel('sync').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'openglass_sync' }, payload => {
            const data = payload.new;
            if (!props.device) {
                if (data.type === 'photo') setRemotePhoto(data.content.startsWith('data:') ? data.content : `data:image/jpeg;base64,${data.content}`);
                if (data.type === 'answer') setDisplayAnswer(data.content);
            }
            if (props.device && data.type === 'viewer_question') agent.answer(data.content);
        }).subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [props.device]);

    // 同步回复
    React.useEffect(() => {
        if (props.device && agentState.answer) {
            setDisplayAnswer(agentState.answer);
            supabase.from('openglass_sync').insert([{ type: 'answer', content: agentState.answer }]).then();
        }
    }, [agentState.answer]);

    const handleSend = () => {
        if (!inputText.trim()) return;
        props.device ? agent.answer(inputText) : supabase.from('openglass_sync').insert([{ type: 'viewer_question', content: inputText }]).then();
        setInputText('');
    };

    return (
        <View style={styles.container}>
            <View style={[styles.mainArea, { flexDirection: isMobile ? 'column' : 'row' }]}>
                {/* 视角展示 + 3D 模型 */}
                <View style={[styles.visualBox, isMobile ? { height: height * 0.45 } : { flex: 1.5 }]}>
                    <Text style={styles.tag}>{props.device ? "🔴 LIVE" : "📺 SYNC"}</Text>
                    {(props.device ? localPhotos[0] : remotePhoto) ? (
                        <Image style={styles.img} source={{ uri: props.device ? toBase64Image(localPhotos[0]) : (remotePhoto as string) }} />
                    ) : (
                        <View style={styles.placeholder}><ActivityIndicator color="#4CAF50" /><Text style={{color:'#444', marginTop:10}}>等待画面数据...</Text></View>
                    )}
                    {/* ✅ 无论是谁，下方都显示 3D 模型 */}
                    <Drone3D />
                </View>

                {/* 交互展示 */}
                <View style={styles.chatBox}>
                    <Text style={styles.sidebarTitle}>AI Assistant</Text>
                    <ScrollView style={styles.scroll}>
                        <Text style={styles.chatText}>{displayAnswer}</Text>
                        {agentState.loading && <ActivityIndicator color="#4CAF50" />}
                    </ScrollView>
                    <View style={styles.inputRow}>
                        <TextInput style={styles.input} placeholder='提问...' value={inputText} onChangeText={setInputText} placeholderTextColor="#555" onSubmitEditing={handleSend} />
                        <TouchableOpacity onPress={handleSend} style={styles.send}><Text style={{color:'#fff', fontWeight:'bold'}}>发送</Text></TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    mainArea: { flex: 1 },
    visualBox: { padding: 10, backgroundColor: '#050505', justifyContent: 'center' },
    tag: { position: 'absolute', top: 15, left: 15, color: '#4CAF50', fontSize: 10, fontWeight: 'bold', zIndex: 10 },
    img: { width: '100%', height: '180px', borderRadius: 12, resizeMode: 'contain', marginBottom: 10 },
    placeholder: { height: 180, justifyContent: 'center', alignItems: 'center' },
    chatBox: { flex: 1, backgroundColor: '#111', padding: 15 },
    sidebarTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 10 },
    scroll: { flex: 1, backgroundColor: '#1a1a1a', borderRadius: 10, padding: 15 },
    chatText: { color: '#eee', fontSize: 16, lineHeight: 26 },
    inputRow: { flexDirection: 'row', marginTop: 10 },
    input: { flex: 1, backgroundColor: '#222', color: '#fff', padding: 15, borderRadius: 10, marginRight: 10, fontSize: 16 },
    send: { backgroundColor: '#2196F3', paddingHorizontal: 25, justifyContent: 'center', borderRadius: 10 },
    threeDContainer: { flex: 1, borderRadius: 15, backgroundColor: '#080808', overflow: 'hidden', minHeight: 250 },
    arBtn: { backgroundColor: '#4CAF50', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '20px', position: 'absolute', bottom: '20px', right: '20px', fontWeight: 'bold' }
});