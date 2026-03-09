// 症状数据
const symptoms = [
    '头痛', '发烧', '咳嗽', '乏力', '胸闷',
    '腹痛', '恶心', '头晕', '失眠', '焦虑',
    '食欲不振', '关节疼痛', '呼吸困难', '皮疹', '腹泻'
];

// 添加事件监听器
document.addEventListener('DOMContentLoaded', function() {
    initSymptoms();
    document.getElementById('sendButton').addEventListener('click', sendMessage);
    document.getElementById('userInput').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') sendMessage();
    });
    initVoiceInput();
    initImageUpload();
    initHospitalButton();
    setTimeout(() => {
        const messagesDiv = document.getElementById('chatMessages');
        if(messageDiv.children.length === 0){
           addMessage('您好！我是您的银发族AI智能管家，您的AI健康助手——小银。请问有什么可以帮助您的？', 'bot');
        }
    }, 500);
});

function initSymptoms() {
    const grid = document.getElementById('symptomsGrid');
    symptoms.forEach(symptom => {
        const tag = document.createElement('div');
        tag.className = 'symptom-tag';
        tag.textContent = symptom;
        tag.addEventListener('click', () => toggleSymptom(tag));
        grid.appendChild(tag);
    });
}

function toggleSymptom(element) {
    element.classList.toggle('active');
    if (element.classList.contains('active')) {
        element.style.transform = 'scale(0.95)';
        setTimeout(() => element.style.transform = '', 150);
    }
}

function getChatHistory() {
    const messages = document.querySelectorAll('#chatMessages .message');
    const history = [];
    messages.forEach(msg => {
        const bubble = msg.querySelector('.bubble');
        if (bubble) {
            const role = msg.classList.contains('user-message') ? 'user' : 'assistant';
            if (bubble.textContent.includes('您好！我是赛博医生')) return;
            history.push({ role, content: bubble.textContent });
        }
    });
    return history.slice(-6);
}

async function sendMessage() {
    const input = document.getElementById('userInput');
    const message = input.value.trim();
    if (!message) return;
    
    addMessage(message, 'user');
    input.value = '';
    
    const selectedSymptoms = Array.from(document.querySelectorAll('.symptom-tag.active'))
        .map(tag => tag.textContent);
    
    showLoading(true);
    
    try {
        const response = await fetch('/api/chat/message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message,
                symptoms: selectedSymptoms,
                history: getChatHistory()
            })
        });
        const data = await response.json();
        if (data.success) {
            addMessage(data.reply, 'bot');
        } else {
            addMessage(data.fallback || '服务暂时不可用，请稍后重试', 'bot');
        }
    } catch (error) {
        addMessage('网络连接失败，请检查网络后重试', 'bot');
        console.error(error);
    } finally {
        showLoading(false);
        scrollToBottom();
    }
}

// 增强版 addMessage：支持文本和图片（用于预览）
function addMessage(content, sender, imageUrl = null) {
    const messagesDiv = document.getElementById('chatMessages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message`;
    
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    
    if (imageUrl) {
        // 如果是图片预览
        const img = document.createElement('img');
        img.src = imageUrl;
        img.style.maxWidth = '200px';
        img.style.maxHeight = '200px';
        img.style.borderRadius = '10px';
        bubble.appendChild(img);
    } else if (typeof content === 'string') {
        // 文本内容安全处理
        if (content.includes('\n')) {
            const lines = content.split('\n');
            lines.forEach(line => {
                const lineDiv = document.createElement('div');
                if (line.trim().startsWith('http')) {
                    const a = document.createElement('a');
                    a.href = line.trim();
                    a.target = '_blank';
                    a.textContent = line.trim();
                    lineDiv.appendChild(a);
                } else {
                    lineDiv.textContent = line;
                }
                bubble.appendChild(lineDiv);
            });
        } else {
            bubble.textContent = content;
        }
    }
    
    messageDiv.appendChild(bubble);
    messagesDiv.appendChild(messageDiv);
    scrollToBottom();
}

function showLoading(show) {
    const loadingEl = document.getElementById('loading');
    if (loadingEl) loadingEl.classList.toggle('active', show);
}

function scrollToBottom() {
    const messagesDiv = document.getElementById('chatMessages');
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// ========== 图像上传功能 ==========
function initImageUpload() {
    const inputArea = document.querySelector('.input-area');
    const imageUploadBtn = document.createElement('button');
    imageUploadBtn.innerHTML = '<i class="fas fa-camera"></i>';
    imageUploadBtn.className = 'action-button image-btn';
    imageUploadBtn.style.cssText = `
        width: 56px;
        height: 56px;
        border: none;
        background: linear-gradient(135deg, #4facfe, #00f2fe);
        color: white;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        transition: all 0.3s ease;
        flex-shrink: 0;
        box-shadow: 0 6px 20px rgba(79, 172, 254, 0.4);
        margin-right: 10px;
    `;
    
    imageUploadBtn.onclick = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (file) await uploadImage(file);
        };
        input.click();
    };
    
    inputArea.insertBefore(imageUploadBtn, document.getElementById('userInput'));
}

