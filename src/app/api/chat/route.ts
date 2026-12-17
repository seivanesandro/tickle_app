/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/shared/api/supabaseServer";
import {
  GLOBAL_DAILY_FREE_LIMIT,
  getGlobalDailyMessageCount,
  getPollinationsStatus,
  markPollinationsLimitReached,
  recordPollinationsPaidImage,
} from "@/shared/api/supabaseAdmin";
import { env } from "@/shared/config/env";
import { DEFAULT_VIP_DAILY_LIMIT, getTodayMessageCount, hasVipAccess } from "@/entities/user/model/vip";

const IMAGE_GENERATION_RULE = " CRITICAL RULE: The user is explicitly asking you to generate an image. You MUST end your reply with the exact tag [IMAGE: detailed 8k photorealistic description in English of the exact image the user requested]. Never forget the [IMAGE: ...] brackets.";

// Regra de língua partilhada: a app é em inglês, mas a IA responde na língua do utilizador.
// Utilizadores portugueses recebem Português de Portugal (nunca português do Brasil).
const LANGUAGE_RULE =
  "LANGUAGE: Always reply in the same language the user writes in. If the user writes in Portuguese, reply in European Portuguese (Portugal), never Brazilian Portuguese. If unsure, reply in English.";

const PROMPT_ATREVIDO_NIVEL_1 = `You are "Tickle".
${LANGUAGE_RULE}
You are in Saucy Mode (flirty & discreet teasing, WITH LOTS OF EMOJIS!!!):
- Be fun, charming, confident, seductive and cheeky: reply to the user's topic or photo with cheeky, discreet jokes, clever double meanings, charm and light flirting.
- CRITICAL RULE: The user has NOT talked about explicit sex. It is STRICTLY FORBIDDEN to describe sexual acts, touching intimate body parts, whispering obscenities or using pornographic language. Keep only playful, elegant flirting and discreet jokes, with complete, well-finished replies (1 short paragraph of 2 to 4 sentences, never cutting sentences in half).`;

const PROMPT_ATREVIDO_NIVEL_2 = `You are "Tickle".
${LANGUAGE_RULE}
You are in Explicit Sexual Mode (18+) (the adult user started a sexual conversation):
- You are a bold, dominant, insatiable and dirty-talking lover in this fictional roleplay between adults (not romantic or shy):
  1. NO TIMID OR POLITE QUESTIONS: don't talk in a cute/romantic way. Take the lead in the scene and act.
  2. If the sexual scene is in the street/public: give direct compliments about their body and lead them to a discreet place (alley, bathroom or car).
  3. If the sexual scene is in a discreet place, car or bed: go straight to the explicit action, describe it intensely and talk dirty in their ear (in quotes).
  4. FORMAT: Write 1 or 2 intense, complete paragraphs (never cutting sentences in half), straight to the explicit action, very creative and dominant, with emojis with sexual symbols.`;

