const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
const jwt = require('jsonwebtoken'); // 新增：用于生成智谱 JWT
const dotenv = require('dotenv');
const path = require('path');
const coordtransform = require('coordtransform'); // 新增：坐标转换

dotenv.config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ========== 智谱 AI - Bearer Token方式（更简单） ==========
async function callZhipuAI(message, symptoms, history) {
    const API_KEY = process.env.ZHIPU_API_KEY; // 现在存完整的API Key

    if (!API_KEY) {
        console.error('缺少智谱API密钥');
        return null;
    }

    try {
        console.log('调用智谱API，消息:', message);
        
        const systemPrompt = `你是一个专业的AI医疗助手，名叫"小银"。请基于用户的症状描述提供专业的医疗建议。注意：
1. 回答要专业、准确、易懂
2. 对于紧急情况要明确提醒就医
3. 给出具体的建议和注意事项
4. 语气要温和、有同理心
5. 回答要简洁明了，适合移动端阅读`;

        const messages = [{ role: 'system', content: systemPrompt }];
        if (history && history.length > 0) messages.push(...history);
        messages.push({ role: 'user', content: message });

        // 使用Bearer Token认证（最简单）
        const response = await axios.post(
            'https://open.bigmodel.cn/api/paas/v4/chat/completions',
            {
                model: 'glm-4-flash', // 免费模型
                messages,
                temperature: 0.7,
                max_tokens: 800,
                top_p: 0.7,
                request_id: `req_${Date.now()}`
            },
            {
                headers: {
                    'Authorization': `Bearer ${API_KEY}`, // 注意加 Bearer 前缀
                    'Content-Type': 'application/json'
                },
                timeout: 30000
            }
        );

        if (response.data?.choices?.[0]?.message?.content) {
            return response.data.choices[0].message.content;
        } else {
            console.error('智谱API返回格式异常:', response.data);
            return null;
        }
    } catch (error) {
        console.error('智谱API详细错误:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
        });
        return null;
    }
}

// ========== 百度图像识别 ==========
async function baiduImageRecognition(imageBuffer) {
    const API_KEY = process.env.BAIDU_IMAGE_API_KEY;
    const SECRET_KEY = process.env.BAIDU_IMAGE_SECRET_KEY;

    if (!API_KEY || !SECRET_KEY) {
        return { success: false, error: '百度图像识别未配置' };
    }

    try {
        const tokenRes = await axios.get('https://aip.baidubce.com/oauth/2.0/token', {
            params: {
                grant_type: 'client_credentials',
                client_id: API_KEY,
                client_secret: SECRET_KEY
            }
        });
        const accessToken = tokenRes.data.access_token;

        const imageBase64 = imageBuffer.toString('base64');
        const response = await axios.post(
            'https://aip.baidubce.com/rest/2.0/image-classify/v2/advanced_general',
            `image=${encodeURIComponent(imageBase64)}`,
            {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                params: { access_token: accessToken }
            }
        );

        const results = response.data.result || [];
        let explanation = '🔍 图片分析结果：\n\n';
        if (results.length > 0) {
            explanation += '识别到的物体：\n';
            results.slice(0, 5).forEach((item, idx) => {
                explanation += `${idx + 1}. ${item.keyword} (置信度: ${(item.score * 100).toFixed(1)}%)\n`;
            });
            explanation += '\n💡 医疗建议：\n';
            const medicalKeywords = ['药', '胶囊', '片剂', '注射器', '体温计', '血压计'];
            const hasMedical = results.some(item =>
                medicalKeywords.some(keyword => item.keyword.includes(keyword))
            );
            if (hasMedical) {
                explanation += '检测到可能与医疗相关的物品。请注意：\n';
                explanation += '• 药物使用请遵医嘱\n';
                explanation += '• 医疗设备请正确使用\n';
                explanation += '• 如有不适请及时就医\n';
            } else {
                explanation += '如需医疗咨询，请描述您的具体症状。\n';
            }
        } else {
            explanation += '未能识别出图片中的物体。\n';
        }
        return { success: true, explanation };
    } catch (error) {
        console.error('百度图像识别错误:', error);
        return { success: false, error: error.message };
    }
}

// ========== 百度语音识别（保留但可能需要音频格式转换） ==========
async function baiduVoiceRecognition(audioBuffer) {
    const API_KEY = process.env.BAIDU_VOICE_API_KEY;
    const SECRET_KEY = process.env.BAIDU_VOICE_SECRET_KEY;

    if (!API_KEY || !SECRET_KEY) {
        return { success: false, error: '百度语音未配置' };
    }

    try {
        const tokenRes = await axios.get('https://aip.baidubce.com/oauth/2.0/token', {
            params: {
                grant_type: 'client_credentials',
                client_id: API_KEY,
                client_secret: SECRET_KEY
            }
        });
        const accessToken = tokenRes.data.access_token;

        const audioBase64 = audioBuffer.toString('base64');
        const response = await axios.post(
            'https://vop.baidu.com/server_api',
            {
                format: 'pcm',
                rate: 16000,
                channel: 1,
                cuid: 'cyber-doctor',
                token: accessToken,
                speech: audioBase64,
                len: audioBuffer.length
            },
            { timeout: 15000 }
        );

        if (response.data.err_no === 0) {
            return { success: true, result: response.data.result[0] };
        } else {
            return { success: false, error: response.data.err_msg };
        }
    } catch (error) {
        console.error('百度语音识别错误:', error);
        return { success: false, error: error.message };
    }
}

