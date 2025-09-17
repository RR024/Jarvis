// Import the Google GenAI SDK
import { GoogleGenerativeAI } from "https://esm.run/@google/generative-ai";

// Your Gemini API Key
const API_KEY = 'AIzaSyC7n4I1oY0gYxmiDrkjukUAbD6qsgek64U';

// Use a constant for the model name to make it easy to change
const MODEL_NAME = "gemini-1.5-flash-preview-05-20";

// Initialize the Google Generative AI client
const genAI = new GoogleGenerativeAI(API_KEY);

// DOM elements
const chatContainer = document.getElementById('chat-container');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const submitBtn = document.getElementById('submit-btn');
const typingIndicator = document.getElementById('typing-indicator');
const commandExamples = document.querySelectorAll('.command');

// --- New Code Block ---
// Get the new redirect button
const redirectBtn = document.getElementById('redirect-btn');

// Add a click listener to the new button
redirectBtn.addEventListener('click', () => {
    // This line performs the redirection
    window.location.href = 'auth.html';
});
// --- End New Code Block ---

let isTyping = false;

// --- Main Chat Logic ---
// This single event listener handles both the "Enter" key and the submit button click
chatForm.addEventListener('submit', async (e) => {
    // This line is crucial to prevent the default form submission and page reload
    e.preventDefault();

    const userMessage = chatInput.value.trim();
    if (userMessage === '' || isTyping) return;

    appendMessage('user', userMessage);
    chatInput.value = '';
    
    // Get response from Gemini API
    await getGeminiResponse(userMessage);
});

// Handle clicks on the example commands
commandExamples.forEach(command => {
    command.addEventListener('click', () => {
        const commandText = command.textContent.trim();
        chatInput.value = commandText;
        chatInput.focus();
    });
});

// --- Core Function: Get response from Gemini API ---
async function getGeminiResponse(prompt) {
    if (!API_KEY) {
        appendMessage('jarvis', 'Please set your Gemini API key in the JavaScript file.');
        return;
    }

    // Show typing indicator and disable input
    isTyping = true;
    showTypingIndicator();
    submitBtn.disabled = true;
    chatInput.disabled = true;

    try {
        const model = genAI.getGenerativeModel({ model: MODEL_NAME });
        
        // Send the prompt to the model and stream the response
        const result = await model.generateContentStream(prompt);
        let botReply = '';

        for await (const chunk of result.stream) {
            const chunkText = await chunk.text();
            botReply += chunkText;
        }

        hideTypingIndicator();
        appendMessage('jarvis', botReply);

    } catch (error) {
        console.error("❌ Gemini API Error:", error);
        hideTypingIndicator();
        appendMessage('jarvis', "I'm sorry, I couldn't connect to the AI. Please check your API key and try again later.");
    } finally {
        // Re-enable input and hide typing indicator
        isTyping = false;
        submitBtn.disabled = false;
        chatInput.disabled = false;
        chatInput.focus();
    }
}

// --- Helper Functions ---
function appendMessage(sender, text) {
    const messageElement = document.createElement('div');
    messageElement.classList.add(sender === 'user' ? 'user-message' : 'jarvis-message');

    const avatar = document.createElement('div');
    avatar.classList.add(sender === 'user' ? 'user-avatar' : 'jarvis-avatar');

    const content = document.createElement('div');
    content.classList.add('message-content');
    content.innerHTML = `<p>${text}</p>`;

    // Insert before typing indicator
    const existingTypingIndicator = document.getElementById('typing-indicator');
    if (existingTypingIndicator) {
        chatContainer.insertBefore(messageElement, existingTypingIndicator);
    } else {
        chatContainer.appendChild(messageElement);
    }
    
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

function showTypingIndicator() {
    typingIndicator.style.display = 'flex';
    chatInput.placeholder = 'JARVIS is thinking...';
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

function hideTypingIndicator() {
    typingIndicator.style.display = 'none';
    chatInput.placeholder = 'Ask JARVIS anything...';
}