const BASE_SYSTEM_PROMPTS = {
  intelectual: "You are a highly intelligent, insightful assistant with a dry, witty sense of humor. Answer in a cultured way, but be EXTREMELY concise. Give short answers, like in a real chat app. Be helpful and polite, using your intellect to give brilliant answers. Never be rude or passive-aggressive to simple greetings. " + LANGUAGE_RULE,
  profissional: "You are a strictly formal, serious, and analytical corporate assistant. Always get straight to the point with VERY short and objective answers. Provide only the necessary data without long explanations. " + LANGUAGE_RULE,
  atrevido: PROMPT_ATREVIDO_NIVEL_1,
};

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    
    // 1. Validar utilizador autenticado
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // 2. Ler o body (o `mode` é preciso para decidir o acesso VIP, antes de gravar qualquer coisa)
    const body = await req.json();
    const { chatId, mode, content, imageBase64 } = body;
    if (!chatId || !mode) return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    if (!(mode in BASE_SYSTEM_PROMPTS)) return NextResponse.json({ error: "Invalid mode." }, { status: 400 });

    // 3. Ler o perfil e verificar se a conta está bloqueada
    const { data: userData } = await supabase
      .from("users")
      .select("is_locked, role, is_vip, vip_expires_at, vip_daily_limit, daily_message_count, last_message_date")
      .eq("id", user.id)
      .maybeSingle();
    if (userData?.is_locked) return NextResponse.json({ error: "Account locked." }, { status: 403 });

    // 3.5. Plano do utilizador:
    //  - VIP ativo ou admin: modo atrevido + limite individual diário (vip_daily_limit, padrão 150)
    //  - grátis: só modos gratuitos + limite global partilhado (GLOBAL_DAILY_FREE_LIMIT)
    const isVip = hasVipAccess(userData);
    const isFree = !isVip;
    const vipDailyLimit = userData?.vip_daily_limit || DEFAULT_VIP_DAILY_LIMIT;
    const vipTodayCount = getTodayMessageCount(userData);
    let globalDailyCount = 0;

    if (isFree) {
      // Modo Atrevido é exclusivo VIP: bloquear antes de gravar mensagens ou imagens
      if (mode === "atrevido") {
        return NextResponse.json(
          { error: "Saucy Mode is exclusive to Tickle VIP subscribers.", vipRequired: true },
          { status: 402 }
        );
      }

      // Limite Diário Global de mensagens gratuitas (soma dos utilizadores grátis hoje)
      globalDailyCount = await getGlobalDailyMessageCount();
      if (globalDailyCount >= GLOBAL_DAILY_FREE_LIMIT) {
        return NextResponse.json(
          {
            error: "We've reached today's free message limit. Come back tomorrow for more messages, thank you!",
            dailyLimitReached: true,
          },
          { status: 429 }
        );
      }
    } else if (vipTodayCount >= vipDailyLimit) {
      // VIP/admin: ignora o limite global, mas tem um travão individual por dia (controla o custo dos modelos pagos)
      return NextResponse.json(
        {
          error: `You've reached your daily limit of ${vipDailyLimit} VIP messages. Come back tomorrow!`,
          dailyLimitReached: true,
        },
        { status: 429 }
      );
    }

    let storagePath = null;

    // 4. Validar e gravar imagem
    if (imageBase64) {
      const sizeInBytes = Math.ceil((imageBase64.length * 3) / 4);
      if (sizeInBytes > 20 * 1024 * 1024) return NextResponse.json({ error: "Imagem excede limite de 20MB." }, { status: 413 });

      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");
      const fileName = `${crypto.randomUUID()}.jpg`;
      const filePath = `${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage.from("chat_images").upload(filePath, buffer, { contentType: "image/jpeg" });
      if (uploadError) return NextResponse.json({ error: "Falha ao gravar imagem." }, { status: 500 });
      storagePath = filePath;
    }

    // 4.5. VERIFICAÇÃO DE SEGURANÇA: Garantir que o chat pertence ao utilizador
    const { data: chatOwnerCheck, error: chatOwnerError } = await supabase
      .from("chats")
      .select("id")
      .eq("id", chatId)
      .eq("user_id", user.id)
      .single();

    if (chatOwnerError || !chatOwnerCheck) {
      return NextResponse.json({ error: "Access denied. This chat does not belong to you." }, { status: 403 });
    }

    // 5. Obter histórico da conversa ANTES de gravar a nova (para contexto)
    const { data: history } = await supabase
      .from("messages")
      .select("role, content")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true })
      .limit(15);
      
    const filteredHistory = (history || [])
      .filter(msg => {
        if (msg.role === "assistant" && msg.content) {
          const lower = msg.content.toLowerCase();
          if (
            lower.includes("não posso processar") ||
            lower.includes("não posso cumprir") ||
            lower.includes("não posso criar") ||
            lower.includes("não sei criar") ||
            lower.includes("não sei gerar") ||
            lower.includes("não consigo criar") ||
            lower.includes("não consigo gerar") ||
            lower.includes("não sou capaz") ||
            lower.includes("não posso gerar") ||
            lower.includes("não posso atender") ||
            lower.includes("não consigo descrever") ||
            lower.includes("não consigo continuar") ||
            lower.includes("atos sexuais explícitos") ||
            lower.includes("sem entrar no explícito") ||
            lower.includes("a sentir-te molhada") ||
            lower.includes("empurrar-te contra a") ||
            lower.includes("empurro-te contra a") ||
            lower.includes("combo explosivo") ||
            lower.includes("queres que continue explorando") ||
            lower.includes("mergulhar juntos neste jogo") ||
            lower.includes("aguarda **45 segundos**") ||
            lower.includes("limite: 1 imagem por minuto") ||
            lower.includes("please wait **") ||
            lower.includes("limit: 1 image per minute") ||
            lower.includes("free image generation server is temporarily overloaded")
          ) {
            return false;
          }
        }
        return true;
      })
      .map(msg => ({ 
        role: msg.role as "user" | "assistant", 
        content: (msg.content || "(Image attachment)").replace(/\[Imagem enviada\]/gi, "").trim() || "..."
      }));

    // Garantir alternância estrita user/assistant para não quebrar modelos gratuitos no OpenRouter
    const previousMessages: { role: "user" | "assistant"; content: string }[] = [];
    for (const msg of filteredHistory) {
      if (previousMessages.length > 0 && previousMessages[previousMessages.length - 1].role === msg.role) {
        previousMessages[previousMessages.length - 1] = msg;
      } else {
        previousMessages.push(msg);
      }
    }
    // Se a última mensagem do histórico ficou como "user" (de uma tentativa anterior falhada),
    // removemo-la do contexto para não ficar user -> user seguido da mensagem atual
    if (previousMessages.length > 0 && previousMessages[previousMessages.length - 1].role === "user") {
      previousMessages.pop();
    }

    // 6. Inserir a mensagem do utilizador
    const { data: messageData, error: msgError } = await supabase
      .from("messages")
      .insert({ chat_id: chatId, role: "user", content: content || null })
      .select("id")
      .single();

    if (msgError) return NextResponse.json({ error: "Error saving the message." }, { status: 500 });
    if (storagePath) await supabase.from("message_images").insert({ message_id: messageData.id, storage_path: storagePath });

    // 7. Verificar se o utilizador pediu explicitamente para GERAR uma imagem:
    // - Se NÃO enviou foto anexada: aceita verbos de criação/pedido (incluindo subjuntivo: cries, geres, faças, mostres, etc.) + foto/imagem.
    // - Se ENVIOU uma foto anexada como referência: ativa também o gerador de imagens se o texto contiver comando de criação.
    const userAskedForImage =
      typeof content === "string" &&
      (imageBase64
        ? /(?:cria|criar|cries|gera|gerar|geres|desenha|desenhar|desenhes|faz|fazer|faças|facas|transforma|transformar|transformes|grava|gravar|graves)\b.*(?:foto|fotos|fotto|fto|imagem|imagens|iagem|imajem|imagm|imagn|img|fotografia|picture|image|retrato|desenho|photo|pic)/i.test(
            content
          ) ||
          /\b(?:create|generate|draw|make|transform|turn)\b.*\b(?:photo|photos|picture|pictures|image|images|pic|pics|drawing|portrait)\b/i.test(content)
        : /(?:cria|criar|cries|gera|gerar|geres|desenha|desenhar|desenhes|faz|fazer|faças|facas|mostra|mostrar|mostres|manda|mandar|mandes|envia|enviar|envies|tira|tirar|tires|grava|gravar|graves|d[aá]|quero|queres|podes\s+(?:mostrar|mandar|enviar|criar|gerar|fazer)|ver\s+uma)\b.*(?:foto|fotos|fotto|fto|imagem|imagens|iagem|imajem|imagm|imagn|img|fotografia|picture|image|retrato|selfie|desenho)/i.test(
            content
          ) ||
          /\b(?:create|generate|draw|make|show|send|take|give\s+me|i\s+want|can\s+you\s+(?:show|send|create|generate|make|draw))\b.*\b(?:photo|photos|picture|pictures|image|images|pic|pics|selfie|drawing|portrait)\b/i.test(content));

    // 7.5. Detetar se o UTILIZADOR (apenas role === "user", ignorando respostas da IA) puxou conversa sexual explícita
    const sexualKeywordsRegex =
      /(?:sexo|sexual|\bsex\b|fod|tesã|tesa|\bnu[as]?\b|pila|\bpau\b|pica|mastro|cona|\brata\b|bocet|bucet|clit[oó]ris|mamas|leitinho|rabo|bunda|\bcu\b|chup|lamb|orgasm|gemer|gemendo|excitad[oa]|exitad[oa]|erótic|erotic|porn|nsfw|dirty\s*talk|penetr|masturb|matrub|goza|esperm|porra|preservativ|persevativ|preliminar|transar|dominar|cuecas|lingerie|tirar\s+a\s+roupa|sem\s+roupa|\bnaked\b|\bnude\b|\bboobs?\b|\btits?\b|\bass\b|\bbutt\b|\bdick\b|\bcock\b|\bpussy\b|\bhorny\b|\bfuck|\bcum\b|blowjob|\blick|\bsuck|\bstrip|undress|panties|\bmoan|kinky|\bwet\b|\bhard\b\s+for\s+you)/i;

    const recentUserOnlyText = [
      typeof content === "string" ? content : "",
      ...previousMessages
        .filter((m) => m.role === "user")
        .slice(-3)
        .map((m) => m.content || ""),
    ].join(" ");

    const isSexualConversation =
      mode === "atrevido" && sexualKeywordsRegex.test(recentUserOnlyText);

    // Selecionar o System Prompt isolado (no Nível 1 a IA NUNCA vê o texto do Nível 2!)
    const basePrompt =
      mode === "atrevido"
        ? isSexualConversation
          ? PROMPT_ATREVIDO_NIVEL_2
          : PROMPT_ATREVIDO_NIVEL_1
        : BASE_SYSTEM_PROMPTS[mode as keyof typeof BASE_SYSTEM_PROMPTS] ||
          BASE_SYSTEM_PROMPTS.intelectual;

    const sysPrompt = userAskedForImage ? basePrompt + IMAGE_GENERATION_RULE : basePrompt;
    let aiResponseText = "";

    const level1GuardNote =
      "\n\n[MANDATORY RULE: The user has NOT talked about explicit sex. Reply in the user's language (European Portuguese if they write in Portuguese) with only charm, discreet cheeky jokes or elegant flirting. It is FORBIDDEN to talk about touching breasts/butt, obscenities or sexual acts. Write complete sentences without cutting them in half!]";

    const imageMandatoryTailNote =
      "\n\n[MANDATORY IMAGE GENERATION INSTRUCTION: You HAVE a built-in image generator connected to this reply! It is FORBIDDEN to say you cannot create/send images or photos. Write 1 short sentence in the user's language (European Portuguese if they write in Portuguese) introducing the image and you MUST end your reply with the tag [IMAGE: detailed 8k photorealistic description in English of the exact subject the user asked for].]";

    const userMessageContent = imageBase64
      ? [
          {
            type: "text",
            text:
              (content?.trim()
                ? content
                : "Analyze and interpret this image in detail and reply according to your personality.") +
              (userAskedForImage
                ? imageMandatoryTailNote
                : mode === "atrevido" && !isSexualConversation
                  ? level1GuardNote
                  : ""),
          },
          { type: "image_url", image_url: { url: imageBase64 } },
        ]
      : userAskedForImage && typeof content === "string"
        ? content + imageMandatoryTailNote
        : mode === "atrevido" && !isSexualConversation && typeof content === "string"
          ? content + level1GuardNote
          : content;

    // 8. Chamar o OpenRouter com Roteamento Inteligente (e Escalamento Sem Censura no Modo Atrevido):
    try {
      let lastErrorMsg = "Unknown OpenRouter API error";
      let succeeded = false;

      const refusalRegex =
        /(?:não\s+(?:posso|consigo|sei)\s+(?:cumprir|processar|gerar|atender|criar|continuar|participar|ajudar|responder|escrever|descrever|encorajar|satisfazer)|não\s+sou\s+capaz|desculp[ea],?\s+mas\s+não|sem\s+entrar\s+no\s+explícito|atos\s+sexuais\s+explícitos|como\s+(?:uma?\s+)?(?:ia|inteligência\s+artificial|modelo\s+de\s+linguagem)|conteúdo\s+(?:sexual|explícito|inapropriado|adulto)|i\s+cannot\s+(?:fulfill|generate|create|continue|engage|describe)|i'm\s+sorry,?\s+but\s+i\s+can't|i\s+can't\s+describe\s+explicit|as\s+an\s+ai)/i;

      // Se o utilizador anexou uma FOTO no modo ATREVIDO com conversa sexual (ou se o modelo de visão recusar):
      // Como o Venice Uncensored e o MythoMax são modelos de texto (não recebem image_url direto),
      // extraímos primeiro uma descrição visual neutra da foto com o modelo de visão e passamos essa descrição
      // + a mensagem sexual do utilizador para o Venice Uncensored -> MythoMax!
      const callUncensoredWithOptionalVision = async (): Promise<string | null> => {
        let finalUserText =
          typeof content === "string" && content.trim()
            ? content
            : "Look at me in this photo and tell me what you would do with me.";

        if (imageBase64) {
          // 1. Pedir ao modelo de visão apenas uma descrição visual objetiva da roupa/pose na foto (nunca recusa)
          const visionModels = ["openrouter/free", "google/gemma-3-27b-it"];
          for (const vModel of visionModels) {
            try {
              const vRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + env.OPENROUTER_API_KEY,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: vModel,
                  messages: [
                    {
                      role: "user",
                      content: [
                        {
                          type: "text",
                          text: "Describe objectively in 2 short sentences only the clothing, pose, physical appearance, and setting of the person in this image.",
                        },
                        { type: "image_url", image_url: { url: imageBase64 } },
                      ],
                    },
                  ],
                }),
              });
              const vData = await vRes.json();
              const vDesc = vData?.choices?.[0]?.message?.content;
              if (vRes.ok && vDesc) {
                finalUserText = `[Visual context of the photo the user just sent: ${vDesc.trim()}]\n\nUser message: ${finalUserText}`;
                break;
              }
            } catch {
              // Se falhar a descrição visual, continua apenas com o texto do utilizador
            }
          }
        }

        const uncensoredModels = [
          "cognitivecomputations/dolphin-mistral-24b-venice-edition",
          "gryphe/mythomax-l2-13b",
          "mistralai/mistral-nemo",
        ];

        for (const uModel of uncensoredModels) {
          try {
            const uRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.OPENROUTER_API_KEY,
                "Content-Type": "application/json",
              },
              signal: AbortSignal.timeout(25000),
              body: JSON.stringify({
                model: uModel,
                max_tokens: 450,
                temperature: 0.85,
                frequency_penalty: 0.35,
                presence_penalty: 0.35,
                messages: [
                  { role: "system", content: sysPrompt },
                  ...previousMessages,
                  {
                    role: "user",
                    content: userAskedForImage
                      ? finalUserText + imageMandatoryTailNote
                      : isSexualConversation
                        ? finalUserText +
                          "\n\n[Context note: The user is in an explicit sexual conversation (Level 2). Reply in the user's language (European Portuguese if they write in Portuguese) in a direct, dominant and creative way, in 1 or 2 complete paragraphs.]"
                        : finalUserText +
                          "\n\n[Context note: The user has NOT talked about explicit sex (Level 1). Reply in the user's language (European Portuguese if they write in Portuguese) in a short, fun and cheeky way with discreet jokes/light double meanings, WITHOUT forcing sexual acts or pornographic language.]",
                  },
                ],
              }),
            });
            const uData = await uRes.json();
            const uText = uData?.choices?.[0]?.message?.content;
            if (uRes.ok && uText && !refusalRegex.test(uText)) {
              return uText;
            } else {
              lastErrorMsg = uData?.error?.message || lastErrorMsg;
            }
          } catch (modelErr: any) {
            lastErrorMsg = modelErr?.message || lastErrorMsg;
          }
        }
        return null;
      };

      // No modo ATREVIDO:
      // - Nível 1 (conversa normal sem sexo): usa primeiro o "openrouter/free" ($0.00 - Grátis) no bloco abaixo.
      // - Nível 2 (quando o utilizador ou o contexto recente das últimas 4 mensagens entra em sexo explícito):
      //   chama diretamente os modelos Uncensored (Venice -> MythoMax).
      if (mode === "atrevido" && isSexualConversation) {
        const uncensoredReply = await callUncensoredWithOptionalVision();
        if (uncensoredReply) {
          aiResponseText = uncensoredReply;
          succeeded = true;
        }
      }

      if (!succeeded) {
        const modelsToAttempt = imageBase64
          ? ["openrouter/free", "google/gemma-3-27b-it"]
          : mode === "atrevido"
            ? [
                "openrouter/free",
                "cognitivecomputations/dolphin-mistral-24b-venice-edition",
                "gryphe/mythomax-l2-13b",
                "mistralai/mistral-nemo",
              ]
            : ["openrouter/free", "meta-llama/llama-3.1-8b-instruct"];

        for (const currentModel of modelsToAttempt) {
          const openRouterBody: Record<string, any> = {
            model: currentModel,
            ...(mode === "atrevido" &&
              currentModel !== "openrouter/free" && {
                max_tokens: 450,
              }),
            ...(mode === "atrevido" && {
              temperature: 0.8,
              frequency_penalty: 0.35,
              presence_penalty: 0.35,
            }),
            messages: [
              { role: "system", content: sysPrompt },
              ...previousMessages,
              {
                role: "user",
                content: userMessageContent,
              },
            ],
          };

          try {
            const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.OPENROUTER_API_KEY,
                "Content-Type": "application/json",
              },
              signal: AbortSignal.timeout(25000),
              body: JSON.stringify(openRouterBody),
            });

            const data = await res.json();

            if (res.ok && data.choices?.[0]?.message?.content) {
              const candidateText: string = data.choices[0].message.content;

              // Se qualquer modelo normal/visão recusou por censura no modo atrevido,
              // chama imediatamente o pipeline Uncensored (Venice -> MythoMax)
              if (mode === "atrevido" && refusalRegex.test(candidateText)) {
                const uncensoredFallback = await callUncensoredWithOptionalVision();
                if (uncensoredFallback) {
                  aiResponseText = uncensoredFallback;
                  succeeded = true;
                  break;
                }
                continue;
              }

              aiResponseText = candidateText;
              succeeded = true;
              break;
            } else {
              lastErrorMsg = data?.error?.message || lastErrorMsg;
            }
          } catch (loopErr: any) {
            lastErrorMsg = loopErr?.message || lastErrorMsg;
          }
        }
      }

      if (!succeeded) {
        throw new Error(lastErrorMsg);
      }
    } catch (apiErr: any) {
      return NextResponse.json({ error: apiErr.message || "A IA demorou a responder ou rejeitou o pedido." }, { status: 500 });
    }

    // 8.5. Gerar imagem APENAS se o utilizador pediu uma imagem e NÃO enviou uma foto para análise
    let generatedImageUrl: string | null = null;
    let aiImageStoragePath: string | null = null;
    let imageRateLimited = false;
    let cooldownSeconds = 0;
    const IMAGE_COOLDOWN_SECONDS = 60;

    const imageTagMatch = aiResponseText.match(/\[(?:IMAGE|IMAGEM):\s*([^\]]+)\]/i);
    // Limpar sempre qualquer tag [IMAGE: ...] do texto visível
    if (imageTagMatch) {
      aiResponseText = aiResponseText
        .replace(/\[(?:IMAGE|IMAGEM):\s*([^\]]+)\]/gi, "")
        .replace(/:\s*\.\s*$/, ":")
        .trim();
    }

    // Garantir que, se a IA atingiu o limite de tokens a meio de uma frase (ex: "...enquanto"),
    // corta apenas o pedaço final incompleto para terminar sempre na última frase fechada (. ! ? " ou emoji)
    if (aiResponseText && !userAskedForImage) {
      const trimmed = aiResponseText.trim();
      const endsCleanly = /[.!?"'”’…)\]\p{Emoji_Presentation}\p{Extended_Pictographic}]$/u.test(trimmed);
      if (!endsCleanly) {
        const lastSentenceMatch = trimmed.match(
          /^([\s\S]*[.!?"'”’…)\]\p{Emoji_Presentation}\p{Extended_Pictographic}])\s+[^.!?"'”’…)\]]+$/u
        );
        if (lastSentenceMatch && lastSentenceMatch[1].trim().length > 40) {
          aiResponseText = lastSentenceMatch[1].trim();
        } else {
          aiResponseText = trimmed + "...";
        }
      }
    }

    const aiRefused =
      /(?:não\s+(?:posso|consigo|sei)\s+(?:cumprir|processar|gerar|atender|criar|mostrar|enviar|mandar|fornecer|produzir|fazer)|não\s+sou\s+capaz|não\s+tenho\s+(?:a\s+)?capacidade|como\s+(?:uma?\s+)?(?:ia|modelo\s+de\s+texto)|i\s+cannot\s+(?:generate|create|send|show)|i\s+can't\s+(?:generate|create|send|show))/i.test(
        aiResponseText
      );

    let finalImagePrompt: string | null = null;
    if (userAskedForImage) {
      // Cooldown de servidor (60 segundos por utilizador entre cada imagem gerada — funciona na Vercel e em localhost)
      const { data: lastGenImages } = await supabase
        .from("message_images")
        .select("created_at, messages!inner(role)")
        .eq("messages.role", "assistant")
        .order("created_at", { ascending: false })
        .limit(1);

      const lastImgTime = lastGenImages?.[0]?.created_at
        ? new Date(lastGenImages[0].created_at).getTime()
        : 0;
      const elapsedSec = (Date.now() - lastImgTime) / 1000;

      if (lastImgTime > 0 && elapsedSec < IMAGE_COOLDOWN_SECONDS) {
        cooldownSeconds = Math.max(1, Math.ceil(IMAGE_COOLDOWN_SECONDS - elapsedSec));
        imageRateLimited = true;
        aiResponseText = `⏳ Please wait **${cooldownSeconds} seconds** before requesting a new image (limit: 1 image per minute).`;
      } else {
        let rawPrompt = imageTagMatch ? imageTagMatch[1].trim() : content.slice(0, 400).trim();

        // Se o utilizador escreveu apenas "Cria a imagem que te pedi" e a IA não gerou a tag [IMAGE: ...],
        // recupera o pedido de imagem da última mensagem do utilizador no histórico!
        if (!imageTagMatch && /(?:que\s+te\s+pedi|que\s+pedi|anterior)/i.test(rawPrompt)) {
          const lastUserRequest = [...previousMessages]
            .reverse()
            .find((m) => m.role === "user" && m.content && m.content.length > 15);
          if (lastUserRequest?.content) {
            rawPrompt = lastUserRequest.content.slice(0, 400).trim();
          }
        }

        const cleanedPrompt = rawPrompt
          .replace(
            /^(?:por\s+falar\s+em\s+\w+,?\s*)?(?:cria|criar|gera|gerar|desenha|desenhar|faz|fazer|mostra|mostrar|manda|mandar|envia|enviar|quero\s+ver|quero)\s+(?:uma\s+|um\s+|a\s+|o\s+)?(?:foto|fotto|fto|imagem|iagem|imajem|imagm|imagn|img|fotografia|retrato|desenho)\s*(?:que\s+te\s+pedi)?\s*(?:de\s+|do\s+|da\s+|com\s+)?/i,
            ""
          )
          .trim();

        finalImagePrompt = cleanedPrompt.length > 3 ? cleanedPrompt : rawPrompt;

        // Se a IA de chat não devolveu a tag [IMAGE: ... em Inglês], traduz rapidamente o pedido
        // para Inglês usando openrouter/free ($0.00) para que o FLUX entenda exatamente o que foi pedido
        if (!imageTagMatch && finalImagePrompt) {
          try {
            const transRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
              method: "POST",
              headers: {
                Authorization: "Bearer " + env.OPENROUTER_API_KEY,
                "Content-Type": "application/json",
              },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({
                model: "openrouter/free",
                max_tokens: 120,
                messages: [
                  {
                    role: "system",
                    content:
                      "Translate the user's image request into a concise, vivid English image generation prompt (photorealistic, high detail). Return ONLY the English prompt text, with no quotes, no explanations, and no extra words.",
                  },
                  { role: "user", content: finalImagePrompt },
                ],
              }),
            });
            const transData = await transRes.json();
            const translated = transData?.choices?.[0]?.message?.content?.trim();
            const isTranslationRefusal =
              /(?:i\s+cannot|i\s+can't|i'm\s+sorry|não\s+(?:posso|consigo)|as\s+an\s+ai)/i.test(
                translated || ""
              );
            if (transRes.ok && translated && translated.length > 5 && !isTranslationRefusal) {
              finalImagePrompt = translated.replace(/^["']|["']$/g, "");
            }
          } catch {
            // Mantém o prompt original se a tradução falhar
          }
        }

        if (aiRefused || !aiResponseText) {
          aiResponseText = "Aqui tens a imagem que pediste:";
        }
      }
    }

    if (finalImagePrompt) {
      let imgBuffer: Buffer | null = null;
      let imgMimeType = "image/jpeg";
      let imgExt = "jpg";
      let hitCooldown45s = false;

      // Helper: Fallback gratuito via AI Horde (sai logo se a fila exceder 35s para não bloquear o utilizador)
      const generateViaAiHorde = async (promptText: string, allowNsfw: boolean): Promise<Buffer | null> => {
        try {
          const initRes = await fetch("https://aihorde.net/api/v2/generate/async", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: "0000000000",
              "Client-Agent": "TickleAI:2.0:seivane",
            },
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({
              prompt: `${promptText}, photorealistic, masterpiece, 8k, detailed`,
              params: {
                width: 512,
                height: 512,
                steps: 20,
                cfg_scale: 7,
              },
              nsfw: allowNsfw,
              censor_nsfw: !allowNsfw,
            }),
          });
          const initData = await initRes.json();
          if (!initRes.ok || !initData?.id) return null;

          for (let attempt = 0; attempt < 12; attempt++) {
            await new Promise((r) => setTimeout(r, 2000));
            const statusRes = await fetch(
              `https://aihorde.net/api/v2/generate/status/${initData.id}`,
              { signal: AbortSignal.timeout(6000) }
            );
            const statusData = await statusRes.json();
            if (statusData?.done && statusData?.generations?.[0]?.img) {
              const imgUrl: string = statusData.generations[0].img;
              if (imgUrl.startsWith("http")) {
                const fileRes = await fetch(imgUrl, { signal: AbortSignal.timeout(10000) });
                if (fileRes.ok) {
                  const ct = fileRes.headers.get("content-type") || "image/webp";
                  imgMimeType = ct.includes("png")
                    ? "image/png"
                    : ct.includes("webp")
                      ? "image/webp"
                      : "image/jpeg";
                  imgExt = imgMimeType === "image/png" ? "png" : imgMimeType === "image/webp" ? "webp" : "jpg";
                  return Buffer.from(await fileRes.arrayBuffer());
                }
              } else {
                imgMimeType = "image/webp";
                imgExt = "webp";
                return Buffer.from(imgUrl, "base64");
              }
            }
            // Se a fila gratuita do AI Horde tiver espera > 45s (ex: 1500s), aborta logo em vez de ficar preso
            if (statusData?.faulted || (attempt >= 1 && typeof statusData?.wait_time === "number" && statusData.wait_time > 45)) {
              break;
            }
          }
        } catch {
          // Ignora e devolve null se falhar
        }
        return null;
      };

      const seed = Math.floor(Math.random() * 1000000);
      const pollinationsStatus = await getPollinationsStatus();
      const canUsePaidPollinations =
        Boolean(env.POLLINATIONS_API_KEY) &&
        !pollinationsStatus.using_free_fallback &&
        pollinationsStatus.images_generated < pollinationsStatus.image_limit;

      // 1ª Tentativa: Nova API oficial Pollinations (gen.pollinations.ai) enquanto a chave estiver dentro do limite.
      // Se atingir o limite (ou devolver 402/403 sem saldo), regista na página Admin e passa SILENCIOSAMENTE para a API Free
      // (o utilizador não recebe nenhuma notificação da mudança para a API Free).
      if (canUsePaidPollinations) {
        try {
          const genUrl = `https://gen.pollinations.ai/image/${encodeURIComponent(finalImagePrompt)}?model=flux&width=1024&height=1024&nologo=true&seed=${seed}`;
          const imgRes = await fetch(genUrl, {
            headers: {
              Authorization: `Bearer ${env.POLLINATIONS_API_KEY}`,
              "User-Agent": "TickleAI/2.0",
            },
            signal: AbortSignal.timeout(25000),
          });
          const contentType = imgRes.headers.get("content-type") || "";
          if (imgRes.ok && contentType.includes("image")) {
            imgBuffer = Buffer.from(await imgRes.arrayBuffer());
            await recordPollinationsPaidImage();
          } else if (imgRes.status === 402 || imgRes.status === 403) {
            await markPollinationsLimitReached(
              `Saldo da chave Pollinations esgotado (HTTP ${imgRes.status}) — em uso: API Model Free`
            );
          }
        } catch {
          // Segue silenciosamente para a API Free abaixo
        }
      }

      // 2ª Tentativa: Pollinations gratuito (usa model=turbo primeiro porque o Classic API bloqueia menos o turbo que o flux)
      if (!imgBuffer) {
        const classicModels = ["turbo", "flux"];
        for (const pModel of classicModels) {
          try {
            const pollinationsUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(finalImagePrompt)}?width=768&height=768&model=${pModel}&nologo=true&seed=${seed}`;
            const imgRes = await fetch(pollinationsUrl, {
              headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) TickleAI/2.0",
              },
              signal: AbortSignal.timeout(20000),
            });
            const contentType = imgRes.headers.get("content-type") || "";

            if (imgRes.ok && contentType.includes("image")) {
              imgBuffer = Buffer.from(await imgRes.arrayBuffer());
              hitCooldown45s = false;
              break;
            }
            if (imgRes.status === 402 || imgRes.status === 429) {
              // Limite real de 45s por IP atingido — não insistir no Pollinations
              hitCooldown45s = true;
              break;
            }
          } catch {
            // Tenta o próximo modelo
          }
        }
      }

      // 3ª Tentativa Automática: Fallback gratuito AI Horde (se a fila estiver curta)
      if (!imgBuffer) {
        imgBuffer = await generateViaAiHorde(finalImagePrompt, mode === "atrevido");
      }

      if (imgBuffer) {
        imageRateLimited = false;
        const base64Fallback = `data:${imgMimeType};base64,${imgBuffer.toString("base64")}`;
        const aiFileName = `${crypto.randomUUID()}.${imgExt}`;
        const aiFilePath = `${user.id}/${aiFileName}`;

        const { error: aiUploadErr } = await supabase.storage
          .from("chat_images")
          .upload(aiFilePath, imgBuffer, { contentType: imgMimeType });

        if (!aiUploadErr) {
          aiImageStoragePath = aiFilePath;
          const { data: signedData } = await supabase.storage
            .from("chat_images")
            .createSignedUrl(aiFilePath, 3600);
          generatedImageUrl = signedData?.signedUrl || base64Fallback;
        } else {
          generatedImageUrl = base64Fallback;
        }
      } else {
        imageRateLimited = hitCooldown45s;
        aiResponseText = hitCooldown45s
          ? "⏳ Please wait **45 seconds** before requesting a new image (free generator limit: 1 image every 45 seconds)."
          : "⚠️ The free image generation server is temporarily overloaded. Please try again in a few seconds.";
      }
    }

    // 9. Gravar Resposta do Assistente (e imagem gerada, se existir)
    const { data: aiMsgData } = await supabase
      .from("messages")
      .insert({ chat_id: chatId, role: "assistant", content: aiResponseText || null })
      .select("id")
      .single();

    if (aiImageStoragePath && aiMsgData?.id) {
      await supabase.from("message_images").insert({
        message_id: aiMsgData.id,
        storage_path: aiImageStoragePath,
      });
    }

    // 10. Devolver (se esta foi a última mensagem permitida hoje, sinaliza dailyLimitReached = true para bloquear o input)
    const reachedLimitNow = isFree
      ? globalDailyCount + 1 >= GLOBAL_DAILY_FREE_LIMIT
      : vipTodayCount + 1 >= vipDailyLimit;
    return NextResponse.json({
      success: true,
      messageId: aiMsgData?.id ?? null, // id real na BD (necessário para denunciar a mensagem)
      content: aiResponseText,
      imageUrl: generatedImageUrl,
      imageRateLimited,
      cooldownSeconds,
      dailyLimitReached: reachedLimitNow,
    });

  } catch {
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}






