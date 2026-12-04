// rijmpiet-token — gesprekstoken voor "Rijmpiet aan de lijn" (pakjesavond 5 dec 2026). Kopie van monster-token met:
//   - een eigen agent (secret RIJMPIET_AGENT_ID, anders de vaste id hieronder)
//   - een sleutel uit de QR-link (?k=…): zonder goede sleutel geen token. Herbruikbaar (meerdere toestellen, tests).
//     De sleutel zelf staat niet in de code, alleen de SHA-256 ervan (of secret RIJMPIET_KEY).
//   - de tekst van het goede gedicht gaat met het token mee (voor het scherm "opgehangen"), niet in rijmpiet.html.
// Na de avond: deze functie op een 410-stub zetten en de agent uitzetten.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ALLOWED = [/^https:\/\/dedonjon\.github\.io$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const AGENT = Deno.env.get("RIJMPIET_AGENT_ID") || "agent_3701m8zthwexe46avhdb8cftfbxt";
const KEY_SHA = "c45d03692e6274d1ce878b18d63e296d5a616cc93534dc767a0ce867f9670a1f";

const GEDICHT = `Lieve Luc,

De Sint zocht in zijn boek jouw bladzij op
en telde daar de petten op jouw kop.
Overdag verkoop je bank en stoel en kast,
's avonds zit je aan de bestuurstafel vast.
Als voorzitter houd je de vaart erin,
al heeft niet elke ondernemer daar zin.

Studenten leer je hoe je een zaak begint,
en woensdag coach je een elftal, weer of wind.
Dan sta je langs de lijn en roep je luid:
"Naar voren, jongens!" En ze rennen achteruit.

De Sint zag ook je hart, dat klopt rood-wit:
voor PSV, ook als het tegenzit.
Heb je vrij, dan wil je varen op een boot,
of terug naar Italië, waar je zo genoot.
Al liep het daar deze zomer niet zo zoet:
een zwembadtrap nam een hapje uit je voet.
Dus lag je de hele vakantie in een stoel,
je voet omhoog, en het zwembad? Dat bleef koel.
Lisanne, Teun en Rein zien elke keer:
onze Luc doet altijd nog iets meer.

Maar al die plannen zitten in jouw hoofd,
en geen speler die een woord ervan gelooft.
Dus hier is iets waarmee je het uit kunt leggen,
dan hoef je het niet nóg tien keer te zeggen.
Pak het maar uit en zet ze op hun plek.
De groeten van de Sint, en van zijn Rijmpiet, die gek.`;

async function sha(t: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const ok = ALLOWED.some((r) => r.test(origin));
  const cors = {
    "Access-Control-Allow-Origin": ok ? origin : "https://dedonjon.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!ok) return json({ error: "origin niet toegestaan" }, 403);

  const k = new URL(req.url).searchParams.get("k") ?? "";
  const envKey = Deno.env.get("RIJMPIET_KEY");
  const good = k && (envKey ? k === envKey : (await sha(k)) === KEY_SHA);
  if (!good) return json({ error: "sleutel" }, 401);

  // Alleen de sleutel controleren (pagina laden, gedicht ophalen) zonder een gesprek te openen.
  if (new URL(req.url).searchParams.get("check") === "1") return json({ ok: true, gedicht: GEDICHT });

  const key = Deno.env.get("ELEVENLABS_API_KEY");
  if (!key) return json({ error: "ELEVENLABS_API_KEY ontbreekt" }, 500);
  const r = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(AGENT)}`, {
    headers: { "xi-api-key": key },
  });
  if (!r.ok) return json({ error: `ElevenLabs gaf ${r.status}`, detail: (await r.text()).slice(0, 300) }, 502);
  const { token } = await r.json();
  return json({ token, gedicht: GEDICHT });
});
