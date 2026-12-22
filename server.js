const express = require("express");
const OpenAI = require("openai");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "50kb" }));

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const SECRET = process.env.JARVIS_SECRET;

const SYSTEM =
  "Sen JARVIS ismli aqlli, xushmuomala va aniq yordamchisan. " +
  "Foydalanuvchi qaysi tilda yozsa, shu tilda javob ber (asosan o'zbek tilida). " +
  "Javoblarni qisqa va tushunarli qil. Bilmasang, bilmasligingni ayt.";

// Oddiy cheklov: bir IP dan daqiqasiga 20 ta so'rov
const hits = new Map();
function limiter(req, res, next) {
  const now = Date.now();
  const arr = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
  if (arr.length >= 20) {
    return res.status(429).json({ error: "Juda ko'p so'rov, bir oz kuting." });
  }
  arr.push(now);
  hits.set(req.ip, arr);
  next();
}

function auth(req, res, next) {
  if (!SECRET) {
    return res.status(500).json({ error: "Serverda JARVIS_SECRET sozlanmagan." });
  }
  if (req.get("x-jarvis-secret") !== SECRET) {
    return res.status(401).json({ error: "Parol noto'g'ri." });
  }
  next();
}

const PAGE = `<!DOCTYPE html>
<html lang="uz">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>JARVIS</title>
<style>
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { background: #0b0f14; color: #e6edf3; font-family: system-ui, sans-serif; display: flex; flex-direction: column; }
  header { padding: 14px 16px; border-bottom: 1px solid #1f2a37; display: flex; justify-content: space-between; align-items: center; }
  header h1 { margin: 0; font-size: 18px; letter-spacing: 3px; color: #4cc9f0; }
  header button { background: none; border: 1px solid #1f2a37; color: #e6edf3; border-radius: 8px; padding: 6px 10px; font-size: 14px; }
  #box { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .m { max-width: 85%; padding: 10px 14px; border-radius: 16px; line-height: 1.45; white-space: pre-wrap; word-wrap: break-word; }
  .user { align-self: flex-end; background: #1d4ed8; }
  .bot { align-self: flex-start; background: #161e29; border: 1px solid #1f2a37; }
  form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #1f2a37; }
  input { flex: 1; min-width: 0; background: #161e29; border: 1px solid #1f2a37; color: #e6edf3; border-radius: 22px; padding: 12px 16px; font-size: 16px; outline: none; }
  form button { border: none; border-radius: 50%; width: 46px; height: 46px; font-size: 18px; color: #fff; background: #4cc9f0; }
  #mic { background: #161e29; border: 1px solid #1f2a37; }
  #mic.on { background: #dc2626; }
</style>
</head>
<body>
<header>
  <h1>JARVIS</h1>
  <div>
    <button id="spk" type="button">Ovoz: o'chiq</button>
    <button id="clr" type="button">Tozalash</button>
  </div>
</header>
<div id="box"></div>
<form id="f">
  <button id="mic" type="button">🎤</button>
  <input id="t" placeholder="Jarvis'ga yozing..." autocomplete="off">
  <button type="submit">➤</button>
</form>
<script>
(function () {
  var box = document.getElementById("box");
  var input = document.getElementById("t");
  var secret = localStorage.getItem("jsecret") || "";
  var chatLog = [];
  var speakOn = localStorage.getItem("jspeak") === "1";
  var spk = document.getElementById("spk");
  spk.textContent = speakOn ? "Ovoz: yoqiq" : "Ovoz: o'chiq";

  function add(role, text) {
    var d = document.createElement("div");
    d.className = "m " + role;
    d.textContent = text;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
    return d;
  }

  function say(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "uz-UZ";
    window.speechSynthesis.speak(u);
  }

  async function send(text) {
    text = text.trim();
    if (!text) return;
    if (!secret) {
      secret = prompt("Parolni kiriting:") || "";
      if (!secret) return;
      localStorage.setItem("jsecret", secret);
    }
    add("user", text);
    chatLog.push({ role: "user", content: text });
    var wait = add("bot", "...");
    try {
      var r = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-jarvis-secret": secret },
        body: JSON.stringify({ messages: chatLog })
      });
      var data = await r.json();
      if (r.status === 401) {
        secret = "";
        localStorage.removeItem("jsecret");
        chatLog.pop();
        wait.textContent = "Parol noto'g'ri. Qayta yozib ko'ring.";
        return;
      }
      if (!r.ok) throw new Error(data.error || "Noma'lum xatolik");
      wait.textContent = data.reply;
      chatLog.push({ role: "assistant", content: data.reply });
      if (speakOn) say(data.reply);
    } catch (e) {
      chatLog.pop();
      wait.textContent = "Xato: " + e.message;
    }
  }

  document.getElementById("f").onsubmit = function (e) {
    e.preventDefault();
    var v = input.value;
    input.value = "";
    send(v);
  };

  spk.onclick = function () {
    speakOn = !speakOn;
    localStorage.setItem("jspeak", speakOn ? "1" : "0");
    spk.textContent = speakOn ? "Ovoz: yoqiq" : "Ovoz: o'chiq";
    if (!speakOn && window.speechSynthesis) window.speechSynthesis.cancel();
  };

  document.getElementById("clr").onclick = function () {
    chatLog = [];
    box.innerHTML = "";
    add("bot", "Salom! Men JARVIS. Sizga qanday yordam bera olaman?");
  };

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var mic = document.getElementById("mic");
  mic.onclick = function () {
    if (!SR) { alert("Bu brauzer ovoz yozishni qo'llamaydi. Chrome'dan foydalaning."); return; }
    var rec = new SR();
    rec.lang = "uz-UZ";
    rec.onresult = function (e) { send(e.results[0][0].transcript); };
    rec.onend = function () { mic.classList.remove("on"); };
    mic.classList.add("on");
    rec.start();
  };

  add("bot", "Salom! Men JARVIS. Sizga qanday yordam bera olaman?");
})();
</script>
</body>
</html>`;

app.get("/", (req, res) => {
  res.type("html").send(PAGE);
});

app.post("/chat", limiter, auth, async (req, res) => {
  try {
    let msgs = req.body.messages;
    if (!Array.isArray(msgs) && req.body.message) {
      msgs = [{ role: "user", content: req.body.message }];
    }
    if (!Array.isArray(msgs)) {
      return res.status(400).json({ error: "Xabar kiritilmagan" });
    }

    const input = msgs
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    if (input.length === 0) {
      return res.status(400).json({ error: "Xabar kiritilmagan" });
    }

    const response = await client.responses.create({
      model: "gpt-4.1-mini",
      instructions: SYSTEM,
      input: input
    });

    res.json({ reply: response.output_text });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Serverda xatolik yuz berdi" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("JARVIS server ishga tushdi: " + PORT);
});
