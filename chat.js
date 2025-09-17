// chat.js - Enhanced version with upgraded features
// This file is now a complete, cohesive script with improved functionality.

import { GoogleGenerativeAI } from "https://esm.run/@google/generative-ai";

// ===========================================================================
//  SECURITY WARNING:
//  This method of hardcoding the API key in a client-side file is not secure.
//  For production applications, the API key must be kept on a backend server.
// ===========================================================================
const API_KEY = "AIzaSyCxJmmEK2pSNk8brrVXB76TH9QSFA6wo3k";
const MODEL_NAME = "gemini-1.5-flash-latest";

const genAI = new GoogleGenerativeAI(API_KEY);

// DOM Elements
const chatContainer = document.getElementById('chatContainer');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');
const typingIndicator = document.getElementById('typingIndicator');
const notificationContainer = document.getElementById('notificationContainer');
const chatHistoryList = document.getElementById('chat-history-list');
const newChatBtn = document.getElementById('new-chat-btn');
const imageUpload = document.getElementById('imageUpload');
const micButton = document.getElementById('micButton');
const voiceToggle = document.getElementById('voiceToggle');
const userProfileHeader = document.getElementById('userProfileHeader');
const userProfileName = document.getElementById('userProfileName');
const headerUsername = document.getElementById('headerUsername');
const userMenu = document.getElementById('userMenu');
const signOutBtn = document.getElementById('signOutBtn');
const chatForm = document.getElementById('chat-form');

// State Variables
let isLoading = false;
let currentUser = null;
let currentConversationId = null;
let chatHistory = {};
let uploadedImage = null;
let recognition = null; // Variable for SpeechRecognition
let chatSession = null; // Gemini ChatSession for memory
let isVoiceEnabled = JSON.parse(localStorage.getItem('voiceEnabled') || 'false');
let currentSpeechUtterance = null;
let voiceSettings = JSON.parse(localStorage.getItem('voiceSettings') || '{"rate": 1, "pitch": 1, "voice": null}');
let isComposing = false; // For IME composition events

// --- Core Functions ---

function initializeChat() {
    const storedUser = localStorage.getItem('currentUser');
    if (!storedUser) {
        window.location.href = 'auth.html';
        return;
    }

    currentUser = JSON.parse(storedUser);
    
    userProfileName.textContent = currentUser.username;
    if (headerUsername) {
        headerUsername.textContent = currentUser.username;
    }

    // Initialize voice settings
    updateVoiceToggleState();
    initializeVoiceSettings();

    loadChatHistory();
    showNotification(`Welcome, ${currentUser.username}!`, 'success');

    if (Object.keys(chatHistory).length === 0) {
        startNewConversation();
    } else {
        const lastConvId = Object.keys(chatHistory).sort((a, b) => b - a)[0];
        loadConversation(lastConvId);
    }
    setupSpeechRecognition();
    setupMessageInputHandlers();
    createParticleField();
}

function loadChatHistory() {
    const history = localStorage.getItem(`chatHistory_${currentUser.username}`);
    chatHistory = history ? JSON.parse(history) : {};
    renderChatHistoryList();
}

function saveChatHistory() {
    localStorage.setItem(`chatHistory_${currentUser.username}`, JSON.stringify(chatHistory));
}

function startNewConversation() {
    const newId = Date.now().toString();
    chatHistory[newId] = [
        {"sender": "assistant", "text": "Hello! I'm your AI assistant powered by Google's Gemini. How can I help you today?"}
    ];
    currentConversationId = newId;
    chatContainer.innerHTML = '';
    
    chatSession = genAI.getGenerativeModel({ model: MODEL_NAME }).startChat({
        history: [],
    });
    
    appendMessage('ai', 'Hello! I\'m your AI assistant powered by Google\'s Gemini. How can I help you today?');
    
    saveChatHistory();
    renderChatHistoryList();
    showNotification('New chat started.', 'info');
}

function loadConversation(convId) {
    if (!chatHistory[convId]) {
        console.error('Conversation not found:', convId);
        return;
    }
    
    // Stop any ongoing speech
    stopCurrentSpeech();
    
    currentConversationId = convId;
    chatContainer.innerHTML = '';
    
    const historyForAPI = chatHistory[convId].filter((msg, index) => index > 0);
    const cleanedHistory = historyForAPI.map(msg => ({
        role: msg.sender === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
    })).filter(msg => msg.parts[0].text);
    
    chatSession = genAI.getGenerativeModel({ model: MODEL_NAME }).startChat({
        history: cleanedHistory,
    });
    
    chatHistory[convId].forEach(msg => {
        if (msg && msg.text) {
            appendMessage(msg.sender, msg.text, true, msg.image);
        }
    });
    renderChatHistoryList();
}

