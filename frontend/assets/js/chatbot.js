function initJaldiChatbot() {
    if (document.getElementById('chatbotWindow')) return; // Prevent double injection

    // 1. Inject Chatbot Styles
    const style = document.createElement('style');
    style.innerHTML = `
        .chatbot-widget { position: fixed; bottom: 25px; right: 25px; z-index: 9999; font-family: 'Poppins', sans-serif; }
        .chatbot-toggle { width: 60px; height: 60px; border-radius: 50%; background: #f97316; color: white; border: none; box-shadow: 0 4px 15px rgba(249, 115, 22, 0.4); font-size: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: transform 0.3s ease; }
        .chatbot-toggle:hover { transform: scale(1.1); }
        .chatbot-window { display: none; width: 360px; height: 500px; background: white; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,0.2); flex-direction: column; overflow: hidden; position: absolute; bottom: 80px; right: 0; border: 1px solid #e2e8f0; }
        .chatbot-window.active { display: flex; animation: slideUpChat 0.3s ease forwards; }
        .chatbot-header { background: #f97316; color: white; padding: 16px 20px; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
        .chatbot-close { background: none; border: none; color: white; font-size: 28px; cursor: pointer; padding: 0; line-height: 1; }
        .chatbot-body { flex: 1; padding: 20px; overflow-y: auto; background: #f8fafc; display: flex; flex-direction: column; gap: 12px; scroll-behavior: smooth; }
        .chat-bubble { max-width: 85%; padding: 12px 16px; border-radius: 16px; font-size: 14px; line-height: 1.5; word-wrap: break-word; }
        .chat-bubble.user { background: #f97316; color: white; align-self: flex-end; border-bottom-right-radius: 4px; }
        .chat-bubble.bot { background: white; color: #1e293b; align-self: flex-start; border-bottom-left-radius: 4px; border: 1px solid #e2e8f0; box-shadow: 0 2px 5px rgba(0,0,0,0.02); }
        .chatbot-input { padding: 15px; background: white; border-top: 1px solid #e2e8f0; display: flex; gap: 10px; align-items: center; }
        .chatbot-input input { flex: 1; padding: 12px 16px; border: 1px solid #cbd5e1; border-radius: 24px; outline: none; font-size: 14px; background: #f8fafc; transition: all 0.2s; }
        .chatbot-input input:focus { border-color: #f97316; background: white; }
        .chatbot-input button { background: #f97316; color: white; border: none; width: 44px; height: 44px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background 0.2s; font-size: 18px; flex-shrink: 0; }
        .chatbot-input button:hover { background: #ea580c; }
        .chat-loading { display: flex; gap: 5px; padding: 6px 4px; }
        .chat-loading span { width: 8px; height: 8px; background: #94a3b8; border-radius: 50%; animation: chatBounce 1.4s infinite ease-in-out both; }
        .chat-loading span:nth-child(1) { animation-delay: -0.32s; }
        .chat-loading span:nth-child(2) { animation-delay: -0.16s; }
        @keyframes slideUpChat { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes chatBounce { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1); } }
        @media (max-width: 480px) { .chatbot-window { width: calc(100vw - 40px); bottom: 90px; right: -5px; height: 60vh; } }
    `;
    document.head.appendChild(style);

    // 2. Inject Chatbot HTML
    const widget = document.createElement('div');
    widget.className = 'chatbot-widget';
    widget.innerHTML = `
        <div class="chatbot-window" id="chatbotWindow">
            <div class="chatbot-header">
                <div style="display:flex; align-items:center; gap:8px;">
                    <i class="bi bi-robot fs-5"></i> Jaldi AI Assistant
                </div>
                <button class="chatbot-close" onclick="toggleChatbot()">&times;</button>
            </div>
            <div class="chatbot-body" id="chatbotBody">
                <div class="chat-bubble bot">Hello! I am Jaldi AI. I can help you find flights, suggest holiday packages, and manage your budget. Where are we going?</div>
            </div>
            <form class="chatbot-input" id="chatbotForm">
                <input type="text" id="chatbotInput" placeholder="Type your message..." autocomplete="off">
                <button type="submit"><i class="bi bi-send-fill"></i></button>
            </form>
        </div>
        <button class="chatbot-toggle" onclick="toggleChatbot()">
            <i class="bi bi-chat-dots-fill"></i>
        </button>
    `;
    document.body.appendChild(widget);

    // 3. Setup Logic
    window.toggleChatbot = function(forceOpen = false) {
        const win = document.getElementById('chatbotWindow');
        if (forceOpen === true) {
            win.classList.add('active');
        } else {
            win.classList.toggle('active');
        }
        if (win.classList.contains('active')) {
            document.getElementById('chatbotInput').focus();
        }
    };

    const form = document.getElementById('chatbotForm');
    const input = document.getElementById('chatbotInput');
    const body = document.getElementById('chatbotBody');

    function appendMessage(text, sender, isHtml = false) {
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble ' + sender;
        if (isHtml) {
            bubble.innerHTML = text;
        } else {
            bubble.textContent = text;
        }
        body.appendChild(bubble);
        body.scrollTop = body.scrollHeight;
        return bubble;
    }

    let isWaitingForBot = false;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isWaitingForBot) return; // Prevent multiple requests spam
        
        const message = input.value.trim();
        if (!message) return;

        isWaitingForBot = true;
        appendMessage(message, 'user');
        input.value = '';
        
        const loadingBubble = appendMessage('<div class="chat-loading"><span></span><span></span><span></span></div>', 'bot', true);

        try {
            let payload;
            // Use the global API helper if available, otherwise native fetch
            if (window.API) {
                payload = await API.request('/search/ai/chat', {
                    method: 'POST',
                    body: JSON.stringify({ message })
                });
            } else {
                const res = await fetch('/api/search/ai/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message })
                });
                payload = await res.json();
            }
            loadingBubble.remove();
            const reply = payload.reply || 'Sorry, I could not reach the AI service right now.';
            appendMessage(reply.replace(/\n/g, '<br>'), 'bot', true);
        } catch (error) {
            loadingBubble.remove();
            appendMessage('Error: ' + (error.message || 'Connection failed.'), 'bot');
    } finally {
        isWaitingForBot = false;
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initJaldiChatbot);
} else {
    initJaldiChatbot();
}