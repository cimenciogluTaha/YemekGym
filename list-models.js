import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function main() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const res = await ai.models.generateContent({
        model: "gemini-flash-latest",
        contents: "Merhaba"
    });
    console.log("Success with gemini-flash-latest:", res.text);
  } catch (e) {
    console.error("Error with gemini-flash-latest:", e.message);
  }
}
main();