async function sendMessage() {
    const userMessage = messageInput.value.trim();
    if (!userMessage && !uploadedImage || isLoading) {
        if (!userMessage && !uploadedImage) {
            showNotification('Please enter a message or upload an image.', 'warning');
        }
        return;
    }

    // Stop any ongoing speech when sending a new message
    stopCurrentSpeech();

    if (userMessage) {
        appendMessage('user', userMessage);
    }
    if (uploadedImage) {
        appendMessage('user', 'Image uploaded.', true, uploadedImage);
    }

    const payload = [];
    if (userMessage) {
        payload.push({ text: userMessage });
    }
    if (uploadedImage) {
        payload.push({ inlineData: uploadedImage });
    }

    chatHistory[currentConversationId].push({ sender: 'user', text: userMessage, image: uploadedImage });
    saveChatHistory();

    messageInput.value = '';
    uploadedImage = null;
    clearImageUpload();
    autoResize(messageInput);

    setLoading(true);
    showTypingIndicator(true);

    try {
        const result = await chatSession.sendMessageStream(payload);
        let botReply = '';

        for await (const chunk of result.stream) {
            const chunkText = await chunk.text();
            botReply += chunkText;
        }

        if (botReply) {
            appendMessage('ai', botReply);
            chatHistory[currentConversationId].push({ sender: 'ai', text: botReply });
            saveChatHistory();
        } else {
            showNotification('No response received from the AI.', 'warning');
            appendMessage('ai', 'Sorry, I am unable to provide a response at this time.');
        }
    } catch (error) {
        console.error('Chat error:', error);
        showNotification('Sorry, an error occurred while connecting to the AI. Please try again.', 'error');
        appendMessage('ai', 'Sorry, an error occurred while connecting to the AI.');
    } finally {
        setLoading(false);
        showTypingIndicator(false);
    }
}

// --- Enhanced UI Helper Functions ---

function appendMessage(sender, text, isFromHistory = false, image = null) {
    const messageElement = document.createElement('div');
    messageElement.classList.add(sender === 'user' ? 'user-message' : 'ai-message');
    if (isFromHistory) {
        messageElement.style.animation = 'none';
    }

    const avatar = document.createElement('div');
    avatar.classList.add(sender === 'user' ? 'user-avatar' : 'ai-avatar');

    const content = document.createElement('div');
    content.classList.add('message-content');
    
    const textNode = document.createElement('div');
    textNode.classList.add('message-text');
    const formattedText = text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, `<code class="inline-code">$1</code>`)
        .replace(/```([\s\S]*?)```/g, '<pre><code class="code-block">$1</code></pre>')
        .replace(/\n/g, '<br>');
    textNode.innerHTML = formattedText;
    content.appendChild(textNode);

    // Add message actions for AI messages
    if (sender === 'ai') {
        const actionsContainer = document.createElement('div');
        actionsContainer.classList.add('message-actions');
        
        // Read aloud button
        const readAloudBtn = document.createElement('button');
        readAloudBtn.classList.add('message-action-btn', 'read-aloud-btn');
        readAloudBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
        readAloudBtn.title = 'Read aloud';
        readAloudBtn.addEventListener('click', () => toggleReadAloud(text, readAloudBtn));
        
        // Copy button
        const copyBtn = document.createElement('button');
        copyBtn.classList.add('message-action-btn', 'copy-btn');
        copyBtn.innerHTML = '<i class="fas fa-copy"></i>';
        copyBtn.title = 'Copy message';
        copyBtn.addEventListener('click', () => copyMessage(text, copyBtn));
        
        actionsContainer.appendChild(readAloudBtn);
        actionsContainer.appendChild(copyBtn);
        content.appendChild(actionsContainer);
    }

    if (image) {
        const imgElement = document.createElement('img');
        imgElement.src = `data:${image.mimeType};base64,${image.data}`;
        imgElement.alt = 'User uploaded image';
        imgElement.classList.add('uploaded-image');
        content.appendChild(imgElement);
    }
    
    if (sender === 'user') {
        messageElement.appendChild(content);
        messageElement.appendChild(avatar);
    } else {
        messageElement.appendChild(avatar);
        messageElement.appendChild(content);
    }
    
    chatContainer.appendChild(messageElement);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    // Auto read-aloud for new AI messages if enabled
    if (sender === 'ai' && isVoiceEnabled && !isFromHistory) {
        setTimeout(() => readAloudMessage(text), 500); // Small delay for better UX
    }
}

