import * as React from 'react';
import { SafeAreaView, StyleSheet, View, Text, Pressable, useWindowDimensions, ScrollView } from 'react-native';
import { RoundButton } from './components/RoundButton';
import { Theme } from './components/theme';
import { useDevice } from '../modules/useDevice';
import { DeviceView } from './DeviceView';

export const Main = React.memo(() => {
    const { width, height } = useWindowDimensions();
    const isMobile = width < height;
    const [device, connectDevice] = useDevice();
    const [isObserver, setIsObserver] = React.useState(false);
    const [activeVideo, setActiveVideo] = React.useState<string | null>(null);
    
    // 控制技术看板的显示
    const [showInfo, setShowInfo] = React.useState(false);

    const getUrl = (filename: string) => {
        return window.location.pathname.includes('openglass-web') ? `/openglass-web/${filename}` : `./${filename}`;
    };

    // --- 1. 视频演示界面 ---
    if (activeVideo) {
        return (
            <SafeAreaView style={styles.videoContainer}>
                <View style={{ width: '95%', alignItems: 'center' }}>
                    <Text style={styles.videoHeader}>{activeVideo === 'demo.mp4' ? "功能演示" : "项目介绍"}</Text>
                    <video key={activeVideo} src={getUrl(activeVideo)} style={styles.videoPlayer} autoPlay loop muted playsInline controls />
                    <Pressable onPress={() => setActiveVideo(null)} style={({ pressed }) => [styles.redOutlineBtn, { marginTop: 30, width: 150 }, pressed && styles.redBtnFilled]}>
                        {({ pressed }) => <Text style={[styles.btnText, pressed && styles.textWhite]}>返回菜单</Text>}
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    // --- 2. 💡 “思维觉醒”技术看板界面 ---
    if (showInfo) {
        return (
            <SafeAreaView style={styles.container}>
                <ScrollView contentContainerStyle={styles.infoScroll}>
                    <Text style={styles.infoTitle}>核心技术架构</Text>
                    <Text style={styles.infoText}>• 前端：React Native Web (Expo) 全平台适配</Text>
                    <Text style={styles.infoText}>• AI：阿里云通义千问 Qwen-VL-Plus (直连模式)</Text>
                    <Text style={styles.infoText}>• 云端：Supabase Realtime (WebSocket 实时同步)</Text>
                    <Text style={styles.infoText}>• 加速：字节跳动国内全线路 CDN 镜像</Text>

                    <Text style={[styles.infoTitle, {marginTop: 30}]}>开发背后的故事</Text>
                    
                    {/* 👇 这里替换成了你感性且硬核的开发心得 */}
                    <Text style={styles.storyText}>
                        开发这个‘光明司南’，其实我挺享受中间那种被各种报错反复摩擦的感觉。
                        {"\n\n"}
                        尤其是调 AI 的话，代码改了几十遍，模型名换了又换，结果不是 401 就是 404，感觉整个人掉进了死循环。后来我突然反应过来，可能根本不是代码逻辑的问题，也许是自己一直在钻牛角尖。
                        {"\n\n"}
                        我当时就想，既然这条死路走不通，那我就换个方法，跳出代码层面去思考。我尝试问 AI 能不能换个国产大模型，结果通过 Supabase 动态加载 Key 的方案一下就跑通了。
                        {"\n\n"}
                        包括解决手机端加载慢、黑屏等问题时也是一样。这种推翻原来的固有思维，重新思考问题、解决问题，最后把东西搞出来，真的比写代码本身更有成就感。
                    </Text>

                    <View style={styles.contactBox}>
                        <Text style={styles.contactTitle}>联系开发者</Text>
                        <Text style={styles.contactText}>微信号 / 手机: lxy15860363672</Text>
                    </View>

                    <Pressable onPress={() => setShowInfo(false)} style={({ pressed }) => [styles.redOutlineBtn, pressed && styles.redBtnFilled]}>
                        {({ pressed }) => <Text style={[styles.btnText, pressed && styles.textWhite]}>返回主页</Text>}
                    </Pressable>
                </ScrollView>
            </SafeAreaView>
        );
    }

    // --- 3. 主首页界面 ---
    return (
        <SafeAreaView style={styles.container}>
            {!device && !isObserver ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <Text style={styles.mainTitle}>光明司南</Text>
                    <Text style={styles.subTitle}>无人机智能导盲杖</Text>
                    
                    <View style={{ marginBottom: 20 }}>
                        <RoundButton title="连接设备 (播主模式)" action={connectDevice} />
                    </View>

                    <View style={styles.buttonContainer}>
                        <Pressable onPress={() => setIsObserver(true)} style={({ pressed }) => [styles.redOutlineBtn, pressed && styles.redBtnFilled]}>
                            {({ pressed }) => <Text style={[styles.btnText, pressed && styles.textWhite]}>📺 远程观测 (同步模式)</Text>}
                        </Pressable>

                        <Pressable onPress={() => setShowInfo(true)} style={({ pressed }) => [styles.redOutlineBtn, {borderColor: '#4CAF50'}, pressed && {backgroundColor:'#4CAF50'}]}>
                            {({ pressed }) => <Text style={[{color:'#4CAF50', fontWeight:'bold'}, pressed && styles.textWhite]}>🚀 核心架构与思维攻坚</Text>}
                        </Pressable>

                        <Pressable onPress={() => setActiveVideo('demo.mp4')} style={({ pressed }) => [styles.redOutlineBtn, pressed && styles.redBtnFilled]}>
                            {({ pressed }) => <Text style={[styles.btnText, pressed && styles.textWhite]}>🎬 功能演示</Text>}
                        </Pressable>

                        <Pressable onPress={() => setActiveVideo('intro.mp4')} style={({ pressed }) => [styles.redOutlineBtn, pressed && styles.redBtnFilled]}>
                            {({ pressed }) => <Text style={[styles.btnText, pressed && styles.textWhite]}>📖 项目介绍</Text>}
                        </Pressable>
                    </View>
                </View>
            ) : (
                <DeviceView device={device || undefined} />
            )}
        </SafeAreaView>
    );
});

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
    mainTitle: { color: '#fff', fontSize: 42, fontWeight: '900', letterSpacing: 5 },
    subTitle: { color: '#FF0000', fontSize: 14, fontWeight: 'bold', marginBottom: 40, letterSpacing: 2 },
    buttonContainer: { marginTop: 10, width: '85%', alignItems: 'center' },
    redOutlineBtn: { width: '100%', marginVertical: 6, paddingVertical: 15, borderRadius: 8, borderWidth: 1, borderColor: '#FF0000', alignItems: 'center', justifyContent: 'center' },
    redBtnFilled: { backgroundColor: '#FF0000' },
    btnText: { color: '#FF0000', fontWeight: 'bold', fontSize: 16 },
    textWhite: { color: '#FFFFFF' },
    videoContainer: { flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' },
    videoHeader: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
    videoPlayer: { width: '100%', borderRadius: 15, border: '1px solid #FF0000' },
    // 看板样式
    infoScroll: { padding: 30, paddingTop: 60 },
    infoTitle: { color: '#FF0000', fontSize: 24, fontWeight: 'bold', marginBottom: 20, borderLeftWidth: 4, borderLeftColor: '#FF0000', paddingLeft: 10 },
    infoText: { color: '#888', fontSize: 15, lineHeight: 24, marginBottom: 5 },
    // 💡 故事文本样式：更有阅读感
    storyText: { color: '#eee', fontSize: 16, lineHeight: 28, marginTop: 10, fontStyle: 'italic' },
    contactBox: { marginTop: 40, marginBottom: 40, padding: 20, backgroundColor: '#111', borderRadius: 10, borderWidth: 1, borderColor: '#333' },
    contactTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
    contactText: { color: '#4CAF50', fontSize: 20, fontWeight: 'bold' }
});