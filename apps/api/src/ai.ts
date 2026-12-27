import dotenv from "dotenv";
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || "../../.env" });
import { GoogleGenerativeAI } from "@google/generative-ai";
import type { Delivery } from "./cricket";

const apiKey = process.env.GEMINI_API_KEY;
const modelName = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const model = apiKey ? new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: modelName }) : null;

export async function moderateChat(text: string): Promise<boolean> {
  if (model) {
    try {
      const result = await model.generateContent(`Classify this fan chat text for targeted harassment, hate, threats, or explicit abuse. Return only ALLOW or BLOCK. Text: ${JSON.stringify(text)}`);
      return !/\bBLOCK\b/i.test(result.response.text());
    } catch { /* deterministic fallback keeps moderation available during provider outages */ }
  }
  return !/(\b(?:kill yourself|go die| racial slur|fuck you)\b)/i.test(text);
}

export async function makeCommentary(ball: Delivery): Promise<string> {
  if (model) {
    try {
      const result = await model.generateContent(`Write one short, factual cricket commentary line using only this delivery data. Do not infer the score or match situation. Data: ${JSON.stringify(ball)}`);
      return result.response.text().trim().slice(0, 300) || localCommentary(ball);
    } catch { /* use a grounded local line */ }
  }
  return localCommentary(ball);
}

function localCommentary(ball: Delivery): string {
  if (ball.wicket) return `${ball.bowler} strikes! ${ball.batter} is out.`;
  if (ball.extraType === "WIDE") return `Wide from ${ball.bowler}; one extra run.`;
  if (ball.extraType === "NO_BALL") return `No-ball from ${ball.bowler}; ${ball.runs} run${ball.runs === 1 ? "" : "s"} on the delivery.`;
  if (ball.batterRuns === 0) return `${ball.bowler} keeps ${ball.batter} scoreless.`;
  if (ball.batterRuns === 4 || ball.batterRuns === 6) return `${ball.batter} sends it for ${ball.batterRuns}!`;
  return `${ball.batter} takes ${ball.batterRuns} run${ball.batterRuns === 1 ? "" : "s"}.`;
}