function renderChatHistoryList() {
    chatHistoryList.innerHTML = '';
    const conversationIds = Object.keys(chatHistory);
    conversationIds.sort((a, b) => b - a);

    conversationIds.forEach(id => {
        const conversation = chatHistory[id];
        const lastUserMessage = conversation.find(msg => msg.sender === 'user');
        const title = lastUserMessage ? lastUserMessage.text.substring(0, 30) + '...' : 'New Chat';
        
        const listItem = document.createElement('li');
        listItem.classList.add('chat-history-item');
        if (id === currentConversationId) {
            listItem.classList.add('active');
        }
        listItem.dataset.convId = id;
        
        listItem.innerHTML = `
            <div class="chat-history-content">
                <span class="chat-history-title">${title}</span>
                <span class="chat-history-time">${formatTime(parseInt(id))}</span>
            </div>
            <button class="delete-chat-btn" title="Delete chat">
                <i class="fas fa-trash"></i>
            </button>
        `;
        
        listItem.querySelector('.chat-history-content').addEventListener('click', () => loadConversation(id));
        listItem.querySelector('.delete-chat-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteConversation(id);
        });
        
        chatHistoryList.appendChild(listItem);
    });
}

function showTypingIndicator(show) {
    if (show) {
        typingIndicator.classList.add('active');
        chatContainer.scrollTop = chatContainer.scrollHeight;
    } else {
        typingIndicator.classList.remove('active');
    }
}

function setLoading(loading) {
    isLoading = loading;
    messageInput.disabled = loading;
    sendButton.disabled = loading;
    micButton.disabled = loading;
    
    if (loading) {
        messageInput.placeholder = 'AI is thinking...';
        sendButton.classList.add('loading');
    } else {
        messageInput.placeholder = 'Enter your message... (Shift+Enter for new line)';
        sendButton.classList.remove('loading');
    }
}

function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notificationContainer.appendChild(notification);
    
    setTimeout(() => { notification.classList.add('show'); }, 10);
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 400);
    }, 3000);
}

function autoResize(textarea) {
    textarea.style.height = 'auto';
    const newHeight = Math.min(textarea.scrollHeight, 140);
    textarea.style.height = newHeight + 'px';
}

// --- Enhanced Voice and Speech Functions ---

function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = 'en-US';
        recognition.interimResults = true;

        micButton.addEventListener('click', () => {
            if (isLoading) return;
            
            if (micButton.classList.contains('listening')) {
                recognition.stop();
            } else {
                startListening();
            }
        });

        recognition.onstart = () => {
            micButton.classList.add('listening');
            showNotification('Listening...', 'info');
        };

        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            messageInput.value = transcript;
            autoResize(messageInput);
            
            if (event.results[0].isFinal) {
                // Auto-send after voice input (optional)
                setTimeout(() => sendMessage(), 1000);
            }
        };

        recognition.onend = () => {
            micButton.classList.remove('listening');
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            micButton.classList.remove('listening');
            showNotification(`Voice input failed: ${event.error}`, 'error');
        };
    } else {
        micButton.style.display = 'none';
        console.warn('Web Speech API is not supported in this browser.');
    }
}

function initializeVoiceSettings() {
    // Load available voices
    function loadVoices() {
        const voices = speechSynthesis.getVoices();
        if (voices.length > 0 && !voiceSettings.voice) {
            // Try to find a good default voice
            const preferredVoice = voices.find(voice => 
                voice.lang.startsWith('en') && voice.name.includes('Neural')) ||
                voices.find(voice => voice.lang.startsWith('en')) ||
                voices[0];
            
            if (preferredVoice) {
                voiceSettings.voice = preferredVoice.name;
                localStorage.setItem('voiceSettings', JSON.stringify(voiceSettings));
            }
        }
    }

    // Load voices when they become available
    if (speechSynthesis.getVoices().length > 0) {
        loadVoices();
    } else {
        speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }
}

