import { NextResponse } from 'next/server';
import { queryKnowledgeBase } from '@/lib/assistant-knowledge';
import { createClient } from '@/lib/supabase/server';
import { dispatchHumanSupport } from '@/lib/support-dispatch';
import { checkRateLimit, consumeDailyBudget, getClientIp } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function isHumanSupportRequest(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('human support') ||
    lower.includes('speak to human') ||
    lower.includes('talk to human') ||
    lower.includes('human agent') ||
    lower.includes('speak to an agent') ||
    lower.includes('talk to an agent') ||
    lower.includes('talk to a person') ||
    lower.includes('speak to a person') ||
    lower.includes('real person') ||
    lower.includes('contact human') ||
    lower.includes('contact support') ||
    lower.includes('talk to admin') ||
    lower.includes('speak to admin') ||
    lower.includes('help from admin') ||
    lower.includes('customer support') ||
    lower.includes('live agent') ||
    lower.includes('support ticket') ||
    lower.includes('speak to someone') ||
    lower.includes('talk to someone')
  );
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`assistant:chat:${ip}`, 20, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'RATE_LIMITED',
          message: 'Too many assistant requests. Please wait a moment before sending another question.',
        },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const userMessage = String(body.message || '').trim();
    const history = Array.isArray(body.history) ? body.history : [];

    if (!userMessage) {
      return NextResponse.json(
        {
          success: false,
          error: 'EMPTY_MESSAGE',
          message: 'Please provide a question or topic for the AI assistant.',
        },
        { status: 400 }
      );
    }

    if (userMessage.length > 1000) {
      return NextResponse.json(
        {
          success: false,
          error: 'MESSAGE_TOO_LONG',
          message: 'Question exceeds maximum length of 1000 characters.',
        },
        { status: 400 }
      );
    }

    const lowerMessage = userMessage.toLowerCase();

    // 1. Security & Data Leak Check: Intercept attempted submission of master passwords
    if (
      lowerMessage.includes('master password') ||
      lowerMessage.includes('trading password') ||
      lowerMessage.includes('broker password')
    ) {
      if (
        lowerMessage.includes('my password is') ||
        lowerMessage.includes('pass is') ||
        lowerMessage.includes('here is my password') ||
        lowerMessage.includes('password:')
      ) {
        return NextResponse.json({
          success: true,
          reply:
            'SECURITY WARNING: Never submit or transmit your master broker trading password. Velarion operates strictly on least-privilege investor (read-only) credentials. We will never ask for your master password or phone number. Please change your password on JustMarkets immediately if you have exposed it.',
          suggestions: [
            'How do I get an Investor Password?',
            'How do I start the 5-step funnel?',
            'What is the partner referral code?',
          ],
          category: 'Security Warning',
          referenceLinks: [
            { label: 'Accounts Desk', href: '/accounts' },
            { label: 'How It Works', href: '/how-it-works' },
          ],
        });
      }
    }

    // 2. Human Support Escalation (rate-limited per IP to protect email/webhook quotas)
    if (isHumanSupportRequest(lowerMessage)) {
      const escalationRate = checkRateLimit(`assistant:escalate:${ip}`, 3, 15 * 60_000);
      if (!escalationRate.allowed) {
        return NextResponse.json({
          success: true,
          reply: 'A support escalation was recently logged from this session. Please allow our team time to review your active ticket before opening another.',
          suggestions: [
            'How do I link my MT5 account?',
            'How does the Forex School work?',
          ],
          category: 'Human Support Escalation',
          referenceLinks: [
            { label: 'Accounts Desk', href: '/accounts' },
            { label: 'Forex School', href: '/academy' },
          ],
        });
      }
      let userId: string | null = null;
      let userEmail: string | null = null;
      let accountId: string | null = null;

      try {
        const supabase = await createClient();
        const { data } = await supabase.auth.getUser();
        if (data?.user) {
          userId = data.user.id;
          userEmail = data.user.email || null;
          const { data: profile } = await supabase
            .from('profiles')
            .select('mt5_account_id')
            .eq('id', data.user.id)
            .maybeSingle();

          if (profile?.mt5_account_id) {
            accountId = profile.mt5_account_id;
          }
        }
      } catch {
        // session fallback
      }

      const escalation = await dispatchHumanSupport({
        userId,
        userEmail,
        accountId,
        subject: 'Human Support Requested via AI Assistant',
        message: userMessage,
        channel: 'AI Assistant Chat Escalation',
      });

      const reply = [
        'HUMAN SUPPORT ESCALATION NOTIFICATION',
        '-------------------------------------------------------',
        `Your request has been forwarded to our platform administrative team under ticket reference #${escalation.ticketId}.`,
        '',
        'An email notification has been dispatched to our administrators. A team member will review your inquiry and follow up directly.',
        '',
        'Key Support Notes:',
        '1. Account Attribution: Always keep your JustMarkets MT5 account ID ready.',
        '2. Security Guarantee: Support staff will never ask for your broker master trading password or private financial pins.',
        '3. Emergency Actions: For immediate automation stops, use the Emergency Stop button on the Automation console.',
        '',
        'Feel free to continue asking quantitative, curriculum, or platform questions in the meantime.',
      ].join('\n');

      return NextResponse.json({
        success: true,
        reply,
        ticketId: escalation.ticketId,
        category: 'Human Support Escalation',
        suggestions: [
          'What is the partner referral code?',
          'How do I link my MT5 account?',
          'How does the Forex School work?',
        ],
        referenceLinks: [
          { label: 'Accounts Desk', href: '/accounts' },
          { label: 'Forex School', href: '/academy' },
        ],
      });
    }

    // 3. Optional Gemini LLM Provider if GEMINI_API_KEY is configured and daily cap allows
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    const dailyLlmCap = Number(process.env.GEMINI_CHAT_DAILY_MAX_CALLS || 250);
    if (geminiApiKey && consumeDailyBudget('gemini:assistant-chat', dailyLlmCap).allowed) {
      try {
        const { getPartnerRotationState } = await import('@/lib/server/partner-store');
        const partner = await getPartnerRotationState();
        const systemPrompt = `You are the Velarion AI Assistant, a quantitative trading educator and system guide for the Velarion platform. Velarion is an algorithmic technology and education software platform, NOT a broker and NOT a market; all financial transactions and custody take place with broker partner JustMarkets.
Platform Guidelines you MUST obey:
1. Rule 1: ZERO EMOJIS. Never output any emoji under any circumstances.
2. Rule 2: ZERO DECORATIVE BULLETS. Do not use bullets or bullet symbols. Use clean numbered lists (1., 2., 3.) or plain text paragraphs.
3. Never ask for or accept broker master/investor passwords, PINs, or one-time codes. Account security is non-custodial; members only link their MT5 account number.
4. Official 5-Step Member Journey: 1) Register JustMarkets account with partner code ${partner.activeCode}. 2) Study Lessons 1 to 5 for free in the Forex School. 3) Fund minimum USD 50 in JustMarkets (100% member custody, no platform fees). 4) Link MT5 Account ID in dashboard to unlock Lessons 6 to 48. 5) Activate the Autonomous AI Live Trading Terminal with hardcoded 2% risk governors. Velarion never asks for or accepts broker passwords.
5. If the user asks for human support, inform them that a ticket has been created and administrators are alerted via email.
6. Keep answers structured, professional, concise, and helpful.`;

        const geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

        const contents = [];
        for (const item of history.slice(-4)) {
          if (!item || typeof item !== 'object' || typeof item.content !== 'string') continue;
          const sanitizedText = item.content.trim().slice(0, 500);
          if (!sanitizedText) continue;
          contents.push({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: sanitizedText }],
          });
        }
        contents.push({
          role: 'user',
          parts: [{ text: userMessage }],
        });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        const geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiApiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 600,
            },
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (geminiRes.ok) {
          const data = await geminiRes.json();
          let replyText = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (replyText) {
            replyText = replyText
              .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
              .replace(/[\u2022\u00b7\u25cf]/g, '-')
              .trim();

            const fallbackSuggestions = queryKnowledgeBase(userMessage).suggestions;

            return NextResponse.json({
              success: true,
              reply: replyText,
              suggestions: fallbackSuggestions,
              category: 'Velarion AI Intelligence',
              referenceLinks: [
                { label: 'Forex School', href: '/academy' },
                { label: 'Accounts Desk', href: '/accounts' },
              ],
            });
          }
        }
      } catch {
        // Fall back gracefully to authoritative knowledge base
      }
    }

    // 4. Authoritative Knowledge Base Engine
    const result = queryKnowledgeBase(userMessage);

    return NextResponse.json({
      success: true,
      reply: result.reply,
      suggestions: result.suggestions,
      category: result.category,
      referenceLinks: result.referenceLinks,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: 'SERVER_ERROR',
        message: 'Assistant service is temporarily unavailable.',
      },
      { status: 500 }
    );
  }
}
