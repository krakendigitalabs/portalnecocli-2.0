import { GoogleGenerativeAI } from "@google/generative-ai";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";

// Uso: npx tsx --env-file=.env.local scripts/auto-blog.ts "Cómo llegar a Isla Fuerte desde Necoclí"

const GeneratedArticleSchema = z.object({
  title: z.string().min(10).max(120),
  description: z.string().min(40).max(200),
  slug: z.string().min(4).max(120),
  keywords: z.array(z.string().min(2)).min(3).max(10),
  content: z.string().min(200),
});

export type GeneratedArticle = z.infer<typeof GeneratedArticleSchema>;

const PORTAL_CTA_URL = "https://tours.portalnecocli.com";

function toSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Falta la variable de entorno requerida: ${name}`);
  }
  return value;
}

function initFirebaseAdmin() {
  const projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "";

  if (!projectId) {
    throw new Error("Falta FIREBASE_ADMIN_PROJECT_ID o NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  }

  if (getApps().length === 0) {
    initializeApp({
      projectId,
      credential: cert({
        projectId,
        clientEmail: requireEnv("FIREBASE_ADMIN_CLIENT_EMAIL"),
        privateKey: requireEnv("FIREBASE_ADMIN_PRIVATE_KEY")
          .replace(/^"|"$/g, "")
          .replace(/\\n/g, "\n"),
      }),
    });
  }

  return getFirestore();
}

function buildFallbackArticle(topic: string): GeneratedArticle {
  const slug = toSlug(topic);
  const title = `${topic} | Guía Turística Necoclí 2026`;
  const description = `Descubre ${topic} con recomendaciones locales, horarios, tips de viaje y reservas seguras desde Necoclí hacia el Caribe colombiano.`;

  const content = [
    `# ${topic}`,
    "",
    `Si estás planeando tu próxima escapada al Urabá antioqueño, **${topic}** es una de las experiencias que no puedes dejar fuera de tu itinerario. En Necoclí el mar Caribe se encuentra con la brisa cálida, la cultura local y rutas náuticas que conectan con verdaderos paraísos.`,
    "",
    "## Lo que debes saber antes de salir",
    "- **Llega con tiempo:** Preséntate en el punto de embarque o encuentro al menos 45 minutos antes de tu salida.",
    "- **Reserva con operadores verificados:** Asegúrate de viajar con empresas avaladas por la Capitanía de Puerto y la DIMAR.",
    "- **Equipaje ligero:** Lleva protector solar biodegradable, hidratación, documento de identidad original y efectivo para gastos menores.",
    "",
    "## Vive la experiencia sin contratiempos",
    `Organizar tu viaje con anticipación te permite disfrutar del recorrido sin afanes ni filas de último minuto. Además, contar con acompañamiento local te garantiza acceso a los mejores horarios, hospedajes recomendados y gastronomía típica de la región.`,
    "",
    "## Reserva tu cupo oficial en línea",
    `¿Listo para vivir esta aventura? Asegura tu pasaje, tour o paquete turístico con respaldo y confianza en **[Portal Necoclí](${PORTAL_CTA_URL})**.`,
    "",
    `👉 **[Explora y reserva ahora en ${PORTAL_CTA_URL}](${PORTAL_CTA_URL})**`,
  ].join("\n");

  return GeneratedArticleSchema.parse({
    title,
    description,
    slug,
    keywords: [
      topic.toLowerCase(),
      "turismo en Necoclí",
      "hoteles en Necoclí",
      "tours Caribe colombiano",
      "Portal Necoclí",
    ],
    content,
  });
}

async function generateWithGemini(topic: string): Promise<GeneratedArticle | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-3.5-flash-lite",
      generationConfig: { responseMimeType: "application/json" },
    });

    const prompt = [
      "Eres el Community Manager y Travel Blogger de Portal Necoclí (ecoturismo y Caribe colombiano).",
      `Redacta un artículo de blog optimizado para SEO sobre el tema: "${topic}".`,
      "Tono: aventurero, cercano, inspirador y confiable en español.",
      `Incluye al menos dos llamados a la acción (CTAs) en Markdown dirigidos a ${PORTAL_CTA_URL}.`,
      "Responde únicamente con un JSON válido con las claves exactas:",
      '{ "title": string, "description": string (120-160 caracteres), "slug": string (kebab-case sin tildes), "keywords": string[] (5 keywords SEO), "content": string (Markdown completo con H1, H2, listas y CTAs) }',
    ].join("\n");

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();
    const parsedJson: unknown = JSON.parse(rawText);
    return GeneratedArticleSchema.parse(parsedJson);
  } catch (error) {
    console.warn("[auto-blog] Fallback local activado (error en Gemini):", error);
    return null;
  }
}

async function main() {
  const topic = process.argv[2]?.trim();
  if (!topic) {
    console.error('Uso: npx tsx --env-file=.env.local scripts/auto-blog.ts "Tema semanal"');
    process.exit(1);
  }

  const article = (await generateWithGemini(topic)) ?? buildFallbackArticle(topic);
  const slug = toSlug(article.slug || topic);
  const db = initFirebaseAdmin();
  const createdAt = new Date().toISOString();

  const payload = {
    title: article.title,
    description: article.description,
    slug,
    keywords: article.keywords,
    content: article.content,
    ctaUrl: PORTAL_CTA_URL,
    status: "draft" as const,
    createdAt,
    updatedAt: createdAt,
    source: "auto-blog-cli",
  };

  await db.collection("posts").doc(slug).set(payload, { merge: true });

  console.log("✅ Borrador guardado en Firestore:");
  console.log(`   Colección : posts/${slug}`);
  console.log(`   Estado    : ${payload.status}`);
  console.log(`   Título    : ${payload.title}`);
  console.log(`   Keywords  : ${payload.keywords.join(", ")}`);
  console.log(`   CTA       : ${PORTAL_CTA_URL}`);
}

main().catch((err) => {
  console.error("[auto-blog] Error fatal:", err);
  process.exit(1);
});