function toggleReadAloud(text, button) {
    if (currentSpeechUtterance && !currentSpeechUtterance.ended) {
        stopCurrentSpeech();
        button.innerHTML = '<i class="fas fa-volume-up"></i>';
        button.classList.remove('speaking');
    } else {
        readAloudMessage(text);
        button.innerHTML = '<i class="fas fa-stop"></i>';
        button.classList.add('speaking');
        
        // Reset button when speech ends
        if (currentSpeechUtterance) {
            currentSpeechUtterance.onend = () => {
                button.innerHTML = '<i class="fas fa-volume-up"></i>';
                button.classList.remove('speaking');
            };
        }
    }
}

function readAloudMessage(text) {
    stopCurrentSpeech();
    
    if (!text || text.trim() === '') return;
    
    currentSpeechUtterance = new SpeechSynthesisUtterance(text);
    
    // Apply voice settings
    currentSpeechUtterance.rate = voiceSettings.rate;
    currentSpeechUtterance.pitch = voiceSettings.pitch;
    
    if (voiceSettings.voice) {
        const voices = speechSynthesis.getVoices();
        const selectedVoice = voices.find(voice => voice.name === voiceSettings.voice);
        if (selectedVoice) {
            currentSpeechUtterance.voice = selectedVoice;
        }
    }
    
    currentSpeechUtterance.onend = () => {
        currentSpeechUtterance = null;
        // Update all speaking buttons
        document.querySelectorAll('.read-aloud-btn.speaking').forEach(btn => {
            btn.innerHTML = '<i class="fas fa-volume-up"></i>';
            btn.classList.remove('speaking');
        });
    };
    
    currentSpeechUtterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        showNotification('Text-to-speech failed', 'error');
    };
    
    speechSynthesis.speak(currentSpeechUtterance);
}

function stopCurrentSpeech() {
    if (currentSpeechUtterance) {
        speechSynthesis.cancel();
        currentSpeechUtterance = null;
        
        // Reset all speaking buttons
        document.querySelectorAll('.read-aloud-btn.speaking').forEach(btn => {
            btn.innerHTML = '<i class="fas fa-volume-up"></i>';
            btn.classList.remove('speaking');
        });
    }
}

function updateVoiceToggleState() {
    voiceToggle.classList.toggle('active', isVoiceEnabled);
    voiceToggle.title = isVoiceEnabled ? 'Disable auto read-aloud' : 'Enable auto read-aloud';
}

function startListening() {
    if (recognition && !micButton.classList.contains('listening')) {
        try {
            recognition.start();
        } catch (error) {
            console.error('Failed to start speech recognition:', error);
            showNotification('Could not start voice input', 'error');
        }
    }
}

// --- Enhanced Input Handling ---

function setupMessageInputHandlers() {
    messageInput.addEventListener('input', () => {
        autoResize(messageInput);
    });
    
    messageInput.addEventListener('keydown', (e) => {
        if (isComposing) return; // Don't handle during IME composition
        
        if (e.key === 'Enter') {
            if (e.shiftKey) {
                // Shift+Enter: Add new line
                return; // Allow default behavior
            } else {
                // Enter: Send message
                e.preventDefault();
                sendMessage();
            }
        }
    });
    
    // Handle IME composition (for Asian languages)
    messageInput.addEventListener('compositionstart', () => {
        isComposing = true;
    });
    
    messageInput.addEventListener('compositionend', () => {
        isComposing = false;
    });
    
    // Auto-resize on paste
    messageInput.addEventListener('paste', () => {
        setTimeout(() => autoResize(messageInput), 0);
    });
}

// --- Utility Functions ---

