/* =========================
   Global Variables
========================= */
let username = null;
let currentRoom = null;
let rooms = {}; // { roomName: [messages] }
let members = {}; // { roomName: Set of usernames }

const bc = new BroadcastChannel("chat-app");

/* =========================
   DOM Elements
========================= */
const usernameModal = document.getElementById("username-modal");
const usernameInput = document.getElementById("username-input");
const saveUsernameBtn = document.getElementById("save-username");

const appContainer = document.getElementById("chat-app");
const roomList = document.getElementById("room-list");
const createRoomBtn = document.getElementById("create-room-btn");
const logoutBtn = document.getElementById("logout-btn");

const currentRoomName = document.getElementById("current-room-name");
const roomMembersCount = document.getElementById("room-members-count");
const messageList = document.getElementById("message-list");
const messageInput = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const typingIndicator = document.getElementById("typing-indicator");

const themeToggle = document.getElementById("theme-toggle");
const fileInput = document.getElementById("file-input");
const roomMembersDiv = document.getElementById("room-members");

/* =========================
   Utility Functions
========================= */
function saveData() {
  localStorage.setItem("chat-data", JSON.stringify({ rooms, members }));
}

function loadData() {
  const saved = localStorage.getItem("chat-data");
  if (saved) {
    const parsed = JSON.parse(saved);
    rooms = parsed.rooms || {};
    members = parsed.members || {};
  }
}

function formatTime() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* =========================
   Username Modal
========================= */
saveUsernameBtn.addEventListener("click", () => {
  const name = usernameInput.value.trim();
  if (name) {
    username = name;
    localStorage.setItem("chat-username", username);
    usernameModal.classList.add("hidden");
    appContainer.classList.remove("hidden");
    bc.postMessage({ type: "user-join", data: { username } });
    renderRooms();
  }
});

window.addEventListener("DOMContentLoaded", () => {
  username = localStorage.getItem("chat-username");
  if (username) {
    usernameModal.classList.add("hidden");
    appContainer.classList.remove("hidden");
  }
  loadData();
  renderRooms();
  applySavedTheme();
});

/* =========================
   Theme Toggle
========================= */
themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem("theme", document.body.classList.contains("dark") ? "dark" : "light");
});

function applySavedTheme() {
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "dark") document.body.classList.add("dark");
}

/* =========================
   Rooms
========================= */
createRoomBtn.addEventListener("click", () => {
  const roomName = prompt("Enter room name:");
  if (roomName && !rooms[roomName]) {
    rooms[roomName] = [];
    members[roomName] = new Set([username]);
    saveData();
    addRoomToList(roomName);
    bc.postMessage({ type: "new-room", data: { roomName } });
  }
});

function addRoomToList(roomName) {
  const li = document.createElement("li");
  li.classList.add("room-item");
  li.textContent = roomName;
  li.addEventListener("click", () => switchRoom(roomName));
  roomList.appendChild(li);
}

function renderRooms() {
  roomList.innerHTML = "";
  Object.keys(rooms).forEach(addRoomToList);
}

function switchRoom(roomName) {
  currentRoom = roomName;
  currentRoomName.textContent = roomName;
  messageList.innerHTML = "";

  if (!members[roomName]) members[roomName] = new Set();
  members[roomName].add(username);
  updateRoomMembersUI();

  const msgs = rooms[roomName] || [];
  msgs.forEach((msg) => displayMessage(msg));

  bc.postMessage({ type: "user-join-room", data: { username, room: roomName } });
  saveData();
}

/* =========================
   Messaging
========================= */
sendBtn.addEventListener("click", sendMessage);
messageInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") sendMessage();
  else sendTyping();
});

fileInput.addEventListener("change", handleFileSend);

function sendMessage() {
  const text = messageInput.value.trim();
  if ((!text && !fileInput.files.length) || !currentRoom) return;

  const msg = {
    sender: username,
    text,
    time: formatTime(),
    room: currentRoom,
    type: "text",
  };

  // File attached?
  if (fileInput.files.length) {
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = (e) => {
      msg.type = "file";
      msg.fileName = file.name;
      msg.fileData = e.target.result;
      sendFinalMessage(msg);
    };
    reader.readAsDataURL(file);
    fileInput.value = "";
  } else {
    sendFinalMessage(msg);
  }
}

function sendFinalMessage(msg) {
  rooms[currentRoom].push(msg);
  saveData();
  displayMessage(msg);
  bc.postMessage({ type: "message", data: msg });
  messageInput.value = "";
  typingIndicator.style.display = "none";
}

function displayMessage(msg) {
  const div = document.createElement("div");
  div.classList.add("message");
  div.classList.add(msg.sender === username ? "self" : "other");

  if (msg.type === "file") {
    const isImage = msg.fileData.startsWith("data:image/");
    div.innerHTML = `
      <strong>${msg.sender}</strong>:
      ${isImage ? `<img src="${msg.fileData}" alt="${msg.fileName}" class="chat-image" />` 
                 : `<a href="${msg.fileData}" download="${msg.fileName}">${msg.fileName}</a>`}
      <div class="time">${msg.time}</div>
    `;
  } else {
    div.innerHTML = `
      <strong>${msg.sender}</strong>: ${msg.text}
      <div class="time">${msg.time}</div>
    `;
  }

  messageList.appendChild(div);
  messageList.scrollTop = messageList.scrollHeight;
}

/* =========================
   Typing Indicator
========================= */
let typingTimeout;
function sendTyping() {
  if (!currentRoom) return;
  bc.postMessage({ type: "typing", data: { sender: username, room: currentRoom } });
}

function showTyping(sender) {
  typingIndicator.style.display = "flex";
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    typingIndicator.style.display = "none";
  }, 2000);
}

/* =========================
   File Handling
========================= */
function handleFileSend() {
  sendMessage(); // integrates into main send flow
}

/* =========================
   Room Members UI
========================= */
function updateRoomMembersUI() {
  const list = [...(members[currentRoom] || [])];
  roomMembersCount.textContent = `${list.length} member${list.length > 1 ? "s" : ""}`;
  roomMembersDiv.innerHTML = list.map((m) => `<div class="member">${m}</div>`).join("");
}

/* =========================
   Logout
========================= */
logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("chat-username");
  location.reload();
});

/* =========================
   BroadcastChannel Handling
========================= */
bc.onmessage = (event) => {
  const { type, data } = event.data;

  switch (type) {
    case "message":
      if (data.room === currentRoom) {
        rooms[data.room] = rooms[data.room] || [];
        rooms[data.room].push(data);
        saveData();
        displayMessage(data);
      }
      break;

    case "typing":
      if (data.room === currentRoom && data.sender !== username) {
        showTyping(data.sender);
      }
      break;

    case "new-room":
      if (!rooms[data.roomName]) {
        rooms[data.roomName] = [];
        members[data.roomName] = new Set();
        saveData();
        renderRooms();
      }
      break;

    case "user-join-room":
      if (data.room && data.username) {
        members[data.room] = members[data.room] || new Set();
        members[data.room].add(data.username);
        saveData();
        if (data.room === currentRoom) updateRoomMembersUI();
      }
      break;

    case "user-join":
      console.log(`${data.username} joined the app`);
      break;
  }
};