async function uploadImage(file) {
    // 显示预览（使用 FileReader）
    const reader = new FileReader();
    reader.onload = (e) => {
        // 在用户消息中显示图片缩略图
        addMessage(null, 'user', e.target.result);
    };
    reader.readAsDataURL(file);
    
    showLoading(true);
    
    const formData = new FormData();
    formData.append('image', file);
    
    try {
        const response = await fetch('/api/upload/image', {
            method: 'POST',
            body: formData
        });
        const data = await response.json();
        if (data.success) {
            addMessage(data.explanation, 'bot');
        } else {
            addMessage('图片分析失败：' + (data.error || '请稍后重试'), 'bot');
        }
    } catch (error) {
        addMessage('图片上传失败，请检查网络', 'bot');
        console.error(error);
    } finally {
        showLoading(false);
    }
}

// ========== 语音输入功能 ==========
let mediaRecorder = null;
let audioChunks = [];

async function startVoiceInput(dialect = 'mandarin') {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        
        const micBtn = document.querySelector('.mic-button');
        if (micBtn) {
            micBtn.style.backgroundColor = '#ff4444';
            micBtn.innerHTML = '<i class="fas fa-stop"></i>';
            micBtn.onclick = stopVoiceInput;
        }
        
        mediaRecorder.ondataavailable = event => audioChunks.push(event.data);
        
        mediaRecorder.onstop = async () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' }); // 使用 webm 格式
            addMessage('🎤 正在识别语音...', 'user');
            showLoading(true);
            
            try {
                const formData = new FormData();
                formData.append('audio', audioBlob, 'recording.webm');
                formData.append('dialect', dialect);
                
                const response = await fetch('/api/voice/recognize', {
                    method: 'POST',
                    body: formData
                });
                const data = await response.json();
                
                if (data.success) {
                    const recognizedText = data.optimized || data.original;
                    document.getElementById('userInput').value = recognizedText;
                    addMessage(`🎤 语音识别: "${recognizedText}"`, 'bot');
                    setTimeout(() => sendMessage(), 500);
                } else {
                    addMessage('语音识别失败，请重试', 'bot');
                }
            } catch (error) {
                console.error(error);
                addMessage('语音识别服务暂时不可用', 'bot');
            } finally {
                showLoading(false);
                resetMicButton();
            }
            stream.getTracks().forEach(track => track.stop());
        };
        
        mediaRecorder.start();
        setTimeout(() => {
            if (mediaRecorder && mediaRecorder.state === 'recording') stopVoiceInput();
        }, 10000);
        
    } catch (error) {
        console.error(error);
        alert('无法访问麦克风，请检查权限设置');
        resetMicButton();
    }
}

function stopVoiceInput() {
    if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
}

function resetMicButton() {
    const micBtn = document.querySelector('.mic-button');
    if (micBtn) {
        micBtn.style.backgroundColor = '';
        micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        micBtn.onclick = showDialectSelector;
    }
}

function showDialectSelector() {
    const selector = document.createElement('div');
    selector.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: white;
        padding: 20px;
        border-radius: 20px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.2);
        z-index: 1000;
        width: 250px;
    `;
    
    selector.innerHTML = `
        <h3 style="margin-bottom: 15px; text-align: center;">选择方言</h3>
        <div style="display: flex; flex-direction: column; gap: 10px;">
            <button class="dialect-btn" data-dialect="mandarin">普通话</button>
            <button class="dialect-btn" data-dialect="cantonese">粤语</button>
            <button class="dialect-btn" data-dialect="sichuan">四川话</button>
            <button class="dialect-btn" data-dialect="henan">河南话</button>
            <button class="dialect-btn cancel" style="background: #f0f0f0; color: #666;">取消</button>
        </div>
    `;
    
    document.body.appendChild(selector);
    
    const overlay = document.createElement('div');
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
        z-index: 999;
    `;
    document.body.appendChild(overlay);
    
    selector.querySelectorAll('.dialect-btn').forEach(btn => {
        btn.onclick = () => {
            const dialect = btn.dataset.dialect;
            if (dialect) startVoiceInput(dialect);
            selector.remove();
            overlay.remove();
        };
    });
}