function copyMessage(text, button) {
    navigator.clipboard.writeText(text).then(() => {
        const originalIcon = button.innerHTML;
        button.innerHTML = '<i class="fas fa-check"></i>';
        button.classList.add('copied');
        showNotification('Message copied to clipboard', 'success');
        
        setTimeout(() => {
            button.innerHTML = originalIcon;
            button.classList.remove('copied');
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy text:', err);
        showNotification('Failed to copy message', 'error');
    });
}

function deleteConversation(convId) {
    if (confirm('Are you sure you want to delete this chat?')) {
        delete chatHistory[convId];
        saveChatHistory();
        
        if (convId === currentConversationId) {
            const remainingConversations = Object.keys(chatHistory);
            if (remainingConversations.length > 0) {
                loadConversation(remainingConversations[0]);
            } else {
                startNewConversation();
            }
        }
        
        renderChatHistoryList();
        showNotification('Chat deleted', 'info');
    }
}

function formatTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
    
    return date.toLocaleDateString();
}

function clearImageUpload() {
    imageUpload.value = '';
    const uploadLabel = document.querySelector('label[for="imageUpload"]');
    if (uploadLabel) {
        uploadLabel.classList.remove('has-image');
    }
}

function createParticleField() {
    const particleField = document.getElementById('particleField');
    if (!particleField) return;
    
    // Create floating particles
    for (let i = 0; i < 20; i++) {
        const particle = document.createElement('div');
        particle.classList.add('particle');
        particle.style.left = Math.random() * 100 + '%';
        particle.style.top = Math.random() * 100 + '%';
        particle.style.animationDelay = Math.random() * 20 + 's';
        particle.style.animationDuration = (15 + Math.random() * 10) + 's';
        particleField.appendChild(particle);
    }
    
    // Create data streams
    for (let i = 0; i < 5; i++) {
        const stream = document.createElement('div');
        stream.classList.add('data-stream');
        stream.style.left = Math.random() * 100 + '%';
        stream.style.animationDelay = Math.random() * 12 + 's';
        stream.style.animationDuration = (8 + Math.random() * 8) + 's';
        particleField.appendChild(stream);
    }
}

function initializeBackground() {
    // This function can be used for any additional background initialization
    console.log('Background initialized');
}

// --- Event Listeners ---

document.addEventListener('DOMContentLoaded', () => {
    // Form submission handler
    if (chatForm) {
        chatForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            sendMessage();
        });
    }

    // New chat button
    if (newChatBtn) {
        newChatBtn.addEventListener('click', startNewConversation);
    }

    // Image upload handler
    if (imageUpload) {
        imageUpload.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (file) {
                if (file.size > 4 * 1024 * 1024) { // 4MB limit
                    showNotification('Image size must be less than 4MB', 'warning');
                    clearImageUpload();
                    return;
                }
                
                const reader = new FileReader();
                reader.onload = (e) => {
                    uploadedImage = {
                        mimeType: file.type,
                        data: e.target.result.split(',')[1]
                    };
                    
                    const uploadLabel = document.querySelector('label[for="imageUpload"]');
                    if (uploadLabel) {
                        uploadLabel.classList.add('has-image');
                    }
                    
                    showNotification('Image uploaded. Ask me about it!', 'success');
                };
                reader.onerror = () => {
                    showNotification('Failed to upload image', 'error');
                    clearImageUpload();
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // User profile menu handlers
    if (userProfileHeader) {
        userProfileHeader.addEventListener('click', (e) => {
            e.stopPropagation();
            userMenu.classList.toggle('show');
        });
    }

    if (signOutBtn) {
        signOutBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to sign out?')) {
                localStorage.removeItem('currentUser');
                window.location.href = 'auth.html';
            }
        });
    }

    // Voice toggle handler
    if (voiceToggle) {
        voiceToggle.addEventListener('click', () => {
            isVoiceEnabled = !isVoiceEnabled;
            localStorage.setItem('voiceEnabled', JSON.stringify(isVoiceEnabled));
            updateVoiceToggleState();
            
            if (isVoiceEnabled) {
                showNotification('Auto read-aloud enabled', 'success');
            } else {
                showNotification('Auto read-aloud disabled', 'info');
                stopCurrentSpeech();
            }
        });
    }

    // Global click handler for closing menus
    window.addEventListener('click', (e) => {
        if (userMenu && userMenu.classList.contains('show') && !userProfileHeader.contains(e.target)) {
            userMenu.classList.remove('show');
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'n': // Ctrl+N: New chat
                    e.preventDefault();
                    startNewConversation();
                    break;
                case '/': // Ctrl+/: Focus input
                    e.preventDefault();
                    messageInput.focus();
                    break;
            }
        }
        
        if (e.key === 'Escape') {
            // Stop speech on Escape
            stopCurrentSpeech();
            
            // Close menus
            if (userMenu && userMenu.classList.contains('show')) {
                userMenu.classList.remove('show');
            }
        }
    });

    // Initialize the application
    initializeBackground();
    initializeChat();
    
    console.log('Enhanced chat application loaded successfully');
});