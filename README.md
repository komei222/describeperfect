# DescribePerfect

AI-powered YouTube **description generator** for creators. Paste a video URL and get an SEO-optimized description, auto-generated chapters/timestamps, a summary, and keyword tags.

🔗 **Live:** https://describeperfect.com

## What it does
- Scrapes the video transcript (and OCRs on-screen text where useful)
- Uses Google Gemini to generate an SEO description, chapter timestamps, a summary, and tags
- Free tier with anonymous (IP-based) and authenticated usage, plus Stripe subscriptions for unlimited
- Shares its backend API with the **TimeSave** Chrome extension

## Tech stack
- **Next.js** (App Router) + **TypeScript**
- **Google Gemini** API
- **Firebase** (Auth + Firestore)
- **Stripe** (subscriptions)

## Structure
- `src/app` — pages + API routes (`summarize`, `credits`, `stripe`, `feedback`, `process`)
- `src/lib` — description assembly, transcript scraping, OCR, keyword research, Firebase, credit logic

> This repository is a code overview of the project. All secrets/config are supplied via environment variables and are not included.
