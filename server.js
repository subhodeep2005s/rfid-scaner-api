const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
require("dotenv").config();
const cron = require("node-cron");

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.RENDER_URL; // Set this in Render ENV

if (!BASE_URL) {
  console.warn("⚠️ RENDER_URL not set in .env. Self-ping will be disabled.");
}

app.use(cors());

const logFilePath = path.join(__dirname, "logs.json");

/* ===============================
   SAFE READ
================================ */
function readLogs() {
  try {
    if (!fs.existsSync(logFilePath)) {
      fs.writeFileSync(logFilePath, "[]");
      return [];
    }

    const data = fs.readFileSync(logFilePath, "utf8");
    if (!data.trim()) return [];

    return JSON.parse(data);
  } catch (err) {
    console.error("logs.json corrupted. Resetting...");
    fs.writeFileSync(logFilePath, "[]");
    return [];
  }
}

/* ===============================
   WRITE
================================ */
function writeLogs(logs) {
  fs.writeFileSync(logFilePath, JSON.stringify(logs, null, 2));
}

/* ===============================
   RFID ROUTE
================================ */
app.get("/rfid/:rfid", (req, res) => {
  const rfid = req.params.rfid;

  if (!/^[a-zA-Z0-9]+$/.test(rfid)) {
    return res.status(400).send("Invalid RFID format");
  }

  const logs = readLogs();

  const newLog = {
    rfid,
    time: new Date().toLocaleString(),
    timestamp: Date.now(),
    ip: req.ip,
  };

  logs.unshift(newLog);

  if (logs.length > 500) logs.pop();

  writeLogs(logs);

  res.redirect("/");
});

/* ===============================
   LIVE VIEW (NO AUTO REFRESH)
================================ */
app.get("/", (req, res) => {
  const logs = readLogs();

  let html = `
    <html>
    <head>
      <title>RFID Logs</title>
      <style>
        body {
          font-family: Arial;
          background: #0f172a;
          color: white;
          padding: 30px;
        }
        button {
          padding: 8px 16px;
          margin-bottom: 15px;
          cursor: pointer;
        }
        table {
          width: 100%;
          border-collapse: collapse;
        }
        th, td {
          padding: 12px;
          border-bottom: 1px solid #334155;
        }
        th {
          background: #1e293b;
        }
      </style>
    </head>
    <body>
      <h1>📡 RFID Logs</h1>
      <button onclick="location.reload()">Refresh</button>
      <table>
        <tr>
          <th>Time</th>
          <th>RFID</th>
          <th>IP</th>
        </tr>
  `;

  logs.forEach((log) => {
    html += `
      <tr>
        <td>${log.time}</td>
        <td>${log.rfid}</td>
        <td>${log.ip}</td>
      </tr>
    `;
  });

  html += `
      </table>
    </body>
    </html>
  `;

  res.send(html);
});

/* ===============================
   RAW JSON
================================ */
app.get("/logs", (req, res) => {
  res.json(readLogs());
});

/* ===============================
   KEEP ALIVE CRON (Every 13 min)
================================ */
if (BASE_URL) {
  cron.schedule("*/13 * * * *", async () => {
    try {
      await fetch(BASE_URL);
      console.log("🔄 Self ping sent to keep alive");
    } catch (err) {
      console.log("Ping failed");
    }
  });
}

/* ===============================
   START
================================ */
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
