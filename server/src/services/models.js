// Model catalog. Mirrors the website's MODELS list, mapped to fal.ai endpoint ids.
// Each provider_model below was checked to exist at https://fal.ai/models/<id> (Dec 2026).
// Models whose fal id could not be verified are seeded with enabled=false and a note.
// IMPORTANT: list prices are in credits per unit. Keep them ABOVE the provider's cost
// (see each model's pricing on fal.ai) or you will lose money on every output.
import { MICRO, err } from "../lib/util.js";

/**
 * [id, name, type, provider_model|null, unit, listPriceCredits, providerCostUsd|null, description, inputKind]
 * Provider costs are fal.ai list prices per unit as published on each model page (Dec 2026), e.g.
 * flux/schnell $0.003/MP, wan v2.6 video $0.10/s (720p), vidu q3 $0.154/s (720p), minimax speech-02-hd $0.10/1k chars.
 * A credit sells for CREDIT_PRICE_USDC (0.70), so revenue per unit = list x 0.70; list is set to ~1.8x cost.
 */
export const CATALOG = [
  ["flux-schnell", "FLUX.1 [schnell]", "image", "fal-ai/flux/schnell", "1 image", 0.006, 0.0032, "Fast images in seconds, made for drafts and ideas.", "prompt"],
  ["z-image-turbo", "Z-Image Turbo", "image", "fal-ai/z-image/turbo", "1 image", 0.01, 0.0053, "Photoreal images from prompts in English or Chinese.", "prompt"],
  ["p-image", "P-Image", "image", null, "1 image", 0.005, null, "Quick images that expand a short prompt on their own.", "prompt"],
  ["flux-dev", "FLUX.1 [dev]", "image", "fal-ai/flux/dev", "1 image", 0.045, 0.0262, "Detailed images with sharper faces and lettering.", "prompt"],
  ["qwen-image", "Qwen Image", "image", "fal-ai/qwen-image", "1 image", 0.035, 0.021, "Images with clean, readable text inside them.", "prompt"],
  ["seedream-4", "Seedream 4.0", "image", "fal-ai/bytedance/seedream/v4/text-to-image", "1 image", 0.05, 0.03, "Polished, detailed images in any style.", "prompt"],
  ["wan-2.6-image", "WAN 2.6 Image", "image", "wan/v2.6/text-to-image", "1 image", 0.05, 0.03, "Clean images that follow the prompt closely.", "prompt"],
  ["pruna-video", "Pruna Video", "video", null, "5 seconds", 0.15, null, "Short clips of up to 10 seconds from a prompt.", "prompt"],
  ["wan-2.6-video", "WAN 2.6 Video", "video", "wan/v2.6/text-to-video", "5 seconds", 0.9, 0.5, "Clips up to 15 seconds at 720p that follow the prompt.", "prompt"],
  ["vidu-q3", "Vidu Q3", "video", "fal-ai/vidu/q3/text-to-video", "5 seconds", 1.4, 0.77, "Clips up to 16 seconds at 720p with sound and music.", "prompt"],
  ["seedance-2.5", "Seedance 2.5", "video", null, "5 seconds", 0.9, null, "Clips up to 30 seconds with native sound at 480p.", "prompt"],
  ["minimax-speech", "MiniMax Speech", "voice", "fal-ai/minimax/speech-02-hd", "1,000 characters", 0.18, 0.1, "Natural, clear voice from text.", "text"],
  ["chatterbox-turbo", "Chatterbox Turbo", "voice", "fal-ai/chatterbox/text-to-speech/turbo", "1,000 characters", 0.036, 0.02, "Fast, expressive voice from text.", "text"],
  ["trellis", "TRELLIS", "3d", "fal-ai/trellis", "1 asset", 0.036, 0.02, "Textured 3D assets from one image, as GLB files.", "image"],
];

export async function seedModels(db) {
  for (const [mid, name, type, pm, unit, price, cost, desc] of CATALOG) {
    await db.query(
      `INSERT INTO models(id, name, type, provider_model, unit, list_price, provider_cost_usd, enabled, description, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
      [mid, name, type, pm, unit, BigInt(Math.round(price * 1e6)).toString(), cost, Boolean(pm), desc, pm ? null : "fal.ai endpoint id not verified yet; set provider_model and enable it."],
    );
  }
}

const inputKind = Object.fromEntries(CATALOG.map((r) => [r[0], r[8]]));
export const IMAGE_SIZES = ["square_hd", "square", "portrait_4_3", "portrait_16_9", "landscape_4_3", "landscape_16_9"];

/**
 * Build the fal input and number of units from a validated request.
 * @param {any} model row from models table
 * @param {{prompt?:string,text?:string,image_url?:string,image_size?:string,duration?:number,num_images?:number}} p
 */
export function buildInput(model, p) {
  const kind = inputKind[model.id] || (model.type === "voice" ? "text" : model.type === "3d" ? "image" : "prompt");
  if (kind === "prompt") {
    if (!p.prompt?.trim()) throw err.badRequest("prompt is required for this model.");
    if (model.type === "video") {
      const duration = Math.min(Math.max(Number(p.duration || 5), 5), 15);
      const units = Math.ceil(duration / 5);
      // Only send duration when it differs from the model default, as accepted formats differ per model.
      const input = { prompt: p.prompt };
      if (p.duration) input.duration = model.id.startsWith("wan") ? String(units * 5) : units * 5;
      return { input, units };
    }
    const n = Math.min(Math.max(Number(p.num_images || 1), 1), 4);
    const input = { prompt: p.prompt, num_images: n };
    if (p.image_size) {
      // Only presets up to ~1 megapixel: per-megapixel models are priced for that.
      if (!IMAGE_SIZES.includes(p.image_size)) throw err.badRequest(`image_size must be one of ${IMAGE_SIZES.join(", ")}.`);
      input.image_size = p.image_size;
    }
    return { input, units: n };
  }
  if (kind === "text") {
    const text = (p.text ?? p.prompt ?? "").trim();
    if (!text) throw err.badRequest("text is required for this model.");
    if (text.length > 5000) throw err.badRequest("text must be 5,000 characters or fewer.");
    const input = { text };
    if (model.provider_model === "fal-ai/minimax/speech-02-hd") input.output_format = "url";
    return { input, units: Math.ceil(text.length / 1000) };
  }
  if (!p.image_url || !/^https:\/\//.test(p.image_url)) throw err.badRequest("image_url (https) is required for this model.");
  return { input: { image_url: p.image_url }, units: 1 };
}

/**
 * Charged price in micro-credits = list price per unit x units.
 * The launch discount is NOT applied here: it comes from the credit price (1 credit = $1 listed, sold for 0.70 USDC).
 */
export function priceFor(model, units) {
  return (BigInt(model.list_price) * BigInt(Math.round(units * 1000))) / 1000n;
}

export const toPublicModel = (m, creditPriceUsdc = 0.7) => ({
  id: m.id,
  name: m.name,
  type: m.type,
  unit: m.unit,
  description: m.description,
  enabled: m.enabled,
  credits: Number(BigInt(m.list_price)) / Number(MICRO), // credits per unit (= listed USD)
  usdc: +((Number(BigInt(m.list_price)) / Number(MICRO)) * creditPriceUsdc).toFixed(6), // effective USDC per unit
  note: m.note || undefined,
});