function initVoiceInput() {
    const input = document.getElementById('userInput');
    const micBtn = document.createElement('button');
    micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    micBtn.className = 'mic-button action-button';
    micBtn.style.cssText = `
        width: 56px;
        height: 56px;
        border: none;
        background: linear-gradient(135deg, #ff6b6b, #ff8e8e);
        color: white;
        border-radius: 50%;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
        transition: all 0.3s ease;
        flex-shrink: 0;
        box-shadow: 0 6px 20px rgba(255, 107, 107, 0.4);
        margin-left: 10px;
    `;
    
    micBtn.onclick = showDialectSelector;
    input.parentNode.insertBefore(micBtn, input.nextSibling);
}

// ========== 附近医院功能 ==========
function initHospitalButton() {
    const header = document.querySelector('.header');
    if (!header) {
        console.error('未找到 .header 元素，附近医院按钮无法添加');
        return;
    }
    const hospitalBtn = document.createElement('button');
    hospitalBtn.innerHTML = '<i class="fas fa-hospital"></i> 附近医院';
    hospitalBtn.className = 'hospital-btn';
    hospitalBtn.style.cssText = `
        background: linear-gradient(135deg, #43e97b, #38f9d7);
        border: none;
        color: white;
        padding: 12px 24px;
        border-radius: 30px;
        font-size: 16px;
        font-weight: 600;
        margin-top: 15px;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(67, 233, 123, 0.4);
        transition: all 0.3s ease;
        width: 100%;
        max-width: 200px;
    `;
    
    hospitalBtn.onclick = findNearbyHospitals;
    header.appendChild(hospitalBtn);
}

async function findNearbyHospitals() {
    if (!navigator.geolocation) {
        alert('您的浏览器不支持地理位置功能');
        return;
    }
    
    addMessage('🔍 正在查找附近的医院...', 'user');
    showLoading(true);
    
    // 添加定位选项
    const options = {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
    };
    
    navigator.geolocation.getCurrentPosition(async (position) => {
        const { latitude, longitude } = position.coords;
        console.log('获取到位置:', latitude, longitude);
        
        try {
            const response = await fetch('/api/location/nearby-hospitals', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ latitude, longitude })
            });
            const data = await response.json();
            console.log('医院查询结果:', data);
            
            if (data.success) {
                if (data.hospitals && data.hospitals.length > 0) {
                    showHospitalsList(data.hospitals);
                } else {
                    addMessage('附近未找到医院信息，您可以尝试扩大搜索范围', 'bot');
                }
            } else {
                addMessage('获取附近医院信息失败：' + (data.error || '请稍后重试'), 'bot');
            }
        } catch (error) {
            console.error('请求失败:', error);
            addMessage('获取附近医院信息失败，请检查网络', 'bot');
        } finally {
            showLoading(false);
        }
    }, (error) => {
        let msg = '无法获取您的位置信息';
        if (error.code === 1) msg = '请允许定位权限以查找附近医院';
        else if (error.code === 2) msg = '位置信息不可用';
        else if (error.code === 3) msg = '定位超时，请重试';
        console.error('定位错误:', error);
        addMessage(msg, 'bot');
        showLoading(false);
    }, options);
}

function showHospitalsList(hospitals) {
    let message = '🏥 附近的医院：\n\n';
    hospitals.forEach((h, i) => {
        message += `${i+1}. ${h.name}\n`;
        message += `   📍 距离: ${(h.distance/1000).toFixed(1)}公里\n`;
        message += `   📞 电话: ${h.tel || '暂无'}\n`;
        message += `   🏠 地址: ${h.address}\n\n`;
    });
    message += '⚠️ 建议提前电话确认就诊信息';
    addMessage(message, 'bot');
}

// 移动端手势支持
let touchStartY = 0;
document.addEventListener('touchstart', (e) => {
    touchStartY = e.changedTouches[0].screenY;
});
document.addEventListener('touchend', (e) => {
    const touchEndY = e.changedTouches[0].screenY;
    if (touchEndY - touchStartY > 100 && document.activeElement !== document.getElementById('userInput')) {
        document.activeElement.blur();
    }
});

window.addEventListener('resize', () => {
    if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
        window.scrollTo(0, 0);
    }
});

window.addEventListener('error', (e) => console.error('全局错误:', e.error));
window.addEventListener('offline', () => addMessage('⚠️ 网络已断开，请检查连接', 'bot'));
window.addEventListener('online', () => addMessage('📶 网络已恢复', 'bot'));