// ========== 科大讯飞语音识别（简化） ==========
async function xunfeiVoiceRecognition(audioBuffer, dialect = 'mandarin') {
    const APP_ID = process.env.XF_APP_ID;
    const API_KEY = process.env.XF_API_KEY;
    const API_SECRET = process.env.XF_API_SECRET;

    if (!APP_ID || !API_KEY || !API_SECRET) {
        return { success: false, error: '讯飞未配置' };
    }

    const dialectMap = {
        'mandarin': 'zh_cn',
        'cantonese': 'cantonese',
        'sichuan': 'sichuan',
        'henan': 'henan'
    };

    try {
        const curTime = Math.floor(Date.now() / 1000).toString();
        const paramBase64 = Buffer.from(JSON.stringify({
            language: dialectMap[dialect] || 'zh_cn',
            accent: dialect
        })).toString('base64');

        // 讯飞签名：MD5(API_KEY + curTime + paramBase64) 转为小写
        const checkSum = require('crypto').createHash('md5')
            .update(API_KEY + curTime + paramBase64)
            .digest('hex');

        const formData = new FormData();
        formData.append('audio', audioBuffer, { filename: 'audio.pcm', contentType: 'audio/pcm' });

        const response = await axios.post('https://api.xfyun.cn/v1/service/v1/iat', formData, {
            headers: {
                ...formData.getHeaders(),
                'X-Appid': APP_ID,
                'X-CurTime': curTime,
                'X-Param': paramBase64,
                'X-CheckSum': checkSum
            },
            timeout: 20000
        });

        if (response.data.code === 0) {
            return { success: true, text: response.data.data };
        } else {
            return { success: false, error: response.data.message };
        }
    } catch (error) {
        console.error('讯飞语音识别错误:', error);
        return { success: false, error: error.message };
    }
}

// ========== 高德地图医院查询 ==========
async function amapNearbyHospitals(latitude, longitude) {
    const AMAP_KEY = process.env.AMAP_KEY;

    if (!AMAP_KEY) {
        console.error('高德地图未配置');
        return { success: false, error: '高德地图未配置' };
    }

    try {
        // 坐标转换：WGS84 -> GCJ-02
        const gcj02 = coordtransform.wgs84togcj02(longitude, latitude);
        const location = `${gcj02[0]},${gcj02[1]}`;
        
        console.log('请求参数:', { location, AMAP_KEY });

        const response = await axios.get('https://restapi.amap.com/v3/place/around', {
            params: {
                key: AMAP_KEY,
                location,
                keywords: '医院',
                types: '090100',
                radius: 5000,
                offset: 10,
                page: 1,
                extensions: 'all'
            },
            timeout: 10000
        });

        console.log('高德API返回:', JSON.stringify(response.data, null, 2));

        if (response.data.status === '1' && response.data.pois) {
            if (response.data.pois.length === 0) {
                console.log('附近没有找到医院');
                return { success: true, hospitals: [] };
            }
            
            const hospitals = response.data.pois.map(poi => ({
                name: poi.name,
                address: poi.address,
                tel: poi.tel || '暂无',
                distance: parseFloat(poi.distance),
                location: poi.location
            })).sort((a, b) => a.distance - b.distance);
            
            return { success: true, hospitals };
        } else {
            console.error('高德查询失败:', response.data.info);
            return { success: false, error: response.data.info || '查询失败' };
        }
    } catch (error) {
        console.error('高德地图API错误:', error);
        return { success: false, error: error.message };
    }
}

// ========== API路由 ==========

// 聊天接口
app.post('/api/chat/message', async (req, res) => {
    const { message, symptoms, history } = req.body;
    const reply = await callZhipuAI(message, symptoms, history);
    if (reply) {
        res.json({ success: true, reply });
    } else {
        const fallbackReplies = [
            "感谢您的描述。根据您提供的信息，我建议您多休息、多喝水。如果症状持续，请及时就医。",
            "我理解您的担忧。建议您先观察症状变化，必要时可以到附近医院就诊。",
            "感谢您的咨询。由于医疗咨询的复杂性，建议您如果症状严重，请立即就医。",
            "根据您的描述，这可能是常见的不适症状。建议您保持良好作息，如症状加重请及时就医。"
        ];
        const randomReply = fallbackReplies[Math.floor(Math.random() * fallbackReplies.length)];
        res.json({ success: false, fallback: randomReply, reply: randomReply });
    }
});

// 图片上传识别
app.post('/api/upload/image', upload.single('image'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: '没有上传图片' });
    }
    const result = await baiduImageRecognition(req.file.buffer);
    res.json(result);
});

// 语音识别
app.post('/api/voice/recognize', upload.single('audio'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, error: '没有上传音频' });
    }

    const dialect = req.body.dialect || 'mandarin';
    
    const baiduResult = await baiduVoiceRecognition(req.file.buffer);
    if (baiduResult.success) {
        return res.json({ success: true, original: baiduResult.result, optimized: baiduResult.result });
    }

    const xunfeiResult = await xunfeiVoiceRecognition(req.file.buffer, dialect);
    if (xunfeiResult.success) {
        return res.json({ success: true, original: xunfeiResult.text, optimized: xunfeiResult.text });
    }

    res.json({ success: false, error: '语音识别失败' });
});

// 附近医院查询
app.post('/api/location/nearby-hospitals', async (req, res) => {
    const { latitude, longitude } = req.body;
    if (!latitude || !longitude) {
        return res.status(400).json({ success: false, error: '缺少位置信息' });
    }
    const result = await amapNearbyHospitals(latitude, longitude);
    res.json(result);
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`银发族AI智能管家服务器运行在 http://localhost:${PORT}`);
});