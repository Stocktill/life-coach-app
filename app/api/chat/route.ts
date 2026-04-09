import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

export async function POST(req: NextRequest) {
  try {
    const { messages } = await req.json();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY 环境变量未设置。请在 .env.local 中配置。" },
        { status: 500 }
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    // Build prompt: system + conversation history
    const systemMsg = messages.find((m: any) => m.role === "system");
    const history = messages.filter((m: any) => m.role !== "system");

    const prompt = [
      systemMsg?.text || "",
      "",
      ...history.map((m: any) =>
        m.role === "user" ? `【用户】\n${m.text}` : `【AI教练 Maren】\n${m.text}`
      ),
      "",
      "【AI教练 Maren】\n",
    ].join("\n");

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text().trim();

    return NextResponse.json({ text });
  } catch (error: any) {
    console.error("Gemini API error:", error?.message);

    if (error?.message?.includes("quota") || error?.message?.includes("limit")) {
      return NextResponse.json({ error: "API 配额已用尽，请检查 Gemini 账户余额。" }, { status: 429 });
    }

    return NextResponse.json(
      { error: "AI 服务暂时不可用，请稍后再试。" },
      { status: 500 }
    );
  }
}
