import express from "express";
import http from "http";
import { WebSocketServer } from "ws";
import ffmpeg from "fluent-ffmpeg";
import { spawn } from "child_process";
import fs from "fs";

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.static("public"));

let ffmpegProcess = null;
let streamKey = null;

wss.on("connection", (ws) => {
  ws.on("message", (msg) => {
    if (typeof msg === "string") {
      const data = JSON.parse(msg);
      if (data.type === "setKey") {
        streamKey = data.key;
        console.log("🔑 Stream key set");
      }
      return;
    }

    // 受信データ（映像）
    if (ffmpegProcess) ffmpegProcess.stdin.write(msg);
  });

  ws.on("close", () => {
    console.log("❌ Stream ended");
    if (ffmpegProcess) {
      ffmpegProcess.stdin.end();
      ffmpegProcess.kill("SIGINT");
      ffmpegProcess = null;
    }
  });
});

app.post("/start", express.json(), (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).send("Missing stream key");
  streamKey = key;
  const url = `rtmp://a.rtmp.youtube.com/live2/${key}`;

  // FFmpeg起動
  ffmpegProcess = spawn("ffmpeg", [
    "-re",
    "-i", "-",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-tune", "zerolatency",
    "-c:a", "aac",
    "-ar", "44100",
    "-f", "flv",
    url
  ]);

  ffmpegProcess.stderr.on("data", (d) => console.log(d.toString()));
  ffmpegProcess.on("close", () => console.log("🛑 FFmpeg stopped"));

  res.send("Streaming started");
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🚀 Server running on ${PORT}`));
