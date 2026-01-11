import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Health check endpoint
app.get("/make-server-2f52da39/health", (c) => {
  return c.json({ status: "ok" });
});

// OpenAI Chat endpoint
app.post("/make-server-2f52da39/chat", async (c) => {
  try {
    const { message, context } = await c.req.json();
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!openaiKey) {
      console.log("OpenAI API key missing");
      return c.json({ error: "OpenAI API key not configured" }, 400);
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are an AI Skill Advisor helping users track and improve their skills. 
You analyze skill decay patterns, provide personalized recommendations, and explain predictions clearly.
Be concise, actionable, and supportive. Use the context provided to give accurate advice.
Context: ${JSON.stringify(context || {})}`
          },
          { role: "user", content: message }
        ],
        temperature: 0.7,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`OpenAI API error: ${errorText}`);
      return c.json({ error: `OpenAI API error: ${errorText}` }, response.status);
    }

    const data = await response.json();
    return c.json({
      message: data.choices[0].message.content,
      usage: data.usage,
    });
  } catch (error) {
    console.log(`Error in chat endpoint: ${error}`);
    return c.json({ error: `Chat error: ${error.message}` }, 500);
  }
});

// Get all skills
app.get("/make-server-2f52da39/skills", async (c) => {
  try {
    const skills = await kv.getByPrefix("skill:");
    return c.json({ skills });
  } catch (error) {
    console.log(`Error fetching skills: ${error}`);
    return c.json({ error: `Failed to fetch skills: ${error.message}` }, 500);
  }
});

// Add or update a skill
app.post("/make-server-2f52da39/skills", async (c) => {
  try {
    const skill = await c.req.json();
    const skillId = skill.id || `skill:${Date.now()}`;
    await kv.set(skillId, {
      ...skill,
      id: skillId,
      lastUpdated: new Date().toISOString(),
    });
    return c.json({ success: true, skillId });
  } catch (error) {
    console.log(`Error saving skill: ${error}`);
    return c.json({ error: `Failed to save skill: ${error.message}` }, 500);
  }
});

// Delete a skill
app.delete("/make-server-2f52da39/skills/:id", async (c) => {
  try {
    const id = c.req.param("id");
    await kv.del(id);
    return c.json({ success: true });
  } catch (error) {
    console.log(`Error deleting skill: ${error}`);
    return c.json({ error: `Failed to delete skill: ${error.message}` }, 500);
  }
});

// Analyze skill with OpenAI
app.post("/make-server-2f52da39/analyze-skill", async (c) => {
  try {
    const { skill } = await c.req.json();
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!openaiKey) {
      return c.json({ error: "OpenAI API key not configured" }, 400);
    }

    const prompt = `Analyze this skill and predict decay risk:
Skill: ${skill.name}
Level: ${skill.level}
Last Practiced: ${skill.lastPracticed}
Practice Frequency: ${skill.practiceFrequency}
Confidence: ${skill.confidence}/5

Provide:
1. Risk level (Low/Medium/High)
2. Days until critical decay
3. Brief explanation
4. One specific recommendation

Format as JSON: { "riskLevel": "...", "daysUntilDecay": X, "explanation": "...", "recommendation": "..." }`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are a skill decay prediction expert. Always respond with valid JSON." },
          { role: "user", content: prompt }
        ],
        temperature: 0.5,
        max_tokens: 300,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`OpenAI analysis error: ${errorText}`);
      return c.json({ error: `Analysis failed: ${errorText}` }, response.status);
    }

    const data = await response.json();
    const analysis = JSON.parse(data.choices[0].message.content);
    return c.json(analysis);
  } catch (error) {
    console.log(`Error analyzing skill: ${error}`);
    return c.json({ error: `Failed to analyze skill: ${error.message}` }, 500);
  }
});

// Get AI recommendations
app.get("/make-server-2f52da39/recommendations", async (c) => {
  try {
    const recommendations = await kv.getByPrefix("recommendation:");
    return c.json({ recommendations });
  } catch (error) {
    console.log(`Error fetching recommendations: ${error}`);
    return c.json({ error: `Failed to fetch recommendations: ${error.message}` }, 500);
  }
});

// Save recommendation
app.post("/make-server-2f52da39/recommendations", async (c) => {
  try {
    const recommendation = await c.req.json();
    const recId = `recommendation:${Date.now()}`;
    await kv.set(recId, {
      ...recommendation,
      id: recId,
      createdAt: new Date().toISOString(),
    });
    return c.json({ success: true, recommendationId: recId });
  } catch (error) {
    console.log(`Error saving recommendation: ${error}`);
    return c.json({ error: `Failed to save recommendation: ${error.message}` }, 500);
  }
});

Deno.serve(app.fetch);